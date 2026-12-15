# 换油记录 PDF 上传服务

这是 App「保存并上传」使用的轻量后端，提供：

- `GET /health`：健康检查
- `POST /api/records`：接收 PDF 原始请求体

## 接口协议

App 发出的请求：

```http
POST /api/records
Content-Type: application/pdf
X-Record-Id: flow-<创建时间戳>
X-File-Name: <URL 编码后的 PDF 文件名>
```

请求体是 PDF 原始字节，不是 multipart 表单。服务返回 `201` JSON，PDF 保存到
`/opt/fuel-upload/uploads/<record-id>.pdf`，原始文件名等元数据追加到
`/opt/fuel-upload/uploads/records.jsonl`。

可选鉴权：设置环境变量 `UPLOAD_API_KEY` 后，请求必须带
`X-Upload-Key: <同一个值>`（或 `Authorization: Bearer <同一个值>`）。当前默认未开启。

## Ubuntu 部署

当前测试服务器的公网 IP 是 `182.92.89.180`，使用 Ubuntu 24.04。

在服务器上以 root 执行：

```bash
curl -fsSL https://raw.githubusercontent.com/ZHANGXING204/fuel_manager/main/server/install.sh -o /tmp/fuel-upload-install.sh
bash /tmp/fuel-upload-install.sh
```

脚本会安装 Node.js 22、创建 `fuelupload` 系统用户、写入并启动
`fuel-upload.service`，最后请求本机 `/health`。

如果 GitHub raw 无法访问，可以改用：

```bash
curl -fsSL https://cdn.jsdelivr.net/gh/ZHANGXING204/fuel_manager@main/server/install.sh -o /tmp/fuel-upload-install.sh
bash /tmp/fuel-upload-install.sh
```

部署后检查：

```bash
systemctl status fuel-upload --no-pager
curl http://127.0.0.1:3000/health
```

## 本机运行

```bash
node server/server.mjs
```

可用环境变量：`PORT`、`HOST`、`UPLOAD_DIR`、`MAX_UPLOAD_BYTES`、`UPLOAD_API_KEY`。

## 安全说明

- 服务以独立的 `fuelupload` 低权限用户运行，脚本带有 systemd 基础隔离。
- 目前未开启接口鉴权。对外提供前建议设置 `UPLOAD_API_KEY`，并在 App 中发送
  `X-Upload-Key`。
- 当前使用 HTTP 3000 端口；正式生产建议绑定域名并配置 HTTPS。
