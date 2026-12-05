import type { TextBox } from './certificate-fields';

/**
 * 非 Android 平台没有合格证识别引擎。
 * Android 实现见 certificate-ocr.android.ts。
 */
export async function recognizeTextBoxes(_imageUri: string): Promise<TextBox[]> {
  throw new Error('拍照扫描目前只在 Android 上可用');
}
