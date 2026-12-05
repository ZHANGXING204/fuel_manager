import TextRecognition, { TextRecognitionScript } from '@react-native-ml-kit/text-recognition';

import type { TextBox } from './certificate-fields';

interface Frame {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface RecognizedPiece {
  text?: string;
  frame?: Frame;
}

interface RecognizedLine extends RecognizedPiece {
  elements?: RecognizedPiece[];
}

interface RecognizedBlock {
  lines?: RecognizedLine[];
}

interface RecognitionResult {
  blocks?: RecognizedBlock[];
}

function toBox(piece: RecognizedPiece): TextBox | null {
  if (!piece.text || !piece.frame) return null;
  return {
    text: piece.text,
    left: piece.frame.left,
    top: piece.frame.top,
    width: piece.frame.width,
    height: piece.frame.height,
  };
}

/**
 * 使用设备上的中文文字识别，返回每个文字块及其在照片中的位置。
 */
export async function recognizeTextBoxes(imageUri: string): Promise<TextBox[]> {
  const result = (await TextRecognition.recognize(
    imageUri,
    TextRecognitionScript.CHINESE,
  )) as RecognitionResult;
  const boxes: TextBox[] = [];
  for (const block of result.blocks ?? []) {
    for (const line of block.lines ?? []) {
      const elements = (line.elements ?? [])
        .map(toBox)
        .filter((box): box is TextBox => box !== null);
      if (elements.length > 0) {
        boxes.push(...elements);
        continue;
      }
      const lineBox = toBox(line);
      if (lineBox) boxes.push(lineBox);
    }
  }
  return boxes;
}
