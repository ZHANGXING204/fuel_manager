import { savePdfToDownloads } from 'download-saver';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import { Platform } from 'react-native';
import { loadEquipmentCatalog } from './equipment-catalog';
import { buildProcessSheet, processSheetFileName, type BuildProcessSheetInput } from './process-sheet';
import { renderProcessSheetHtml } from './process-sheet-html';
import { sessionRecordId } from './session-archive';
import { getSavedPdf, upsertSavedPdf, type SavedPdf, type UploadStatus } from './pdf-store';
import { uploadSavedPdf } from './upload-record';

export interface SavePdfResult {
  fileName: string;
  locationLabel: string;
  uploadStatus: UploadStatus;
}

async function writePdf(fileName: string, base64: string): Promise<{ uri: string; locationLabel: string }> {
  if (Platform.OS === 'android') {
    const uri = await savePdfToDownloads(fileName, base64);
    return { uri, locationLabel: '下载/船舶换油记录' };
  }

  const destination = new File(FileSystem.documentDirectory ?? '', fileName);
  if (destination.exists) destination.delete();
  destination.write(Uint8Array.from(globalThis.atob(base64), (char) => char.charCodeAt(0)));
  return { uri: destination.uri, locationLabel: '本机文档' };
}

function locationLabelForPlatform(): string {
  return Platform.OS === 'android' ? '下载/船舶换油记录' : '本机文档';
}

/**
 * 生成 PDF 并保存到用户本地存储，然后尝试上传。
 * 同一条换油记录只保存一次。不打开分享面板。网络不可用或上传失败时，记录保持为未上传。
 */
export async function saveProcessSheetPdf(input: BuildProcessSheetInput): Promise<SavePdfResult> {
  const existing = await getSavedPdf(sessionRecordId(input.session));
  if (existing) {
    return {
      fileName: existing.fileName,
      locationLabel: locationLabelForPlatform(),
      uploadStatus: existing.uploadStatus,
    };
  }

  const sheet = buildProcessSheet({ ...input, equipment: await loadEquipmentCatalog() });
  const printed = await Print.printToFileAsync({
    html: renderProcessSheetHtml(sheet),
    width: 595,
    height: 842,
  });
  const base64 = await FileSystem.readAsStringAsync(printed.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const fileName = processSheetFileName(sheet, input.vessel?.shipName);
  const stored = await writePdf(fileName, base64);
  try {
    new File(printed.uri).delete();
  } catch {
    // 临时文件清不掉不影响已保存的 PDF
  }

  const record: SavedPdf = {
    id: sessionRecordId(input.session),
    fileName,
    uri: stored.uri,
    savedAt: new Date().toISOString(),
    uploadStatus: 'pending',
  };
  await upsertSavedPdf(record);
  const uploadStatus = await uploadSavedPdf(record);
  return { fileName, locationLabel: stored.locationLabel, uploadStatus };
}
