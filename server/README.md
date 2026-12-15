# 换油记录 PDF 上传服务

这是 App「保存并上传」使用的轻量后端，提供：

- `GET /health`：健康检查
- `POST /api/records`：接收 PDF 原始请求体
- `GET /api/web-data`：读取网站唯一一份数据（没有时返回 204）
- `PUT /api/web-data`：用请求体中的 JSON 覆盖网站数据
- `GET /`：带共享口令的 PDF 查看页
- `GET /files/<stored-name>`：带共享口令的 PDF 查看/下载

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

查看页使用 HTTP Basic Auth，账号固定为 `viewer`，口令来自 `/etc/fuel-upload.env`
中的 `VIEW_PASSWORD`。浏览器打开 `http://182.92.89.180:3000/` 后输入账号口令即可
查看列表、在线打开和下载 PDF。别人只需要这个共享口令，不需要阿里云账号。

## 网页数据（单份覆盖）

网页端不使用浏览器本地数据作为唯一存档，而是只保留服务器上的一份：

- 读写接口：`GET /api/web-data` / `PUT /api/web-data`
- 数据文件：`/opt/fuel-upload/uploads/web-data.json`
- 网页打开时读取这一份数据，之后每次修改自动覆盖写入；
- 服务器还没有这份数据时，会先把当前浏览器里的旧数据补上去；空浏览器不会抢先写入空白数据；
  因此首次部署后请先用原来保存过数据的浏览器打开一次网站；
- 没有单独的查看页，不区分账号、船舶或多份历史；任何打开网页的人看到的是同一份数据；
- 该接口不需要上传密钥，且允许跨域读写；它不会出现在 PDF 查看页的文件列表里。

网页端通过 `http://182.92.89.180:3000/api/web-data` 访问该接口（网页代码里的
`WEB_DATA_API` 常量；如需调整地址可以在页面加载前设置 `window.FUEL_WEB_DATA_API`）。

## Ubuntu 部署

当前测试服务器的公网 IP 是 `182.92.89.180`，使用 Ubuntu 24.04。

在服务器上以 root 执行：

```bash
curl -fsSL https://raw.githubusercontent.com/ZHANGXING204/fuel_manager/main/server/install.sh -o /tmp/fuel-upload-install.sh
bash /tmp/fuel-upload-install.sh
```

脚本会安装 Node.js 22、创建 `fuelupload` 系统用户、写入并启动
`fuel-upload.service`，首次运行时生成查看口令，最后请求本机 `/health`。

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

查看 PDF：

```text
http://182.92.89.180:3000/
用户名：viewer
密码：首次安装时安装脚本输出的 Viewer password（保存在 /etc/fuel-upload.env）
```

修改查看口令：

```bash
sed -i 's/^VIEW_PASSWORD=.*/VIEW_PASSWORD=新的口令/' /etc/fuel-upload.env
systemctl restart fuel-upload
```

## 部署网页演示版

静态网页与上传后端互相独立，网页使用 80 端口，上传后端和查看页使用 3000 端口。
在服务器 root 终端执行：

```bash
curl -fsSL https://cdn.jsdelivr.net/gh/ZHANGXING204/fuel_manager@main/server/install-web.sh -o /tmp/install-web.sh
bash /tmp/install-web.sh
```

部署完成后访问 `http://182.92.89.180/`。网页数据由上面 `/api/web-data` 接口统一保存，
不会自动读取 App 上传到服务器的 PDF。

## 本机运行

```bash
node server/server.mjs
```

可用环境变量：`PORT`、`HOST`、`UPLOAD_DIR`、`MAX_UPLOAD_BYTES`、`UPLOAD_API_KEY`、
`VIEW_USER`、`VIEW_PASSWORD`。

## 安全说明

- 服务以独立的 `fuelupload` 低权限用户运行，脚本带有 systemd 基础隔离。
- 查看页有共享口令；但上传接口目前未开启鉴权，对外提供前建议设置
  `UPLOAD_API_KEY`，并在 App 中发送 `X-Upload-Key`。
- `/api/web-data` 按当前需求故意不做鉴权：任何拿到网站地址的人都能读取并覆盖这唯一一份数据。
- 当前使用 HTTP 3000 端口；正式生产建议绑定域名并配置 HTTPS。
