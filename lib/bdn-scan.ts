import { extractBdnFuelInfo } from './bdn-extract';
import { localizeCertificateImage } from './certificate-image';
import { recognizeTextBoxes } from './certificate-ocr';
import type { BdnExtractedField } from './types';

/**
 * 识别一张 BDN 燃油信息照片，只返回抽出的字段。
 * 调用方负责存储；这里不决定界面是否展示。
 */
export async function scanBdnFuelInfo(imageUri: string): Promise<BdnExtractedField[]> {
  const uri = imageUri.trim();
  if (!uri) return [];
  const localUri = await localizeCertificateImage(uri);
  const boxes = await recognizeTextBoxes(localUri);
  return extractBdnFuelInfo(boxes);
}
