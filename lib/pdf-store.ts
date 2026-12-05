import AsyncStorage from '@react-native-async-storage/async-storage';

const PDF_KEY = '@fuel_changeover_saved_pdfs';

export type UploadStatus = 'uploaded' | 'pending';

/** 一次保存产生的 PDF，以及它是否已经传到服务器。 */
export interface SavedPdf {
  id: string;
  fileName: string;
  /** 用户本地存储中的文件地址 */
  uri: string;
  savedAt: string;
  uploadStatus: UploadStatus;
  uploadedAt?: string;
}

export async function loadSavedPdfs(): Promise<SavedPdf[]> {
  try {
    const raw = await AsyncStorage.getItem(PDF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as SavedPdf[] : [];
  } catch {
    return [];
  }
}

export async function getSavedPdf(id: string): Promise<SavedPdf | null> {
  const list = await loadSavedPdfs();
  return list.find((item) => item.id === id) ?? null;
}

export async function saveSavedPdfs(list: SavedPdf[]): Promise<void> {
  await AsyncStorage.setItem(PDF_KEY, JSON.stringify(list));
}

export async function upsertSavedPdf(record: SavedPdf): Promise<void> {
  const list = await loadSavedPdfs();
  const rest = list.filter((item) => item.id !== record.id);
  rest.push(record);
  await saveSavedPdfs(rest);
}

export async function markPdfUploaded(id: string, uploadedAt = new Date().toISOString()): Promise<void> {
  const list = await loadSavedPdfs();
  await saveSavedPdfs(list.map((item) => (
    item.id === id ? { ...item, uploadStatus: 'uploaded', uploadedAt } : item
  )));
}

export async function listPendingPdfs(): Promise<SavedPdf[]> {
  const list = await loadSavedPdfs();
  return list.filter((item) => item.uploadStatus === 'pending');
}

export async function removeSavedPdf(id: string): Promise<void> {
  const list = await loadSavedPdfs();
  await saveSavedPdfs(list.filter((item) => item.id !== id));
}

export async function clearSavedPdfs(): Promise<void> {
  await AsyncStorage.removeItem(PDF_KEY);
}
