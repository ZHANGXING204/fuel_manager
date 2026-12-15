import http from 'node:http';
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

  return http.createServer(async (req, res) => {
    try {
      const method = req.method ?? 'GET';
      const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;

      if (method === 'GET' && pathname === '/health') {
        return sendJson(res, 200, {
          ok: true,
          service: 'fuel-upload',
          maxUploadBytes,
          authRequired: apiKey.length > 0,
          time: new Date().toISOString(),
        });
      }

      if (pathname === '/api/records') {
        if (method !== 'POST') {
          return sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
        }
        return await handleUpload(req, res);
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
