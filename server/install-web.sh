#!/usr/bin/env bash
set -euo pipefail

WEB_BASE="https://cdn.jsdelivr.net/gh/ZHANGXING204/fuel_manager@main/web/ship-fuel-changeover-assistant-demo"

if [ "$(id -u)" -ne 0 ]; then
  echo "Please run this script as root (for example: sudo bash install-web.sh)"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

echo "==> Installing nginx"
apt-get update -y
apt-get install -y --no-install-recommends nginx curl ca-certificates

echo "==> Downloading web files"
install -d -m 0755 /var/www/fuel-web
for filename in index.html app.js styles.css; do
  curl -fsSL --connect-timeout 10 --max-time 60 "$WEB_BASE/$filename" -o "/var/www/fuel-web/$filename"
  chmod 0644 "/var/www/fuel-web/$filename"
done

echo "==> Writing nginx site config"
cat > /etc/nginx/sites-available/fuel-web <<'NGINX'
server {
    listen 80 default_server;
    server_name _;
    root /var/www/fuel-web;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
}
NGINX

ln -sfn /etc/nginx/sites-available/fuel-web /etc/nginx/sites-enabled/fuel-web
rm -f /etc/nginx/sites-enabled/default

nginx -t
systemctl enable nginx
systemctl restart nginx
sleep 1

echo "==> Local web check"
curl -fsS -o /dev/null --max-time 10 -w "HTTP %{http_code}\n" http://127.0.0.1/

echo "==> Done. Web URL: http://182.92.89.180/"
