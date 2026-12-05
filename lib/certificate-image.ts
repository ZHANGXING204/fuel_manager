import { Directory, File, Paths } from 'expo-file-system';

const SCAN_DIR_NAME = 'certificate-scan';

/**
 * 相册返回的地址可能是 content://，文字识别只能稳定读取应用自己的文件。
 * 选中后先复制到缓存，再交给扫描接口。
 */
export async function localizeCertificateImage(sourceUri: string): Promise<string> {
  const dir = new Directory(Paths.cache, SCAN_DIR_NAME);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const dest = new File(dir, `scan-${Date.now()}.jpg`);
  await new File(sourceUri).copy(dest);
  return dest.uri;
}
