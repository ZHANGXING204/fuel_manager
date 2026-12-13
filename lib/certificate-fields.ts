/**
 * 从合格证文字块中抽出「分析项目」和「检测结果」。
 * 只依赖文字坐标，方便在没有相机的情况下核对列配对。
 */

export interface TextBox {
  text: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface CertificateField {
  /** 分析项目 */
  name: string;
  /** 检测结果 */
  value: string;
}

type ColumnKey = 'name' | 'spec' | 'value' | 'method';

/**
 * 各列可能出现的表头写法。合格证版式不统一，只认一种会识别失败。
 */
const COLUMN_LABELS: { key: ColumnKey; labels: string[] }[] = [
  { key: 'name', labels: ['分析项目', '检验项目', '检测项目', '项目'] },
  { key: 'spec', labels: ['质量指标', '技术指标', '指标', '标准要求'] },
  { key: 'value', labels: ['检测结果', '检验结果', '实测结果', '检测值', '检验值', '结果'] },
  { key: 'method', labels: ['试验方法', '检验方法', '检测方法', '方法'] },
];

function compact(text: string): string {
  return text.replace(/\s+/g, '');
}

function centerX(box: TextBox): number {
  return box.left + box.width / 2;
}

function centerY(box: TextBox): number {
  return box.top + box.height / 2;
}

function right(box: TextBox): number {
  return box.left + box.width;
}

function bottom(box: TextBox): number {
  return box.top + box.height;
}

/**
 * 找出某个列的表头。
 *
 * 先看单个文字块里是否直接含这个列名（最常见），
 * 再把同一行相邻的小块拼起来比对，应对表头被拆开的版式。
 * 只要含列名就认，不要求严格等长——真实合格证常写成「检测结果(mg/kg)」这类。
 */
function findLabelBox(boxes: TextBox[], labels: string[]): TextBox | null {
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);
  // 1) 单个块直接包含列名
  for (const label of labels) {
    for (const box of sorted) {
      if (compact(box.text).includes(label)) {
        return { text: label, left: box.left, top: box.top, width: box.width, height: box.height };
      }
    }
  }
  // 2) 同一行相邻块拼起来包含列名
  for (const label of labels) {
    for (let i = 0; i < sorted.length; i += 1) {
      const anchor = sorted[i];
      let text = '';
      let left = anchor.left;
      let top = anchor.top;
      let farRight = right(anchor);
      let farBottom = bottom(anchor);
      for (let j = i; j < sorted.length && j < i + 8; j += 1) {
        const part = sorted[j];
        if (Math.abs(centerY(part) - centerY(anchor)) > Math.max(anchor.height, part.height) * 0.7) {
          break;
        }
        if (j > i && part.left > farRight + Math.max(anchor.height, 12)) break;
        text += compact(part.text);
        farRight = Math.max(farRight, right(part));
        farBottom = Math.max(farBottom, bottom(part));
        if (text.includes(label)) {
          return { text: label, left, top, width: farRight - left, height: farBottom - top };
        }
        if (text.length > label.length + 4) break;
      }
    }
  }
  return null;
}

interface Interval {
  key: ColumnKey;
  start: number;
  end: number;
}

function columnIntervals(headers: Partial<Record<ColumnKey, TextBox>>): Interval[] {
  const name = headers.name;
  const spec = headers.spec;
  const value = headers.value;
  const method = headers.method;
  if (!name || !value) return [];

  if (!spec) {
    const gapStart = right(name);
    const gapEnd = value.left;
    const nameEnd = gapStart + Math.max(0, gapEnd - gapStart) * 0.5;
    const valueEnd = method ? (right(value) + method.left) / 2 : right(value) + Math.max(value.width, 48);
    const valueStart = value.left - Math.max(12, value.width * 0.25);
    return [
      { key: 'name', start: Number.NEGATIVE_INFINITY, end: nameEnd },
      { key: 'value', start: valueStart, end: valueEnd },
    ];
  }

  const present = COLUMN_LABELS.flatMap(({ key }) => (headers[key] ? [key] : []));
  return present.map((key, index) => {
    const box = headers[key]!;
    const prev = index > 0 ? headers[present[index - 1]]! : null;
    const next = index < present.length - 1 ? headers[present[index + 1]]! : null;
    return {
      key,
      start: prev ? (right(prev) + box.left) / 2 : Number.NEGATIVE_INFINITY,
      end: next ? (right(box) + next.left) / 2 : Number.POSITIVE_INFINITY,
    };
  });
}

function columnAt(x: number, intervals: Interval[]): ColumnKey | null {
  const hit = intervals.find((interval) => x >= interval.start && x < interval.end);
  return hit?.key ?? null;
}

function clusterRows(boxes: TextBox[]): TextBox[][] {
  const sorted = [...boxes].sort((a, b) => centerY(a) - centerY(b) || a.left - b.left);
  const rows: TextBox[][] = [];
  for (const box of sorted) {
    const row = rows[rows.length - 1];
    if (!row) {
      rows.push([box]);
      continue;
    }
    const anchor = row.reduce((sum, item) => sum + centerY(item), 0) / row.length;
    const height = Math.max(box.height, ...row.map((item) => item.height), 1);
    if (Math.abs(centerY(box) - anchor) > height * 0.55) rows.push([box]);
    else row.push(box);
  }
  return rows;
}

function joinText(parts: TextBox[]): string {
  return parts
    .sort((a, b) => a.left - b.left)
    .map((part) => compact(part.text))
    .join('');
}

function isDash(value: string): boolean {
  return /^[-—–－]+$/.test(value);
}

/**
 * 按表头横坐标划出两列，逐行返回字段名和检测结果。
 * 「以下空白」之后的签章、结论不再计入。
 */
export function extractCertificateFields(boxes: TextBox[]): CertificateField[] {
  const usable = boxes.filter((box) => compact(box.text).length > 0 && box.width > 0 && box.height > 0);
  const headers: Partial<Record<ColumnKey, TextBox>> = {};
  for (const column of COLUMN_LABELS) {
    const found = findLabelBox(usable, column.labels);
    if (found) headers[column.key] = found;
  }
  const intervals = columnIntervals(headers);
  if (!headers.name || !headers.value || intervals.length === 0) return [];

  const headerBottom = Math.max(
    ...COLUMN_LABELS.map((column) => headers[column.key])
      .filter((box): box is TextBox => !!box)
      .map((box) => bottom(box)),
  );
  const body = usable.filter((box) => centerY(box) > headerBottom);
  const fields: CertificateField[] = [];

  for (const row of clusterRows(body)) {
    const grouped: Record<ColumnKey, TextBox[]> = { name: [], spec: [], value: [], method: [] };
    for (const box of row) {
      const key = columnAt(centerX(box), intervals);
      if (key) grouped[key].push(box);
    }
    const name = joinText(grouped.name);
    const value = joinText(grouped.value);
    if (name.includes('以下空白')) break;
    if (!name || !value || isDash(value)) continue;
    // 表头行本身不当作数据
    const isHeaderRow = COLUMN_LABELS.some((column) =>
      column.labels.some((label) => name.includes(label) || label.includes(name)),
    );
    if (isHeaderRow) continue;
    fields.push({ name, value });
  }

  return fields;
}
