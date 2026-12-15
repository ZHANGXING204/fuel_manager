#!/usr/bin/env bash
set -euo pipefail

RAW_BASE="https://raw.githubusercontent.com/ZHANGXING204/fuel_manager/main/server"
CDN_BASE="https://cdn.jsdelivr.net/gh/ZHANGXING204/fuel_manager@main/server"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run this script as root (for example: sudo bash install.sh)"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

echo "==> Installing base packages"
apt-get update -y
apt-get install -y --no-install-recommends ca-certificates curl gnupg

node_major=0
if command -v node >/dev/null 2>&1; then
  node_major="$(node -p "Number(process.versions.node.split('.')[0])" 2>/dev/null || echo 0)"
fi

if [ "$node_major" -lt 20 ]; then
  echo "==> Installing Node.js 22 LTS"
  if curl -fsSL --connect-timeout 10 --max-time 60 https://deb.nodesource.com/setup_22.x -o "$TMP_DIR/nodesource_setup.sh"; then
    bash "$TMP_DIR/nodesource_setup.sh"
    apt-get install -y nodejs
  else
    echo "==> NodeSource is unavailable; falling back to the Ubuntu nodejs package"
    apt-get install -y nodejs
  fi
fi

node_command="$(command -v node || true)"
if [ -z "$node_command" ]; then
  echo "Node.js installation failed"
  exit 1
fi
echo "==> Node version: $("$node_command" --version)"

fetch_file() {
  local relative_path="$1"
  local destination="$2"
  if curl -fsSL --connect-timeout 10 --max-time 60 "$RAW_BASE/$relative_path" -o "$destination"; then
    return 0
  fi
  echo "==> GitHub raw unavailable, trying jsDelivr"
  curl -fsSL --connect-timeout 10 --max-time 60 "$CDN_BASE/$relative_path" -o "$destination"
}

echo "==> Creating service user and directories"
if ! id -u fuelupload >/dev/null 2>&1; then
  useradd --system --home-dir /opt/fuel-upload --no-create-home --shell /usr/sbin/nologin fuelupload
fi
install -d -m 0755 /opt/fuel-upload
install -d -o fuelupload -g fuelupload -m 0750 /opt/fuel-upload/uploads

echo "==> Downloading upload server"
fetch_file "server.mjs" "$TMP_DIR/server.mjs"
fetch_file "fuel-upload.service" "$TMP_DIR/fuel-upload.service"
install -o root -g root -m 0644 "$TMP_DIR/server.mjs" /opt/fuel-upload/server.mjs
install -o root -g root -m 0644 "$TMP_DIR/fuel-upload.service" /etc/systemd/system/fuel-upload.service

VIEW_PASSWORD_GENERATED=""
if [ ! -f /etc/fuel-upload.env ] || ! grep -Eq '^VIEW_PASSWORD=.+' /etc/fuel-upload.env; then
  VIEW_PASSWORD_GENERATED="$(node -e "console.log(require('node:crypto').randomBytes(12).toString('hex'))")"
  if [ -f /etc/fuel-upload.env ]; then
    TMP_ENV="$(mktemp)"
    grep -v '^VIEW_PASSWORD=' /etc/fuel-upload.env > "$TMP_ENV" || true
    printf 'VIEW_PASSWORD=%s\n' "$VIEW_PASSWORD_GENERATED" >> "$TMP_ENV"
    install -o root -g root -m 0600 "$TMP_ENV" /etc/fuel-upload.env
    rm -f "$TMP_ENV"
  else
    printf 'VIEW_PASSWORD=%s\n' "$VIEW_PASSWORD_GENERATED" > /etc/fuel-upload.env
    chown root:root /etc/fuel-upload.env
    chmod 0600 /etc/fuel-upload.env
  fi
fi

echo "==> Starting service"
systemctl daemon-reload
systemctl enable fuel-upload
systemctl restart fuel-upload

echo "==> Health check"
healthy=0
for _ in $(seq 1 10); do
  if curl -fsS --max-time 2 http://127.0.0.1:3000/health; then
    healthy=1
    break
  fi
  sleep 1
done
if [ "$healthy" -ne 1 ] || ! systemctl is-active --quiet fuel-upload; then
  echo "Service failed to start:"
  journalctl -u fuel-upload -n 60 --no-pager
  exit 1
fi
echo
echo "==> Done. Upload directory: /opt/fuel-upload/uploads"
echo "==> Public URL: http://182.92.89.180:3000"
echo "==> Viewer URL: http://182.92.89.180:3000/"
echo "==> Viewer username: viewer"
if [ -n "$VIEW_PASSWORD_GENERATED" ]; then
  echo "==> Viewer password: $VIEW_PASSWORD_GENERATED"
else
  echo "==> Viewer password is already configured in /etc/fuel-upload.env"
fi
