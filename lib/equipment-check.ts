import type { EquipmentInspection, FuelSystemSelection } from './types';

/**
 * 燃油系统设备检查表：每个关键时间节点填报一次。
 *
 * 后台评估参数（不对用户展示）：
 * - a1：初始值为 1.0（Σa 的基数）
 * - an（a2~a22）：初始值为 0，异常时按表格扣分（负值）
 * - b1、b2：初始值为 1，不满足要求时置 0（否决项）
 * - c1：换油前/中/后三个节点为 1.0，进江安全节点为 0.8
 * - d1：初始值为 1.0（燃油系统类别系数，由 fuelSystem 提供）
 *
 * 风险系数 R = Σa × Πb × Πc × Πd
 * 其中 Σa = a1 + Σan，Πb = b1×b2，Πc = c1，Πd = d1
 *
 * 风险等级：R ≥ 1.3 低风险；0.8 ≤ R < 1.3 中风险；R < 0.8 高风险
 */

export type CheckInputType = 'photo' | 'choice' | 'numeric';

export interface EquipmentCheckItem {
  /** 评估系数键：b1 / b2 / a2~a22 */
  key: string;
  /** 所属设备 */
  equipment: string;
  /** 检查项目（选项） */
  item: string;
  /** 录入方式 */
  inputType: CheckInputType;
  /** choice 类型选项 */
  options?: string[];
  /** numeric 类型单位 */
  unit?: string;
  /** 录入提示备注 */
  note?: string;
}

/** 每个设备的检查项 */
export const EQUIPMENT_CHECK_ITEMS: EquipmentCheckItem[] = [
  {
    key: 'b1',
    equipment: '燃油舱',
    item: 'BDN燃油信息录入（全程录入一次即可）',
    inputType: 'photo',
  },
  {
    key: 'b2',
    equipment: '沉淀柜',
    item: '是否有大量沉淀',
    inputType: 'choice',
    options: ['无', '有'],
  },
  {
    key: 'a2',
    equipment: '分油机',
    item: '是否堵塞或跑油',
    inputType: 'choice',
    options: ['正常', '故障'],
  },
  {
    key: 'a3',
    equipment: '日用柜',
    item: '出口温度',
    inputType: 'numeric',
    unit: '℃',
  },
  {
    key: 'a20',
    equipment: '三通阀',
    item: '温度（是否在合适温度下操作）',
    inputType: 'choice',
    options: ['是', '否'],
  },
  {
    key: 'a21',
    equipment: '三通阀',
    item: '转换速度',
    inputType: 'choice',
    options: ['缓慢', '一般', '较快'],
  },
  {
    key: 'a4',
    equipment: '滤器',
    item: '是否堵塞（压差过高）',
    inputType: 'choice',
    options: ['正常', '堵塞'],
  },
  {
    key: 'a10',
    equipment: '供应泵',
    item: '压力',
    inputType: 'numeric',
    unit: 'MPa',
  },
  {
    key: 'a11',
    equipment: '循环泵',
    item: '压力',
    inputType: 'numeric',
    unit: 'MPa',
  },
  {
    key: 'a22',
    equipment: '加热器',
    item: '操作（是否停止加热）',
    inputType: 'choice',
    options: ['是', '否'],
  },
  {
    key: 'a12',
    equipment: '加热器',
    item: '温度（输入参数，温度或黏度）',
    inputType: 'numeric',
    unit: '℃',
  },
  {
    key: 'a5',
    equipment: '精滤器',
    item: '是否堵塞',
    inputType: 'choice',
    options: ['是', '否'],
  },
  {
    key: 'a6',
    equipment: '高压泵',
    item: '是否故障',
    inputType: 'choice',
    options: ['正常', '漏油', '气穴'],
  },
  {
    key: 'a7',
    equipment: '主机',
    item: '排气温度（即使一缸有问题也要记录）',
    inputType: 'choice',
    options: ['正常', '不正常'],
  },
  {
    key: 'a8',
    equipment: '主机',
    item: '转速（偏离 ±5%）',
    inputType: 'choice',
    options: ['正常', '偏离'],
  },
  {
    key: 'a9',
    equipment: '主机',
    item: '负荷（下降 10%）',
    inputType: 'choice',
    options: ['正常', '下降'],
  },
];

