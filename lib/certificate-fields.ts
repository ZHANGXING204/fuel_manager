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

const COLUMN_LABELS: { key: ColumnKey; label: string }[] = [
  { key: 'name', label: '分析项目' },
  { key: 'spec', label: '质量指标' },
  { key: 'value', label: '检测结果' },
  { key: 'method', label: '试验方法' },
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
 * 表头可能被拆成多个文字块，按同一行从左向右拼回去。
 */
function findLabelBox(boxes: TextBox[], label: string): TextBox | null {
  const sorted = [...boxes].sort((a, b) => a.top - b.top || a.left - b.left);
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
      if (text.includes(label) && text.length <= label.length + 2) {
        return { text: label, left, top, width: farRight - left, height: farBottom - top };
      }
      if (text.length > label.length + 2 && !label.startsWith(text)) break;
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
    const found = findLabelBox(usable, column.label);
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
    if (COLUMN_LABELS.some((column) => column.label === name)) continue;
    fields.push({ name, value });
  }

  return fields;
}
