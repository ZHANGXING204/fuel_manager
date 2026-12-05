import { File } from 'expo-file-system';
import { getApiBaseUrl } from './api';
import { isNetworkAvailable } from './network';
import {
  listPendingPdfs,
  markPdfUploaded,
  type SavedPdf,
} from './pdf-store';

let retrying = false;

async function postPdf(record: SavedPdf): Promise<void> {
  const result = await new File(record.uri).upload(`${getApiBaseUrl()}/api/records`, {
    httpMethod: 'POST',
    headers: {
      'Content-Type': 'application/pdf',
      'X-Record-Id': encodeURIComponent(record.id),
      'X-File-Name': encodeURIComponent(record.fileName),
    },
  });
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`upload failed: ${result.status} ${result.body}`);
  }
}

/**
 * 网络正常则上传这一份 PDF。网络断开或上传失败时保持未上传。
 * @returns 上传后的状态
 */
export async function uploadSavedPdf(record: SavedPdf): Promise<SavedPdf['uploadStatus']> {
  if (!getApiBaseUrl()) return 'pending';
  const online = await isNetworkAvailable();
  if (!online) {
    console.warn('upload skipped: device reports offline', record.id);
    return 'pending';
  }
  try {
    await postPdf(record);
    await markPdfUploaded(record.id);
    return 'uploaded';
  } catch (error) {
    console.warn('upload failed', record.id, record.uri, error);
    return 'pending';
  }
}

/** 把所有标记为未上传的 PDF 再传一次。网络仍不可用时直接返回。 */
export async function retryPendingUploads(): Promise<void> {
  if (retrying || !getApiBaseUrl()) return;
  if (!(await isNetworkAvailable())) return;
  retrying = true;
  try {
    const pending = await listPendingPdfs();
    for (const record of pending) {
      await uploadSavedPdf(record);
    }
  } finally {
    retrying = false;
  }
}
