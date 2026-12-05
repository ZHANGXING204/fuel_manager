const DB_NAME = 'fuel-changeover-vfs';
const STORE_NAME = 'files';
const VFS_PREFIX = 'vfs://fuel-changeover/';

interface StoredFile {
  uri: string;
  blob: Blob;
}

let database: Promise<IDBDatabase> | null = null;
const objectUrls = new Map<string, string>();

function normalizePath(path: string): string {
  return path.split('/').filter(Boolean).join('/');
}

function decodeUri(uri: string): string {
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

function uriForPath(path: string): string {
  return `${VFS_PREFIX}${normalizePath(path)}`;
}

function openDatabase(): Promise<IDBDatabase> {
  if (database) return database;
  database = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'uri' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open VFS'));
  });
  return database;
}

async function readFile(uri: string): Promise<StoredFile | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(uri);
    request.onsuccess = () => resolve(request.result as StoredFile | undefined);
    request.onerror = () => reject(request.error ?? new Error('Unable to read VFS file'));
  });
}

async function writeFile(file: StoredFile): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(file);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to write VFS file'));
  });
}

async function sourceBlob(uri: string): Promise<Blob> {
  if (uri.startsWith(VFS_PREFIX)) {
    const stored = await readFile(uri);
    if (!stored) throw new Error(`VFS file not found: ${uri}`);
    return stored.blob;
  }
  const response = await fetch(uri);
  if (!response.ok) throw new Error(`Unable to fetch image: ${response.status}`);
  return response.blob();
}

function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to convert VFS file to data URI'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read VFS blob'));
    reader.readAsDataURL(blob);
  });
}

function asImageBlob(value: unknown): Blob {
  if (value instanceof Blob) {
    return value.type.startsWith('image/')
      ? value
      : new Blob([value], { type: 'image/jpeg' });
  }
  throw new Error('Invalid VFS blob');
}

/** 将图片写入浏览器 IndexedDB，并返回稳定的 VFS URI。 */
export async function importFile(sourceUri: string, path: string): Promise<string> {
  const uri = uriForPath(path);
  await writeFile({ uri, blob: await sourceBlob(sourceUri) });
  objectUrls.delete(uri);
  return uri;
}

/** 将 VFS URI 转换为图片组件可直接展示的 data URI。 */
export async function resolveUri(uri: string): Promise<string> {
  const normalizedUri = decodeUri(uri);
  if (!normalizedUri.startsWith(VFS_PREFIX)) return normalizedUri;
  const cached = objectUrls.get(normalizedUri);
  if (cached) return cached;
  const stored = await readFile(normalizedUri);
  if (!stored) return normalizedUri;
  const dataUri = await blobToDataUri(asImageBlob(stored.blob));
  objectUrls.set(normalizedUri, dataUri);
  return dataUri;
}

/** 删除浏览器 IndexedDB 中指定目录前缀下的文件。 */
export async function clearPathPrefix(prefix: string): Promise<void> {
  const directoryPrefix = uriForPath(prefix).replace(/\/$/, '') + '/';
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAllKeys();
    request.onsuccess = () => {
      for (const key of request.result) {
        if (String(key).startsWith(directoryPrefix)) store.delete(key);
      }
    };
    request.onerror = () => reject(request.error ?? new Error('Unable to list VFS files'));
    transaction.oncomplete = () => {
      for (const [uri, objectUrl] of objectUrls) {
        if (uri.startsWith(directoryPrefix)) {
          objectUrls.delete(uri);
        }
      }
      resolve();
    };
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to clear VFS files'));
  });
}
