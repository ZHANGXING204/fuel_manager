import { extractCertificateFields, type CertificateField } from './certificate-fields';
import { recognizeTextBoxes } from './certificate-ocr';

export type { CertificateField };

/**
 * 合格证扫描的对外结果。
 * 只包含分析项目和检测结果，顺序与表格从上到下一致。
 */
export interface CertificateScanResponse {
  fields: CertificateField[];
}

/**
 * 扫描一张产品质量合格证，返回分析项目和检测结果。
 * 这是该功能对外的唯一接口；页面和其他调用方都通过它拿字段。
 */
export async function scanQualityCertificate(imageUri: string): Promise<CertificateScanResponse> {
  const uri = imageUri.trim();
  if (!uri) {
    throw new Error('没有可识别的照片');
  }
  const boxes = await recognizeTextBoxes(uri);
  return { fields: extractCertificateFields(boxes) };
}
