import { clearPathPrefix, importFile } from './vfs';

/** Web 端清理当前流程图片的 VFS 目录。 */
export async function clearPhotoCache(): Promise<void> {
  await clearPathPrefix('active');
}

/** 将当前流程照片持久化到浏览器 VFS。 */
export async function persistPhoto(sourceUri: string, path: string): Promise<string> {
  return importFile(sourceUri, path);
}

/** 将照片从 VFS 当前目录复制到历史目录。 */
export async function copyPhotosToHistory(
  submissionId: string,
  uris: string[],
): Promise<string[]> {
  const result: string[] = [];
  for (let i = 0; i < uris.length; i++) {
    const uri = uris[i];
    if (!uri) {
      result.push('');
      continue;
    }
    try {
      result.push(await importFile(uri, `history/${submissionId}/photo-${i}`));
    } catch {
      result.push('');
    }
  }
  return result;
}

/** 删除单条历史记录关联的 VFS 图片。 */
export async function deleteHistoryPhotos(submissionId: string): Promise<void> {
  await clearPathPrefix(`history/${submissionId}`);
}

/** 清空所有历史 VFS 图片。 */
export async function deleteAllHistoryPhotos(): Promise<void> {
  await clearPathPrefix('history');
}
