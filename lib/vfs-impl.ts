import { Directory, File, Paths } from 'expo-file-system';

const ROOT_DIR = 'fuel-changeover-vfs';

function pathSegments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

function fileForPath(path: string): File {
  const segments = pathSegments(path);
  const name = segments.pop();
  if (!name) throw new Error('VFS file path is empty');
  const directory = new Directory(Paths.document, ROOT_DIR, ...segments);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  return new File(directory, name);
}

/** 将本地文件复制到 VFS；原生平台使用 expo-file-system。 */
export async function importFile(sourceUri: string, path: string): Promise<string> {
  const destination = fileForPath(path);
  if (destination.exists) destination.delete();
  new File(sourceUri).copy(destination);
  return destination.uri;
}

/** 原生平台 URI 本身就是可直接展示的持久化文件 URI。 */
export async function resolveUri(uri: string): Promise<string> {
  return uri;
}

/** 原生平台按目录前缀删除 VFS 文件。 */
export async function clearPathPrefix(prefix: string): Promise<void> {
  const segments = pathSegments(prefix);
  const directory = new Directory(Paths.document, ROOT_DIR, ...segments);
  if (directory.exists) directory.delete();
}
