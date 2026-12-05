import { requireNativeModule } from 'expo-modules-core';

const DownloadSaver = requireNativeModule<{
  savePdf(fileName: string, base64: string): Promise<string>;
}>('DownloadSaver');

/** 把 PDF 直接写入系统下载目录下的「船舶换油记录」，不弹出目录选择。 */
export function savePdfToDownloads(fileName: string, base64: string): Promise<string> {
  return DownloadSaver.savePdf(fileName, base64);
}