/** 数值录入类检查项（需同时录入数值并判断是否偏离正常值） */
export const NUMERIC_KEYS = ['a3', 'a10', 'a11', 'a12'] as const;

/** 节点 c1 系数：换油前/中/后为 1.0，进江安全节点为 0.8 */
export function nodeC1(nodeName: string): number {
  return nodeName.startsWith('进江安全节点') ? 0.8 : 1.0;
}

/** 风险等级 */
export type RiskRank = 'low' | 'medium' | 'high';

export interface CurrentRiskFactor {
  key: keyof EquipmentInspection;
  equipment: string;
  title: string;
  detail: string;
}

const RISK_FACTOR_META: Record<
  string,
  Omit<CurrentRiskFactor, 'key' | 'detail'>
> = {
  b1: { equipment: '燃油舱', title: 'BDN 燃油信息不满足要求' },
  b2: { equipment: '沉淀柜', title: '发现大量沉淀' },
  a2: { equipment: '分油机', title: '堵塞或跑油' },
  a3: { equipment: '日用柜', title: '出口温度偏离正常值' },
  a4: { equipment: '滤器', title: '滤器堵塞或压差过高' },
  a5: { equipment: '精滤器', title: '精滤器堵塞' },
  a6: { equipment: '高压泵', title: '高压泵运行异常' },
  a7: { equipment: '主机', title: '排气温度异常' },
  a8: { equipment: '主机', title: '转速偏离 ±5%' },
  a9: { equipment: '主机', title: '负荷下降 10%' },
  a10: { equipment: '供应泵', title: '压力偏离正常值' },
  a11: { equipment: '循环泵', title: '压力偏离正常值' },
  a12: { equipment: '加热器', title: '温度或黏度偏离正常值' },
  a20: { equipment: '三通阀', title: '未在合适温度下操作' },
  a21: { equipment: '三通阀', title: '转换速度较快' },
  a22: { equipment: '加热器', title: '换油时未停止加热' },
};

/** 按关键节点顺序取得最后一个存在检查草稿的节点。 */
export function getLatestInspection(session: {
  keyNodes?: { names?: string[] };
  inspections?: Record<string, EquipmentInspection>;
}): { nodeName: string; inspection: EquipmentInspection } | null {
  let latest: { nodeName: string; inspection: EquipmentInspection } | null = null;
  for (const nodeName of session.keyNodes?.names ?? []) {
    const inspection = session.inspections?.[nodeName];
    if (inspection) latest = { nodeName, inspection };
  }
  return latest;
}

/** 从最近填写的检查草稿中提取当前实际触发的风险因素。 */
export function getCurrentRiskFactors(
  inspection: EquipmentInspection,
): CurrentRiskFactor[] {
  const triggered: string[] = [];
  if (!inspection.b1) triggered.push('b1');
  if (!inspection.b2) triggered.push('b2');
  for (const key of ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12'] as const) {
    if (inspection[key]) triggered.push(key);
  }
  if (!inspection.a20) triggered.push('a20');
  if (inspection.a21) triggered.push('a21');
  if (!inspection.a22) triggered.push('a22');

  return triggered.map((key) => {
    const meta = RISK_FACTOR_META[key];
    const recorded = inspection.numericValues?.[key] ?? inspection.choiceValues?.[key];
    const unit = EQUIPMENT_CHECK_ITEMS.find((item) => item.key === key)?.unit;
    return {
      key: key as keyof EquipmentInspection,
      ...meta,
      detail: recorded ? `记录值：${recorded}${unit ?? ''}` : '检查结果触发风险条件',
    };
  });
}

/** 由 R 推导风险等级：R ≥ 1.3 低；0.8 ≤ R < 1.3 中；R < 0.8 高 */
export function rankFromR(r: number): RiskRank {
  if (r >= 1.3) return 'low';
  if (r >= 0.8) return 'medium';
  return 'high';
}

/**
 * 计算单节点的风险系数 R。
 * R = Σa × Πb × Πc × Πd
 */
