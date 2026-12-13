import type { CertificateField } from './certificate-fields';

/**
 * 硫含量合规判定。
 *
 * 数据来源是拍照识别出的字段（合格证表格里的「硫含量」一行），
 * 只判硫含量这一项：不大于限值即合格，超过即不合格。
 * 其余项目（密度、闪点、黏度等）一律不参与判定。
 *
 * 注意与换油时间公式区分：公式里的 S_limit = 0.10% 是「降到什么水平算完成换油」，
 * 单位是百分比；这里的限值 10 对应表格上的 mg/kg 口径，两者不是一回事。
 */

/** 硫含量限值，单位与合格证表格一致（mg/kg） */
export const SULFUR_LIMIT = 10;

export type SulfurVerdict = '合格' | '不合格' | '未找到';

export interface SulfurCheck {
  verdict: SulfurVerdict;
  /** 解析出的数值，解析不出为 null */
  value: number | null;
  /** 表格上的原始写法，如 "2.1"、"<0.05" */
  raw: string;
  limit: number;
}

/** 表格里的一行。合格证和 BDN 抽出的字段都是这个形状。 */
type NamedField = Pick<CertificateField, 'name' | 'value'>;

/** 从字段里找出硫含量那一行。表头可能写成「硫含量」或「含硫量」。 */
export function findSulfurField(fields: NamedField[]): NamedField | null {
  return fields.find(
    (field) => field.name.includes('硫含量') || field.name.includes('含硫量'),
  ) ?? null;
}

/**
 * 解析合格证上的硫含量数值。
 * 兼容 "<0.05"、"≤10"、"2.1" 这类写法；`<0.05` 本身满足限值，取 0.05 比较即可。
 */
export function parseSulfurValue(raw: string | undefined): number | null {
  const text = (raw ?? '').trim();
  if (!text) return null;
  const cleaned = text.replace(/[<>≤≥~约＝=]/g, '').replace(/[,，]/g, '').trim();
  const match = cleaned.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * 只判硫含量：≤ 限值为合格，> 限值为不合格。
 * 表格里没有这一行、或数值读不出来，返回「未找到」，不猜结论。
 */
export function judgeSulfur(fields: NamedField[]): SulfurCheck {
  const field = findSulfurField(fields);
  if (!field) {
    return { verdict: '未找到', value: null, raw: '', limit: SULFUR_LIMIT };
  }
  const value = parseSulfurValue(field.value);
  if (value === null) {
    return { verdict: '未找到', value: null, raw: field.value, limit: SULFUR_LIMIT };
  }
  return {
    verdict: value <= SULFUR_LIMIT ? '合格' : '不合格',
    value,
    raw: field.value,
    limit: SULFUR_LIMIT,
  };
}

/** 判定结论的一句话说明，用于界面和记录表。 */
export function describeSulfur(check: SulfurCheck): string {
  if (check.verdict === '未找到') return '未扫描到对应数据';
  return `硫含量 ${check.raw} · ${check.verdict}（限值 ≤${check.limit}）`;
}
