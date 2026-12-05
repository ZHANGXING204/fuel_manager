import { Directory, File, Paths } from 'expo-file-system';

const PICKER_CACHE_DIR_NAME = 'ImagePicker';
const HISTORY_DIR_NAME = 'history';

/** 原生平台保留 expo-file-system 的缓存清理行为。 */
export async function clearPhotoCache(): Promise<void> {
  try {
    const pickerDir = new Directory(Paths.cache, PICKER_CACHE_DIR_NAME);
    if (pickerDir.exists) {
      for (const entry of pickerDir.list()) {
        if (!(entry instanceof File)) continue;
        try {
          entry.delete();
        } catch {
          // 单个文件删除失败时跳过，不影响其他文件
        }
      }
    }
  } catch {
    // 目录访问失败时静默忽略，避免阻断主流程
  }

  try {
    const cacheRoot = new Directory(Paths.cache);
    if (!cacheRoot.exists) return;
    for (const entry of cacheRoot.list()) {
      if (!(entry instanceof File)) continue;
      const ext = (entry.extension || '').toLowerCase();
      if (ext !== '.jpg' && ext !== '.jpeg') continue;
      try {
        entry.delete();
      } catch {
        // 单文件删除失败忽略
      }
    }
  } catch {
    // 目录访问失败忽略
  }
}

/** 原生平台照片先保留在 expo-file-system 缓存中，归档时再复制到历史目录。 */
export async function persistPhoto(sourceUri: string, _path: string): Promise<string> {
  return sourceUri;
}

/** 把缓存图片复制到 documents/history/<submissionId>/ 下。 */
export async function copyPhotosToHistory(
  submissionId: string,
  uris: string[],
): Promise<string[]> {
  const historyRoot = new Directory(Paths.document, HISTORY_DIR_NAME);
  if (!historyRoot.exists) historyRoot.create({ intermediates: true, idempotent: true });

  const destDir = new Directory(historyRoot, submissionId);
  if (destDir.exists) {
    try {
      destDir.delete();
    } catch {
      // 若无法删除则尝试继续复用
    }
  }
  destDir.create({ intermediates: true, idempotent: true });

  const result: string[] = [];
  for (let i = 0; i < uris.length; i++) {
    const uri = uris[i];
    if (!uri) {
      result.push('');
      continue;
    }
    try {
      const src = new File(uri);
      if (!src.exists) {
        result.push('');
        continue;
      }
      const ext = src.extension || '.jpg';
      const dest = new File(destDir, `photo-${i}${ext}`);
      src.copy(dest);
      result.push(dest.uri);
    } catch {
      result.push('');
    }
  }
  return result;
}

/** 删除单条历史记录关联的图片目录。 */
export async function deleteHistoryPhotos(submissionId: string): Promise<void> {
  try {
    const dir = new Directory(Paths.document, HISTORY_DIR_NAME, submissionId);
    if (dir.exists) dir.delete();
  } catch {
    // 删除失败时忽略，不影响历史条目的删除
  }
}

/** 清空所有历史图片目录。 */
export async function deleteAllHistoryPhotos(): Promise<void> {
  try {
    const root = new Directory(Paths.document, HISTORY_DIR_NAME);
    if (root.exists) root.delete();
  } catch {
    // 删除失败时忽略
  }
}