export function evaluateInspection(
  inspection: EquipmentInspection,
  nodeName: string,
  fuelSystem?: FuelSystemSelection,
): { coefficients: Record<string, number>; score: number } {
  // 初始值
  const a1 = 1.0;
  const d1 = fuelSystem?.d1 ?? 1.0;
  const c1 = nodeC1(nodeName);
  const coefficients: Record<string, number> = {
    a1,
    d1,
    c1,
    b1: 1,
    b2: 1,
    a2: 0,
    a3: 0,
    a4: 0,
    a5: 0,
    a6: 0,
    a7: 0,
    a8: 0,
    a9: 0,
    a10: 0,
    a11: 0,
    a12: 0,
    a20: 0,
    a21: 0,
    a22: 0,
  };

  // 否决项：不满足要求置 0
  if (inspection.b1 === false) coefficients.b1 = 0;
  if (inspection.b2 === false) coefficients.b2 = 0;

  // 扣分项（true = 触发异常）
  if (inspection.a2 === true) coefficients.a2 = -0.1;
  if (inspection.a3 === true) coefficients.a3 = -0.1;
  if (inspection.a4 === true) coefficients.a4 = -0.1;
  if (inspection.a5 === true) coefficients.a5 = -0.1;
  if (inspection.a6 === true) coefficients.a6 = -0.5;
  if (inspection.a7 === true) coefficients.a7 = -0.3;
  if (inspection.a8 === true) coefficients.a8 = -0.3;
  if (inspection.a9 === true) coefficients.a9 = -0.3;
  if (inspection.a10 === true) coefficients.a10 = -0.1;
  if (inspection.a11 === true) coefficients.a11 = -0.1;
  if (inspection.a12 === true) coefficients.a12 = -0.1;
  // 三通阀温度：不在合适温度（否）触发
  if (inspection.a20 === false) coefficients.a20 = -0.1;
  // 三通阀转换较快触发
  if (inspection.a21 === true) coefficients.a21 = -0.1;
  // 加热器未停止加热（否）触发
  if (inspection.a22 === false) coefficients.a22 = -0.1;

  const sumA =
    a1 +
    coefficients.a2 +
    coefficients.a3 +
    coefficients.a4 +
    coefficients.a5 +
    coefficients.a6 +
    coefficients.a7 +
    coefficients.a8 +
    coefficients.a9 +
    coefficients.a10 +
    coefficients.a11 +
    coefficients.a12 +
    coefficients.a20 +
    coefficients.a21 +
    coefficients.a22;

  const prodB = coefficients.b1 * coefficients.b2;
  const score = sumA * prodB * c1 * d1;
  return { coefficients, score };
}

/**
 * 判断单次节点检查是否已完整填写。
 * BDN 照片为全程一次项（bdnFilled 单独传入），其余各项需全部填写。
 */
export function isInspectionComplete(
  inspection: EquipmentInspection | undefined,
  bdnFilled: boolean,
): boolean {
  if (!inspection) return false;
  const choiceKeys = [
    'b2',
    'a2',
    'a20',
    'a21',
    'a4',
    'a22',
    'a5',
    'a6',
    'a7',
    'a8',
    'a9',
  ] as const;
  const numericKeys = ['a3', 'a10', 'a11', 'a12'] as const;
  // 单选项必须由用户显式作答，不能使用风险计算的布尔默认值代替。
  const choicesOk = choiceKeys.every(
    (k) => (inspection.choiceValues[k] ?? '').trim() !== '',
  );
  // 数值项：数值与“正常/偏离”均需显式录入。
  const numericsOk = numericKeys.every(
    (k) =>
      (inspection.choiceValues[k] ?? '').trim() !== '' &&
      (inspection.numericValues[k] ?? '').trim() !== '',
  );
  return choicesOk && numericsOk && bdnFilled;
}

/**
 * 计算整个流程的风险：
 * 取最后一个已填写节点的 R 作为当前风险估计值（按关键节点顺序）。
 */
export function evaluateSessionRisk(session: {
  keyNodes?: { names?: string[] };
  inspections?: Record<string, EquipmentInspection>;
  fuelSystem?: FuelSystemSelection;
}): { r: number | null; rank: RiskRank | null } {
  if (
    (session.keyNodes?.names?.length ?? 0) === 0 ||
    Object.keys(session.inspections ?? {}).length === 0
  ) {
    return { r: null, rank: null };
  }
  const lastFilled = getLatestInspection(session);
  if (!lastFilled) return { r: null, rank: null };
  const { score } = evaluateInspection(
    lastFilled.inspection,
    lastFilled.nodeName,
    session.fuelSystem,
  );
  const rank = getCurrentRiskFactors(lastFilled.inspection).length === 0
    ? 'low'
    : rankFromR(score);
  return { r: score, rank };
}
