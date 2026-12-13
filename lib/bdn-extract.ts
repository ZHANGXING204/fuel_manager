import { extractCertificateFields, type TextBox } from './certificate-fields';
import { isSulfurLabel, parseSulfurValue, SULFUR_LIMIT } from './fuel-compliance';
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
  const hit = fields.find((field) => isSulfurLabel(field.name));
  const value = (hit?.value ?? '').trim();
  return value || null;
}

/** 纯数字才算检测结果，可带 < ≤ 或单位。 */
function looksLikeMeasuredValue(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/[\u4e00-\u9fa5]/.test(t)) return false;
  if (/gbt|gb\s*\/\s*t|astm|iso/i.test(t)) return false;
  return /^[<>≤≥]?\s*\d+(?:\.\d+)?\s*(?:mg\/kg|%|ppm)?$/i.test(t);
}

/**
 * 直接按行取硫含量的实测值。
 *
 * 合格证上「硫含量」那一行从左到右是：分析项目 | 质量指标 | 检测结果 | 试验方法。
 * 例如「硫含量/(mg/kg)」|「不大于 10」|「2.1」|「SH/T 0689-2000」。
 *
 * 难点是「不大于」和「10」常被识别成两个独立文字块，光看数字分不出
 * 哪个是限值、哪个是实测值。所以这里跟踪是否刚出现过限值描述：
 * 出现过，紧随其后的那个数字是质量指标，要跳过；再往后的才是检测结果。
 */
export function pickSulfurFromRow(boxes: TextBox[]): string | null {
  const usable = boxes.filter((b) => b.text.trim());
  const anchor = usable.find((b) => isSulfurLabel(b.text));
  if (!anchor) return null;
  const anchorCx = anchor.left + anchor.width / 2;
  const anchorCy = anchor.top + anchor.height / 2;
  const anchorH = Math.max(anchor.height, 8);

  const sameRow = usable.filter((b) => {
    if (b === anchor) return false;
    const cy = b.top + b.height / 2;
    return Math.abs(cy - anchorCy) <= anchorH * 0.7;
  });

  // 只看锚点右侧的块，按横坐标从左到右
  const rightSide = sameRow
    .filter((b) => b.left + b.width / 2 > anchorCx)
    .sort((a, b) => a.left - b.left);

  const LIMIT_HINT = /不大于|不低于|不超过|不小于|小于|大于|≤|≥/;
  const METHOD_HINT = /GBT|GB\s*\/\s*T|SH\s*\/\s*T|NB\s*\/\s*SH|ASTM|ISO|EN\s*\d/i;
  // 纯数字（可带 < ≤ 或单位），且不含中文、标准号
  const pureNumber = (text: string) => {
    const t = text.trim();
    if (!t || /[\u4e00-\u9fa5]/.test(t) || METHOD_HINT.test(t)) return null;
    const m = t.match(/^[<>≤≥]?\s*(\d+(?:\.\d+)?)\s*(?:mg\/kg|%|ppm)?$/i);
    return m ? t : null;
  };

  let sawLimitHint = false;
  let limitNumberTaken = false;
  for (const box of rightSide) {
    const text = box.text.trim();
    if (!text) continue;
    // 试验方法列直接跳过，不能当成数值来源
    if (METHOD_HINT.test(text)) continue;
    if (LIMIT_HINT.test(text)) {
      // 限值描述可能自带数字，例如「不大于10」
      sawLimitHint = true;
      const hasNumber = /\d/.test(text);
      if (hasNumber) limitNumberTaken = true;
      continue;
    }
    const num = pureNumber(text);
    if (!num) continue;
    if (sawLimitHint && !limitNumberTaken) {
      // 这个数字是质量指标（限值），跳过
      limitNumberTaken = true;
      continue;
    }
    // 已经跳过限值，或者本来就没有限值描述 → 这是检测结果
    return num;
  }

  // 兜底 1：同一框里写了「不大于10 2.1」这种，取最后一个数字
  for (const box of rightSide) {
    const text = box.text.trim();
    if (METHOD_HINT.test(text)) continue;
    if (!LIMIT_HINT.test(text)) continue;
    const nums = text.match(/\d+(?:\.\d+)?/g);
    if (nums && nums.length >= 2) return nums[nums.length - 1];
  }
  return null;
}

/**
 * 处理 OCR 把整行合并成一个文本框的情况。
 *
 * 实测会出现「硫含量/(mg/kg)不大于102.1GB/T258-2016」这样的整行文本：
 * 质量指标「不大于 10」和检测结果「2.1」被粘成了 102.1。
 * 这里先剥掉标准号，再按限值关键字切开；若剩余部分以已知限值开头
 * （限值固定为 10 mg/kg），就剥掉限值取后面的实测值。
 * 仍然拆不干净就返回 null，宁可显示未扫描到，也不猜一个数去判不合格。
 */
export function pickSulfurFromMergedText(text: string | undefined): string | null {
  const raw = (text ?? '').replace(/\s+/g, '');
  if (!raw) return null;
  // 剥掉试验方法标准号（GB/T258-2016、SH/T0689-2000 等）
  const withoutMethod = raw
    .replace(
      /(?:GB\s*\/?\s*T|SH\s*\/?\s*T|NB\s*\/?\s*SH\s*\/?\s*T|ASTM|ISO|EN)\s*[\d.]+(?:[-—]\d{2,4})?(?:\(\d{4}\))?/gi,
      '',
    )
    .replace(/[()（）]/g, '');
  const limitMatch = withoutMethod.match(/不大于|不低于|不超过|不小于|≤|≥/);
  if (!limitMatch || limitMatch.index === undefined) return null;
  const afterLimit = withoutMethod
    .slice(limitMatch.index + limitMatch[0].length)
    .replace(/^[是为]*/, '');
  const nums = afterLimit.match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length === 0) return null;

  // 多个数字说明限值和实测值被空格或符号分开，取第二个
  if (nums.length >= 2) return nums[1];

  // 只有一个数字：可能是「限值+实测值」粘连，按已知限值 10 剥离
  const only = nums[0];
  if (only.startsWith(String(SULFUR_LIMIT)) && only.length > String(SULFUR_LIMIT).length) {
    const rest = only.slice(String(SULFUR_LIMIT).length);
    return rest || null;
  }
  // 剥离后不像实测值（例如只剩 3 位数），判定读不到
  if (/^\d{3,}(?:\.\d+)?$/.test(only)) return null;
  return only;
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

  // 硫含量按优先级尝试多个来源，取第一个能解析成干净数值的：
  // 1) 合格表「检测结果」列  2) 「标签：值」形式  3) 按行扫描  4) 整行合并文本
  // 每次都用 parseSulfurValue 校验，像 "/层kg)|不大1310GB/T258-2016"
  // 这种拼接文本会被判为无效，继续尝试下一个来源。
  const sulfurFromTable = table.find((field) => isSulfurLabel(field.name));
  const sulfurFromLabel = labels.find((field) => isSulfurLabel(field.name));
  const candidates = [
    sulfurFromTable?.value,
    sulfurFromLabel?.value,
    pickSulfurFromRow(boxes),
    pickSulfurFromMergedText(
      [...table.map((f) => f.value), ...labels.map((f) => f.value)].join(' '),
    ),
  ];
  let sulfurValue = '';
  for (const candidate of candidates) {
    const text = (candidate ?? '').trim();
    if (!text) continue;
    if (parseSulfurValue(text) !== null) {
      sulfurValue = text;
      break;
    }
  }
  if (sulfurValue) {
    push({ name: '硫含量', value: sulfurValue });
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
