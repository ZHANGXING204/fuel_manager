import http from 'node:http';
import { Buffer } from 'node:buffer';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const DEFAULT_PORT = 3000;
const DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const PDF_MAGIC = Buffer.from('%PDF-');

function sendJson(res, status, body, headers = {}) {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length,
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(data);
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeRecordId(value) {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, 120);
  return cleaned || '';
}

function sanitizeFileName(value, fallback) {
  const cleaned = String(value ?? '').trim().slice(0, 255);
  return cleaned || fallback;
}

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDisplayTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    const finish = (error, body) => {
      if (settled) return;
      settled = true;
      if (error) reject(error);
      else resolve(body);
    };

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > limit) {
        const error = new Error('request body too large');
        error.code = 'TOO_LARGE';
        finish(error);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => finish(null, Buffer.concat(chunks)));
    req.on('aborted', () => finish(new Error('request aborted')));
    req.on('error', (error) => finish(error));
  });
}

export function createUploadServer(options = {}) {
  const uploadDir = path.resolve(options.uploadDir ?? process.env.UPLOAD_DIR ?? './uploads');
  const envMaxUploadBytes = Number.parseInt(process.env.MAX_UPLOAD_BYTES ?? '', 10);
  const maxUploadBytes = options.maxUploadBytes
    ?? (Number.isFinite(envMaxUploadBytes) ? envMaxUploadBytes : DEFAULT_MAX_UPLOAD_BYTES);
  const apiKey = String(options.apiKey ?? process.env.UPLOAD_API_KEY ?? '').trim();
  const viewUser = String(options.viewUser ?? process.env.VIEW_USER ?? 'viewer').trim() || 'viewer';
  const viewPassword = String(options.viewPassword ?? process.env.VIEW_PASSWORD ?? '').trim();
  const viewerEnabled = viewPassword.length > 0;
  const webDataPath = path.join(uploadDir, 'web-data.json');
  const webDataCors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '600',
  };

  async function authorized(req) {
    if (!apiKey) return true;
    const uploadKey = req.headers['x-upload-key'];
    const authorization = req.headers.authorization;
    const bearer = typeof authorization === 'string' && authorization.toLowerCase().startsWith('bearer ')
      ? authorization.slice(7).trim()
      : '';
    const provided = typeof uploadKey === 'string' ? uploadKey.trim() : bearer;
    return provided.length > 0 && constantTimeEqual(provided, apiKey);
  }

  function viewerAuthorized(req) {
    if (!viewerEnabled) return false;
    const authorization = req.headers.authorization;
    if (typeof authorization !== 'string' || !authorization.toLowerCase().startsWith('basic ')) {
      return false;
    }
    let decoded;
    try {
      decoded = Buffer.from(authorization.slice(6).trim(), 'base64').toString('utf8');
    } catch {
      return false;
    }
    const separator = decoded.indexOf(':');
    if (separator < 0) return false;
    const providedUser = decoded.slice(0, separator);
    const providedPassword = decoded.slice(separator + 1);
    return constantTimeEqual(providedUser, viewUser)
      && constantTimeEqual(providedPassword, viewPassword);
  }

  function sendViewerChallenge(res) {
    return sendJson(
      res,
      401,
      { ok: false, error: 'authentication_required' },
      { 'WWW-Authenticate': 'Basic realm="Fuel Records", charset="UTF-8"' },
    );
  }

  async function readRecordMetadata() {
    const metadata = new Map();
    try {
      const raw = await fs.readFile(path.join(uploadDir, 'records.jsonl'), 'utf8');
      for (const line of raw.split('\n')) {
        if (!line.trim()) continue;
        try {
          const record = JSON.parse(line);
          if (record && typeof record.storedName === 'string') {
            metadata.set(record.storedName, record);
          }
        } catch {
          // Ignore a partially written metadata line.
        }
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        console.warn('[viewer] failed to read metadata', error);
      }
    }
    return metadata;
  }

  async function handleViewer(req, res) {
    if (!viewerEnabled) {
      return sendJson(res, 404, { ok: false, error: 'viewer_not_configured' });
    }
    if (!viewerAuthorized(req)) {
      return sendViewerChallenge(res);
    }

    const metadata = await readRecordMetadata();
    const entries = await fs.readdir(uploadDir, { withFileTypes: true });
    const rows = [];
    for (const entry of entries) {
      if (!entry.isFile() || !/^[A-Za-z0-9._-]+\.pdf$/.test(entry.name)) continue;
      const stat = await fs.stat(path.join(uploadDir, entry.name));
      const record = metadata.get(entry.name);
      rows.push({
        storedName: entry.name,
        fileName: sanitizeFileName(record?.fileName, entry.name),
        bytes: stat.size,
        receivedAt: record?.receivedAt ?? stat.mtime.toISOString(),
      });
    }
    rows.sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime());

    const rowsHtml = rows.map((row) => {
      const href = `/files/${encodeURIComponent(row.storedName)}`;
      return `
        <li>
          <div class="file-main">
            <strong>${escapeHtml(row.fileName)}</strong>
            <span>${formatBytes(row.bytes)} · ${escapeHtml(formatDisplayTime(row.receivedAt))}</span>
          </div>
          <div class="actions">
            <a href="${href}" target="_blank" rel="noopener">查看</a>
            <a href="${href}?download=1">下载</a>
          </div>
        </li>`;
    }).join('');

    const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>换油记录 PDF</title>
  <style>
    body { margin: 0; background: #f3f5f8; color: #1f2d3d; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
    main { max-width: 880px; margin: 0 auto; padding: 32px 20px 48px; }
    h1 { margin: 0 0 8px; font-size: 26px; }
    .hint { margin: 0 0 20px; color: #5c7893; font-size: 14px; }
    ul { list-style: none; margin: 0; padding: 0; background: #fff; border: 1px solid #dce4ee; border-radius: 10px; overflow: hidden; }
    li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 18px; border-bottom: 1px solid #edf1f6; }
    li:last-child { border-bottom: none; }
    .file-main { min-width: 0; display: flex; flex-direction: column; gap: 6px; }
    .file-main strong { overflow-wrap: anywhere; font-size: 16px; }
    .file-main span { color: #7c8fa3; font-size: 13px; }
    .actions { display: flex; gap: 12px; flex: none; }
    .actions a { display: inline-flex; align-items: center; justify-content: center; min-width: 56px; min-height: 38px; padding: 0 12px; border-radius: 7px; background: #1677ff; color: #fff; text-decoration: none; font-size: 14px; }
    .actions a:last-child { background: #eef6ff; color: #1677ff; }
    .empty { padding: 24px; background: #fff; border: 1px solid #dce4ee; border-radius: 10px; color: #7c8fa3; }
  </style>
</head>
<body>
  <main>
    <h1>换油记录 PDF</h1>
    <p class="hint">共 ${rows.length} 份文件，仅通过此查看口令访问。</p>
    ${rows.length > 0 ? `<ul>${rowsHtml}</ul>` : '<div class="empty">暂无上传的 PDF 记录</div>'}
  </main>
</body>
</html>`;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': Buffer.byteLength(html),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",
    });
    res.end(html);
  }

  async function handleViewerFile(req, res, url) {
    if (!viewerEnabled) {
      return sendJson(res, 404, { ok: false, error: 'viewer_not_configured' });
    }
    if (!viewerAuthorized(req)) {
      return sendViewerChallenge(res);
    }

    const requestedName = safeDecode(url.pathname.slice('/files/'.length));
    if (
      !requestedName
      || path.basename(requestedName) !== requestedName
      || !/^[A-Za-z0-9._-]+\.pdf$/.test(requestedName)
    ) {
      return sendJson(res, 400, { ok: false, error: 'invalid_file_name' });
    }

    const filePath = path.join(uploadDir, requestedName);
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      return sendJson(res, 404, { ok: false, error: 'not_found' });
    }
    if (!stat.isFile()) {
      return sendJson(res, 404, { ok: false, error: 'not_found' });
    }

    const metadata = await readRecordMetadata();
    const originalName = sanitizeFileName(metadata.get(requestedName)?.fileName, requestedName);
    const download = url.searchParams.get('download') === '1';
    const asciiFallback = requestedName.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    const disposition = `${download ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(originalName)}`;
    const body = await fs.readFile(filePath);
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Length': body.length,
      'Content-Disposition': disposition,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  }

  async function handleUpload(req, res) {
    if (!(await authorized(req))) {
      req.resume();
      return sendJson(res, 401, { ok: false, error: 'unauthorized' });
    }

    const contentType = String(req.headers['content-type'] ?? '')
      .split(';', 1)[0]
      .trim()
      .toLowerCase();
    if (contentType !== 'application/pdf') {
      req.resume();
      return sendJson(res, 415, { ok: false, error: 'content_type_must_be_application_pdf' });
    }

    const contentLength = Number.parseInt(String(req.headers['content-length'] ?? ''), 10);
    if (Number.isFinite(contentLength) && contentLength > maxUploadBytes) {
      req.resume();
      return sendJson(res, 413, { ok: false, error: 'file_too_large', maxBytes: maxUploadBytes });
    }

    const rawRecordId = typeof req.headers['x-record-id'] === 'string'
      ? safeDecode(req.headers['x-record-id'])
      : '';
    const recordId = sanitizeRecordId(rawRecordId);
    if (!recordId) {
      req.resume();
      return sendJson(res, 400, { ok: false, error: 'x_record_id_required' });
    }

    let body;
    try {
      body = await readBody(req, maxUploadBytes);
    } catch (error) {
      if (error?.code === 'TOO_LARGE') {
        return sendJson(res, 413, { ok: false, error: 'file_too_large', maxBytes: maxUploadBytes });
      }
      return sendJson(res, 400, { ok: false, error: 'invalid_request_body' });
    }

    if (body.length < PDF_MAGIC.length || !body.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
      return sendJson(res, 400, { ok: false, error: 'not_a_pdf' });
    }

    const rawFileName = typeof req.headers['x-file-name'] === 'string'
      ? safeDecode(req.headers['x-file-name'])
      : '';
    const fileName = sanitizeFileName(rawFileName, `${recordId}.pdf`);
    const storedName = `${recordId}.pdf`;
    const finalPath = path.join(uploadDir, storedName);
    const tempPath = path.join(uploadDir, `.${recordId}.${process.pid}.${Date.now()}.tmp`);
    const receivedAt = new Date().toISOString();

    await fs.writeFile(tempPath, body, { mode: 0o600 });
    await fs.rename(tempPath, finalPath);
    await fs.appendFile(
      path.join(uploadDir, 'records.jsonl'),
      `${JSON.stringify({ id: recordId, fileName, storedName, bytes: body.length, receivedAt })}\n`,
      { mode: 0o600 },
    );

    console.log(`[upload] ${receivedAt} id=${recordId} bytes=${body.length}`);
    return sendJson(res, 201, {
      ok: true,
      id: recordId,
      fileName,
      storedName,
      bytes: body.length,
      receivedAt,
    });
  }

  /**
   * 网页端唯一的一份数据。网页打开时读取，每次改动覆盖写入。
   * 不提供查看页，也不要求密钥，数据文件位于上传目录，但查看页只识别 .pdf，不会列出它。
   */
  async function handleWebData(req, res, method) {
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        ...webDataCors,
        'Cache-Control': 'no-store',
      });
      res.end();
      return;
    }

    if (method === 'GET') {
      try {
        const data = await fs.readFile(webDataPath);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': data.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          ...webDataCors,
        });
        res.end(data);
      } catch (error) {
        if (error?.code === 'ENOENT') {
          res.writeHead(204, {
            ...webDataCors,
            'Cache-Control': 'no-store',
          });
          res.end();
          return;
        }
        throw error;
      }
      return;
    }

    if (method !== 'PUT') {
      return sendJson(
        res,
        405,
        { ok: false, error: 'method_not_allowed' },
        { ...webDataCors, Allow: 'GET, PUT, OPTIONS' },
      );
    }

    const contentLength = Number.parseInt(String(req.headers['content-length'] ?? ''), 10);
    if (Number.isFinite(contentLength) && contentLength > maxUploadBytes) {
      req.resume();
      return sendJson(
        res,
        413,
        { ok: false, error: 'data_too_large', maxBytes: maxUploadBytes },
        webDataCors,
      );
    }

    let body;
    try {
      body = await readBody(req, maxUploadBytes);
    } catch (error) {
      if (error?.code === 'TOO_LARGE') {
        return sendJson(
          res,
          413,
          { ok: false, error: 'data_too_large', maxBytes: maxUploadBytes },
          webDataCors,
        );
      }
      return sendJson(res, 400, { ok: false, error: 'invalid_request_body' }, webDataCors);
    }

    let parsed;
    try {
      parsed = JSON.parse(body.toString('utf8'));
    } catch {
      return sendJson(res, 400, { ok: false, error: 'invalid_json' }, webDataCors);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return sendJson(res, 400, { ok: false, error: 'data_must_be_object' }, webDataCors);
    }

    const tempPath = path.join(uploadDir, `.web-data.${process.pid}.${Date.now()}.tmp`);
    try {
      await fs.writeFile(tempPath, body, { mode: 0o600 });
      await fs.rename(tempPath, webDataPath);
    } catch (error) {
      await fs.rm(tempPath, { force: true }).catch(() => {});
      throw error;
    }

    const savedAt = new Date().toISOString();
    console.log(`[web-data] ${savedAt} saved bytes=${body.length}`);
    return sendJson(res, 200, { ok: true, savedAt, bytes: body.length }, webDataCors);
  }

  return http.createServer(async (req, res) => {
    try {
      const method = req.method ?? 'GET';
      const url = new URL(req.url ?? '/', 'http://localhost');
      const pathname = url.pathname;

      if (method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'fuel-upload',
          maxUploadBytes,
          authRequired: apiKey.length > 0,
          viewerEnabled,
          time: new Date().toISOString(),
        });
      }

      if (pathname === '/' || pathname.startsWith('/files/')) {
        if (method !== 'GET') {
          return sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { Allow: 'GET' });
        }
        if (pathname === '/') return await handleViewer(req, res);
        return await handleViewerFile(req, res, url);
      }

      if (pathname === '/api/records') {
        if (method !== 'POST') {
          return sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
        }
        return await handleUpload(req, res);
      }

      if (pathname === '/api/web-data') {
        return await handleWebData(req, res, method);
      }

      return sendJson(res, 404, { ok: false, error: 'not_found' });
    } catch (error) {
      console.error('[error]', error);
      if (!res.headersSent) {
        return sendJson(res, 500, { ok: false, error: 'internal_error' });
      }
      res.destroy();
    }
  });
}

async function start() {
  const port = Number.parseInt(process.env.PORT ?? '', 10) || DEFAULT_PORT;
  const host = process.env.HOST ?? '0.0.0.0';
  const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? './uploads');

  await fs.mkdir(uploadDir, { recursive: true, mode: 0o750 });

  const server = createUploadServer({ uploadDir });
  server.listen(port, host, () => {
    console.log(`fuel-upload listening on http://${host}:${port}, uploads=${uploadDir}`);
  });

  const shutdown = (signal) => {
    console.log(`received ${signal}, shutting down`);
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

const isMain = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMain) {
  start().catch((error) => {
    console.error('failed to start', error);
    process.exit(1);
  });
}
