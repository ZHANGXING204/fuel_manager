import { extractCertificateFields, type TextBox } from './certificate-fields';
import type { BdnExtractedField } from './types';

/**
 * 从 BDN 照片的文字块抽出燃油信息。
 * 先取单证上的编号、批次、种类等标注，再补上合格证表格里的检测结果。
 */

const LABEL_SPECS: { name: string; labels: string[] }[] = [
  { name: 'BDN编号', labels: ['BDN编号', 'BDN号码', 'BDN号', 'BDNNO', 'BDNNUMBER', '供油凭证编号', '供油凭证号', '供油单号'] },
  { name: '燃油批次', labels: ['燃油批次', '批次号', '批号', 'BATCHNO', 'BATCHNUMBER', 'BATCH'] },
  { name: '燃油种类', labels: ['燃油种类', '油品名称', '燃油牌号', '产品名称', '油品', 'GRADE'] },
  { name: '硫含量', labels: ['硫含量', '含硫量', 'SULPHURCONTENT', 'SULFURCONTENT', 'SULPHUR', 'SULFUR'] },
  { name: '密度', labels: ['密度', 'DENSITY'] },
  { name: '黏度', labels: ['运动黏度', '运动粘度', '黏度', '粘度', 'VISCOSITY'] },
  { name: '闪点', labels: ['闪点', 'FLASHPOINT', 'FLASH'] },
  { name: '供油数量', labels: ['供油数量', '加油数量', '数量', 'QUANTITY'] },
];

const LABELS = LABEL_SPECS.flatMap((spec) =>
  spec.labels.map((label) => ({ name: spec.name, label })),
).sort((a, b) => b.label.length - a.label.length);

function plain(text: string): string {
  return text.replace(/\s+/g, '');
}

function compact(text: string): string {
  return plain(text).toUpperCase();
}

function cleanValue(value: string): string {
  const trimmed = value.replace(/^[:：]+/, '').replace(/[:：]+$/, '');
  if (!trimmed || trimmed.length > 40) return '';
  if (/^[-—–－.。]+$/.test(trimmed)) return '';
  return trimmed;
}

function centerY(box: TextBox): number {
  return box.top + box.height / 2;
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

function extractLabeledFields(boxes: TextBox[]): BdnExtractedField[] {
  const fields: BdnExtractedField[] = [];
  for (const row of clusterRows(boxes)) {
    const ordered = row.slice().sort((a, b) => a.left - b.left);
    const pieces = ordered.map((box) => plain(box.text)).filter((piece) => piece.length > 0);
    const raw = pieces.join('');
    const text = pieces.map((piece) => piece.toUpperCase()).join('');
    const boundaries = new Set<number>();
    let offset = 0;
    for (const piece of pieces) {
      offset += piece.length;
      boundaries.add(offset);
    }
    if (!text || text.includes('分析项目') || text.includes('检测结果') || text.includes('质量指标')) {
      continue;
    }
    let cursor = 0;
    while (cursor < text.length) {
      const hit = LABELS.find((item) => text.startsWith(item.label, cursor));
      if (!hit) {
        cursor += 1;
        continue;
      }
      const after = cursor + hit.label.length;
      const glued = text.slice(after);
      const short = hit.label.length < 3;
      const atBoundary = boundaries.has(after);
      if (short && !atBoundary && !glued.startsWith(':') && !glued.startsWith('：')) {
        cursor += 1;
        continue;
      }
      let end = text.length;
      for (let index = after; index < text.length; index += 1) {
        if (LABELS.some((item) => text.startsWith(item.label, index))) {
          end = index;
          break;
        }
      }
      const value = cleanValue(raw.slice(after, end));
      if (value) fields.push({ name: hit.name, value });
      cursor = Math.max(end, after);
    }
  }
  return fields;
}

function sameItem(left: string, right: string): boolean {
  const normalize = (text: string) => compact(text).replace(/[()（）]/g, '');
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length < b.length ? a : b;
  const longer = a.length < b.length ? b : a;
  return shorter.length >= 2 && longer.includes(shorter);
}

/** BDN 上要显示的燃油信息项，顺序即界面和记录表的展示顺序。 */
export const BDN_FIELD_ORDER = [
  'BDN编号',
  '燃油批次',
  '燃油种类',
  '硫含量',
  '密度',
  '黏度',
  '闪点',
  '供油数量',
] as const;

const FIELD_ORDER = [...BDN_FIELD_ORDER];

/**
 * 硫含量这一项必须按「检测结果」列取值。
 *
 * 早期实现用标签文字匹配，从「硫含量」这个标签往下抓后面的文字，
 * 结果抓到的是相邻的「质量指标」列（不大于 10）和「试验方法」列（GB/T258-2016），
 * 拼成 "/层kg)|不大1310GB/T258-2016" 这类垃圾，再拿去和限值比较必然误判。
 * 所以这里统一走表格列坐标提取，只认检测结果那一列。
 */
export function extractBdnSulfurValue(
  fields: { name: string; value: string }[],
): string | null {
  const hit = fields.find(
    (field) => field.name.includes('硫含量') || field.name.includes('含硫量'),
  );
  const value = (hit?.value ?? '').trim();
  return value || null;
}

/**
 * 抽出 BDN 上能对应上的燃油信息。没有对应标注时返回空数组。
 *
 * 硫含量只取表格「检测结果」列的值：标签文字匹配会把相邻的质量指标列
 * （不大于 10）和试验方法列（GB/T258-2016）一起粘进来，导致判定误判。
 */
export function extractBdnFuelInfo(boxes: TextBox[]): BdnExtractedField[] {
  const labels = extractLabeledFields(boxes);
  const table = extractCertificateFields(boxes);
  const used = new Set<string>();
  const fields: BdnExtractedField[] = [];

  const push = (field: BdnExtractedField) => {
    if (fields.some((item) => sameItem(item.name, field.name))) return;
    fields.push(field);
    used.add(field.name);
  };

  // 硫含量：只认检测结果列，读不到就留空，绝不退回标签匹配的拼接文本。
  const sulfurFromTable = table.find((field) => sameItem(field.name, '硫含量'));
  if (sulfurFromTable) {
    push({ name: '硫含量', value: sulfurFromTable.value });
  }
  used.add('硫含量');

  for (const name of FIELD_ORDER) {
    if (name === '硫含量') continue;
    const labeled = labels.find((field) => field.name === name);
    if (!labeled) continue;
    const measured = table.find((field) => sameItem(field.name, name));
    push(measured ? { name, value: measured.value } : labeled);
  }
  for (const field of labels) {
    if (used.has(field.name)) continue;
    push(field);
  }
  for (const field of table) {
    push(field);
  }
  return fields;
}

/** 识别不到时的统一文案。界面和记录表都用这一句，避免各写各的。 */
export const BDN_NOT_SCANNED = '未扫描到相关数据';

/**
 * 把 8 个项目按固定顺序补齐：识别到的用识别值，识别不到的统一标成「未扫描到相关数据」。
 * 顺序固定，未识别的项也占位，这样界面和记录表不会因为缺项而错位。
 */
export function bdnFieldsWithFallback(
  fields: BdnExtractedField[],
): { name: string; value: string }[] {
  return BDN_FIELD_ORDER.map((name) => {
    const hit = fields.find((field) => sameItem(field.name, name));
    const value = (hit?.value ?? '').trim();
    return { name, value: value || BDN_NOT_SCANNED };
  });
}
