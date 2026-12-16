import { judgeSulfur } from './fuel-compliance';
import type {
  ClosureState,
  DataSource,
  EquipmentInspection,
  FaultFollowup,
  SafetyLevel,
  Session,
} from './types';

/**
 * 燃油系统设备检查表：每个关键时间节点填报一次。
 *
 * 文档规定：
 * R = (1 + 燃油系统扣分 + 主机扣分) × b1 × b2
 * - b1：燃油状态。不满足要求为 0，否则为 1。拍照录入本身不把 b1 判成 0。
 * - b2：上一节点故障。未消除为 0，否则为 1。为 0 时 R 为 0，即高风险。
 * - 三通阀是否出现/计入由设备配置中的“是否有自动燃油转换控制系统”决定：
 *   选了“否”（有三通阀）时每个节点都计入，选了“是”时不计入。
 * - “是否有自动温控”选了“是”时隐藏燃油加热器检查项。
 * - 低风险 R≥1.0，高风险 R≤0.5，其余为中风险。
 * - 缺失数据不得按正常处理。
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
  /** 仅记录数值，不做正常/偏离判断 */
  plain?: boolean;
  /** 普通数值项旁边仍要显示的设定值来源（只读，不参与自动比较） */
  referenceFrom?: string;
  /** 实测值/设定值显示名称 */
  measuredLabel?: string;
  referenceLabel?: string;
  /**
   * 需要与正常值比较偏差（文档里带 ±% 的项）。
   * 填了参考值时按公式自动判定，没填参考值时才退回人工选择。
   */
  deviation?: boolean;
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
    deviation: true,
  },
  {
    key: 'a20',
    equipment: '三通阀',
    item: '温度（是否在合适温度下操作）',
    inputType: 'numeric',
    unit: '℃',
    deviation: true,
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
    deviation: true,
  },
  {
    key: 'a11',
    equipment: '循环泵',
    item: '压力',
    inputType: 'numeric',
    unit: 'MPa',
    deviation: true,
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
    deviation: true,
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
    options: ['正常', '异常'],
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
    item: '实际转速（浮动超过5%为异常）',
    inputType: 'choice',
    options: ['正常', '异常'],
  },
  {
    key: 'a9',
    equipment: '主机',
    item: '负荷（浮动超过5%为异常）',
    inputType: 'choice',
    options: ['正常', '异常'],
  },
  {
    key: 'a19',
    equipment: '传感器',
    item: '温度/压力/黏度/压差是否报警',
    inputType: 'choice',
    options: ['正常', '报警'],
  },
];

/** 数值录入类检查项（含偏差项、只记录项） */
export const NUMERIC_KEYS = ['a3', 'a10', 'a11', 'a12'] as const;

export interface CheckVisibility {
  /** 没有自动燃油转换控制系统（即有三通阀）时为 true */
  valve: boolean;
  /** 没有自动温控时为 true */
  heater: boolean;
}

/** 由设备配置推导出的检查项可见性。 */
export function getCheckVisibility(
  session: { fuelSystem?: Session['fuelSystem'] } | null | undefined,
): CheckVisibility {
  const checklist = session?.fuelSystem?.checklist;
  return {
    valve: checklist?.autoChangeover === false,
    heater: checklist?.autoTempControl !== true,
  };
}

/** 按设备配置筛选本船需要填写的检查项。 */
export function getSessionCheckItems(
  session: { fuelSystem?: Session['fuelSystem'] } | null | undefined,
): EquipmentCheckItem[] {
  const visibility = getCheckVisibility(session);
  return EQUIPMENT_CHECK_ITEMS.filter((item) => {
    if (item.key === 'a20' || item.key === 'a21') return visibility.valve;
    if (item.key === 'a12' || item.key === 'a22') return visibility.heater;
    return true;
  });
}

/**
 * 需要与「正常值」比较才能判定的项。
 *
 * 正常值不在这里写死：文档要求不要在表中自行设定通用阈值，
 * 参考值取设备配置里的设定值（FOTK_T、SW_T1 等）或由船员填写。
 */
export interface DeviationSpec {
  /** 容许偏差（%），超出即判为偏离 */
  tolerancePercent: number;
  /** 正常值取自设备配置的设备 id */
  referenceFrom?: string;
  unit: string;
  /** 实测值名目 */
  measuredLabel: string;
  /** 正常值名目 */
  referenceLabel: string;
}

export const DEVIATION_SPECS: Record<string, DeviationSpec> = {
  a3: {
    tolerancePercent: 10,
    referenceFrom: 'service-tank',
    unit: '℃',
    measuredLabel: '出口温度',
    referenceLabel: '正常出口温度 FOTK_T',
  },
  a20: {
    tolerancePercent: 10,
    referenceFrom: 'valve',
    unit: '℃',
    measuredLabel: '操作温度',
    referenceLabel: '合适操作温度 SW_T1',
  },
  // 供应泵、循环泵、加热器：文档只写「偏离正常值 a15/a16/a18=-0.1」，
  // 未给出具体百分比。这里沿用文档对温度和压力类项通用的 ±10%，
  // 正常值取设备配置里的设定值，缺配置时不判定。
  a10: {
    tolerancePercent: 10,
    referenceFrom: 'supply-pump',
    unit: 'MPa',
    measuredLabel: '实际出口压力',
    referenceLabel: '正常出口压力 SP1/SP2',
  },
  a11: {
    tolerancePercent: 10,
    referenceFrom: 'circ-pump',
    unit: 'MPa',
    measuredLabel: '实际出口压力',
    referenceLabel: '正常出口压力 CP1/CP2',
  },
  a12: {
    tolerancePercent: 10,
    referenceFrom: 'heater',
    unit: '℃',
    measuredLabel: '实际温度或黏度',
    referenceLabel: '正常出口温度 Ht1',
  },
};

export interface DeviationResult {
  measured: number;
  reference: number;
  /** (实测 − 正常) / 正常，正数表示偏高 */
  ratio: number;
  /** 偏差百分比 */
  percent: number;
  tolerancePercent: number;
  deviated: boolean;
}

/** 读一个数值录入。空、非数、负值一律视为没填。 */
export function parseNumericInput(text: string | undefined): number | null {
  const raw = (text ?? '').trim().replace(/[,，]/g, '');
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * 按文档公式算偏差：|(实测 − 正常) / 正常| 超过容许值即为偏离。
 * 任何一个值缺失都返回 null，避免把没填当成正常。
 */
export function computeDeviation(
  key: string,
  measuredText: string | undefined,
  referenceText: string | undefined,
): DeviationResult | null {
  const spec = DEVIATION_SPECS[key];
  if (!spec) return null;
  const measured = parseNumericInput(measuredText);
  const reference = parseNumericInput(referenceText);
  if (measured === null || reference === null || reference <= 0) return null;
  const ratio = (measured - reference) / reference;
  const percent = ratio * 100;
  // 偏差比较要留一点浮点余量：81.9/78 精确等于 +5%，但浮点算出 5.000000000000007，
  // 直接与容差比较会把「刚好在限内」误判成偏离。
  const DEVIATION_EPSILON = 1e-9;
  return {
    measured,
    reference,
    ratio,
    percent,
    tolerancePercent: spec.tolerancePercent,
    deviated: Math.abs(percent) - spec.tolerancePercent > DEVIATION_EPSILON,
  };
}

/** 偏差的一句话说明，用于界面和记录表。 */
export function describeDeviation(key: string, result: DeviationResult): string {
  const spec = DEVIATION_SPECS[key];
  const unit = spec?.unit ?? '';
  const tolerance = result.tolerancePercent;
  const direction = result.percent > 0 ? '偏高' : result.percent < 0 ? '偏低' : '无偏差';
  const within = result.deviated ? `超出 ±${tolerance}%` : `在 ±${tolerance}% 内`;
  return `记录 ${result.measured}${unit} / 正常 ${result.reference}${unit}，${direction} ${Math.abs(result.percent).toFixed(1)}%（${within}）`;
}

/** 偏差项对应的布尔标志语义：a3 等表示“偏离”，a20 表示“温度合适”。 */
const DEVIATION_FLAG_SEMANTICS: Record<string, 'deviated' | 'acceptable'> = {
  a3: 'deviated',
  a20: 'acceptable',
  // 供应泵 / 循环泵 / 加热器：true 表示偏离
  a10: 'deviated',
  a11: 'deviated',
  a12: 'deviated',
};

/**
 * 用公式结果覆盖偏差项的布尔值。
 * 只有参考值和实测值都填了才覆盖；缺一项就保留原值，避免把没填当成正常。
 */
export function applyDerivedFlags(inspection: EquipmentInspection): EquipmentInspection {
  const next: EquipmentInspection = {
    ...inspection,
    choiceValues: { ...inspection.choiceValues },
    numericValues: { ...inspection.numericValues },
  };
  for (const [key, semantics] of Object.entries(DEVIATION_FLAG_SEMANTICS)) {
    const result = computeDeviation(
      key,
      inspection.numericValues?.[key],
      inspection.referenceValues?.[key],
    );
    if (!result) continue;
    // a3 等的 true 表示「偏离」；a20 的 true 表示「温度合适」。
    const flag = semantics === 'deviated' ? result.deviated : !result.deviated;
    (next as unknown as Record<string, boolean>)[key] = flag;
    // 人工选项的文字同步成公式结论，记录表里不会出现自相矛盾的写法。
    next.choiceValues[key] = result.deviated
      ? `偏离（${result.percent.toFixed(1)}%）`
      : '正常';
  }
  return next;
}

/** 单个偏差项的结论，供界面展示。 */
export function deviationFor(
  inspection: EquipmentInspection | undefined,
  key: string,
): DeviationResult | null {
  if (!inspection) return null;
  return computeDeviation(
    key,
    inspection.numericValues?.[key],
    inspection.referenceValues?.[key],
  );
}

/** 风险等级 */
export type RiskRank = 'low' | 'medium' | 'high';

export interface CurrentRiskFactor {
  key: keyof EquipmentInspection;
  equipment: string;
  title: string;
  detail: string;
  advice: string;
}

const RISK_FACTOR_META: Record<
  string,
  Omit<CurrentRiskFactor, 'key' | 'detail' | 'advice'>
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
  a9: { equipment: '主机', title: '负荷异常' },
  a10: { equipment: '供应泵', title: '压力偏离正常值' },
  a11: { equipment: '循环泵', title: '压力偏离正常值' },
  a12: { equipment: '加热器', title: '温度或黏度偏离正常值' },
  a20: { equipment: '三通阀', title: '未在合适温度下操作' },
  a21: { equipment: '三通阀', title: '转换速度较快' },
  a22: { equipment: '加热器', title: '换油时未停止加热' },
  a19: { equipment: '传感器', title: '传感器报警' },
};

/** 异常项的处置提示。阈值仍由船员按说明书判断，这里只给处置方向。 */
export const HANDLING_ADVICE: Record<string, string> = {
  b1: '立即上报船长，停止换油操作。',
  b2: '确认沉淀来源，暂停向日用柜驳油，并安排清理。',
  a2: '停止分油，判断燃油是否不兼容，并清洗分油机。',
  a3: '调节加热器，使日用柜出口温度回到本船正常范围。',
  a4: '切换备用滤器，清洗脏堵滤器，并初步判断原因。',
  a5: '切换备用精滤器，清洗脏堵滤器，并初步判断原因。',
  a6: '核实主机入口温度和黏度，按主机厂规定调整；无法恢复时降负荷或按说明书处理。',
  a7: '比较各缸排气温度，检查燃油温度、黏度、压力和滤器压差，必要时降负荷。',
  a8: '暂停继续转换燃油，检查液位、泵、压力和阀门，并与驾驶台协调降负荷。',
  a9: '核实主机负荷是否异常波动，检查供油、滤器和高压油泵；持续异常时报告船长。',
  a10: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。',
  a11: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。',
  a12: '按偏离的是温度还是黏度，调整加热或温控；自动失灵时改为手动。',
  a20: '调节加热，使操作温度落在合适区间。自动调节异常时改为手动。',
  a21: '放慢转换，使温度变化不超过每分钟 2℃。',
  a22: '换油时停止加热。',
  a19: '先确认是不是误报警。报警属实则尽快查明原因，必要时停止加热。',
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

/**
 * b1 的判定依据：BDN 上识别出的硫含量是否满足要求。
 *
 * BDN 全程只有一张，所以这个结论属于会话而不是某个节点。
 * 返回 undefined 表示还没有可用结论（没拍照或没读到硫含量），
 * 此时不当作满足，也不当作不满足，保持原来的「未判定」状态。
 */
export function sessionBdnSatisfied(session: {
  bdnExtracted?: { name: string; value: string }[];
}): boolean | undefined {
  const fields = session.bdnExtracted ?? [];
  if (fields.length === 0) return undefined;
  const check = judgeSulfur(fields);
  if (check.verdict === '合格') return true;
  if (check.verdict === '不合格') return false;
  return undefined;
}

/** 从检查记录中提取本节点计入风险的异常项。 */
export function getCurrentRiskFactors(
  inspection: EquipmentInspection,
  b1Satisfied?: boolean,
  visibility: CheckVisibility = { valve: true, heater: true },
): CurrentRiskFactor[] {
  const triggered: string[] = [];
  // b1 由会话层（BDN 识别结果）决定，没有结论时退回节点上存的值。
  const b1Ok = b1Satisfied ?? inspection.b1;
  if (!b1Ok) triggered.push('b1');
  for (const key of ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12', 'a19'] as const) {
    if (key === 'a12' && !visibility.heater) continue;
    if (inspection[key]) triggered.push(key);
  }
  if (visibility.valve && !inspection.a20) triggered.push('a20');
  if (visibility.valve && inspection.a21) triggered.push('a21');
  if (visibility.heater && !inspection.a22) triggered.push('a22');

  return triggered.map((key) => {
    const meta = RISK_FACTOR_META[key];
    const recorded = inspection.numericValues?.[key] ?? inspection.choiceValues?.[key];
    const unit = EQUIPMENT_CHECK_ITEMS.find((item) => item.key === key)?.unit;
    // 偏差项优先给出公式结论，比单纯写记录值更能说明问题。
    const deviation = deviationFor(inspection, key);
    const detail = deviation
      ? describeDeviation(key, deviation)
      : recorded ? `记录值：${recorded}${unit ?? ''}` : '检查结果触发风险条件';
    return {
      key: key as keyof EquipmentInspection,
      ...meta,
      detail,
      advice: (HANDLING_ADVICE[key] ?? '').replace(/[；;]/g, '\n'),
    };
  });
}

/**
 * 文档的等级线：R≥1.0 低风险，R≤0.5 高风险。
 * 0.5 到 0.8 之间文档没有单独命名，精滤器扣 0.3 会落在这里，按中风险。
 */
export function rankFromR(r: number): RiskRank {
  if (r >= 1) return 'low';
  if (r <= 0.5) return 'high';
  return 'medium';
}

export const RISK_RANK_LABEL: Record<RiskRank, string> = {
  low: '低风险',
  medium: '中风险',
  high: '高风险',
};

const SAFETY_BY_RANK: Record<RiskRank, SafetyLevel> = {
  low: '正常',
  medium: '一般',
  high: '严重',
};

export interface NodeRiskAssessment {
  score: number;
  rank: RiskRank;
  safetyLevel: SafetyLevel;
  factors: CurrentRiskFactor[];
  hazard: string;
  measure: string;
  closed: ClosureState;
  previousFault: FaultFollowup;
  /** 应用内展示：该节点风险已被下一节点确认解除 */
  resolved?: boolean;
  /** 解除该风险的下一节点名称 */
  resolvedBy?: string;
}

/**
 * 计算单节点的风险系数。
 * R = (1 + 各项扣分) × b1 × b2。b2 取上一节点故障，不取沉淀柜勾选。
 */
export function evaluateInspection(
  inspection: EquipmentInspection,
  previousFault?: FaultFollowup,
  b1Satisfied?: boolean,
  visibility: CheckVisibility = { valve: true, heater: true },
): { coefficients: Record<string, number>; score: number } {
  const a1 = 1.0;
  const coefficients: Record<string, number> = {
    a1,
    b1: 1,
    b2: previousFault === '未解决' ? 0 : 1,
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
    a19: 0,
  };

  // b1 优先用会话层的 BDN 硫含量判定；没有结论时才退回节点上存的值。
  const b1Ok = b1Satisfied ?? inspection.b1;
  if (b1Ok === false) coefficients.b1 = 0;

  if (inspection.a2 === true) coefficients.a2 = -0.1;
  if (inspection.a3 === true) coefficients.a3 = -0.1;
  if (inspection.a4 === true) coefficients.a4 = -0.1;
  if (inspection.a5 === true) coefficients.a5 = -0.3;
  if (inspection.a6 === true) coefficients.a6 = -0.5;
  if (inspection.a7 === true) coefficients.a7 = -0.5;
  if (inspection.a8 === true) coefficients.a8 = -0.5;
  if (inspection.a9 === true) coefficients.a9 = -0.5;
  if (inspection.a10 === true) coefficients.a10 = -0.1;
  if (inspection.a11 === true) coefficients.a11 = -0.1;
  if (visibility.heater && inspection.a12 === true) coefficients.a12 = -0.1;
  if (visibility.valve && inspection.a20 === false) coefficients.a20 = -0.1;
  if (visibility.valve && inspection.a21 === true) coefficients.a21 = -0.1;
  if (visibility.heater && inspection.a22 === false) coefficients.a22 = -0.1;
  if (inspection.a19 === true) coefficients.a19 = -0.1;

  // 扣分项都是 0.1 的整数倍，用「十分之一」为单位做整数累加。
  // 直接用小数相加会出现 0.1+0.3+0.1 = 0.5000000000000001 这类误差，
  // 让 R=0.5 被算成 0.5000000000000001，从而把高风险错判成中风险。
  const tenths =
    Math.round(a1 * 10) +
    Math.round(coefficients.a2 * 10) +
    Math.round(coefficients.a3 * 10) +
    Math.round(coefficients.a4 * 10) +
    Math.round(coefficients.a5 * 10) +
    Math.round(coefficients.a6 * 10) +
    Math.round(coefficients.a7 * 10) +
    Math.round(coefficients.a8 * 10) +
    Math.round(coefficients.a9 * 10) +
    Math.round(coefficients.a10 * 10) +
    Math.round(coefficients.a11 * 10) +
    Math.round(coefficients.a12 * 10) +
    Math.round(coefficients.a20 * 10) +
    Math.round(coefficients.a21 * 10) +
    Math.round(coefficients.a22 * 10) +
    Math.round(coefficients.a19 * 10);

  const score = (tenths / 10) * coefficients.b1 * coefficients.b2;
  return { coefficients, score };
}

/**
 * 判断单次节点检查是否已完整填写。
 * BDN 照片为全程一次项（bdnFilled 单独传入），其余需要显示的检查项需全部填写。
 * 三通阀、加热器项是否要求填写，由设备配置里的自动化能力决定。
 */
export function isInspectionComplete(
  inspection: EquipmentInspection | undefined,
  bdnFilled: boolean,
  session?: { fuelSystem?: Session['fuelSystem'] } | null,
): boolean {
  if (!inspection || !bdnFilled) return false;
  return getSessionCheckItems(session).every((item) => {
    // b1 的填写状态由 bdnFilled 单独保证。
    if (item.inputType === 'photo') return true;
    if (item.inputType === 'numeric') {
      return (inspection.numericValues?.[item.key] ?? '').trim() !== '';
    }
    // 单选项必须由用户显式作答，不能使用风险计算的布尔默认值代替。
    return (inspection.choiceValues?.[item.key] ?? '').trim() !== '';
  });
}

/**
 * 兼容旧版节点检查记录：旧版 a8 是实际转速数值（referenceValues.a8 是设定转速），
 * 现在改为“正常/异常”选项（浮动超过 5% 为异常），这里按旧数据推导一次。
 */
export function normalizeLegacyInspection(
  inspection: EquipmentInspection | undefined,
): EquipmentInspection | undefined {
  if (!inspection) return inspection;
  const choiceValues = { ...inspection.choiceValues };
  const choice = String(choiceValues.a8 ?? '').trim();
  if (choice === '正常' || choice === '异常') {
    const abnormal = choice === '异常';
    return inspection.a8 === abnormal ? inspection : { ...inspection, a8: abnormal };
  }
  const actual = parseNumericInput(inspection.numericValues?.a8);
  const reference = parseNumericInput(inspection.referenceValues?.a8);
  if (actual === null || reference === null || reference <= 0) return inspection;
  const abnormal = Math.abs(actual - reference) / reference * 100 - 5 > 1e-9;
  choiceValues.a8 = abnormal ? '异常' : '正常';
  return { ...inspection, a8: abnormal, choiceValues };
}

/** 多选数据来源中只要包含“缺失”，就仍按缺失数据处理。 */
export function hasMissingDataSource(value: DataSource | DataSource[] | undefined): boolean {
  return Array.isArray(value) ? value.includes('缺失') : value === '缺失';
}

/** 缺失数据不得按正常处理，低风险升为中风险。上一节点故障已由 b2 计入 R。 */
export function adjustRank(
  rank: RiskRank,
  input: { dataSource?: DataSource | DataSource[] } | undefined,
): RiskRank {
  if (hasMissingDataSource(input?.dataSource) && rank === 'low') return 'medium';
  return rank;
}

/**
 * 用前后两个节点的异常项判断上一节点故障有没有消除。
 * 新记录以当前节点最上方的明确选择为准；没有该字段的旧记录沿用原来的自动判断。
 */
export function derivePreviousFault(
  session: Session,
  nodeName: string,
): FaultFollowup {
  const names = session.keyNodes?.names ?? [];
  const index = names.indexOf(nodeName);
  if (index <= 0) return '无';
  const previousRisk = getPreviousNodeRisk(session, nodeName);
  if (!previousRisk) return '无';
  const answer = getPreviousRiskAnswer(session, nodeName);
  if (answer !== undefined) return answer ? '已解决' : '未解决';
  const previous = session.inspections?.[previousRisk.nodeName];
  if (!previous) return '无';
  const visibility = getCheckVisibility(session);
  const previousFactors = getCurrentRiskFactors(
    previous,
    undefined,
    visibility,
  );
  if (previousFactors.length === 0) return '无';
  const current = session.inspections?.[nodeName];
  if (!current) return '未解决';
  const currentKeys = new Set(
    getCurrentRiskFactors(current, undefined, visibility).map((factor) => factor.key),
  );
  return previousFactors.some((factor) => currentKeys.has(factor.key)) ? '未解决' : '已解决';
}

/** 当前节点对上一节点风险的处理选择；undefined 表示还没确认。 */
export function getPreviousRiskAnswer(
  session: Pick<Session, 'stageRecords'>,
  nodeName: string,
): boolean | undefined {
  const answer = session.stageRecords?.[nodeName]?.prevRiskResolved;
  return typeof answer === 'boolean' ? answer : undefined;
}

/** 上一节点存在需要处理的原始风险时返回其原始评估。 */
export function getPreviousNodeRisk(
  session: Session,
  nodeName: string,
): { nodeName: string; assessment: NodeRiskAssessment } | null {
  const names = session.keyNodes?.names ?? [];
  const index = names.indexOf(nodeName);
  if (index <= 0) return null;
  const previousName = names[index - 1];
  if (!session.inspections?.[previousName]) return null;
  const assessment = assessNodeRisk(session, previousName);
  if (!assessment || assessment.rank === 'low') return null;
  return { nodeName: previousName, assessment };
}

/** 有上一节点风险时，必须明确选择是否已解除/处理。 */
export function isPreviousRiskAnswerMissing(session: Session, nodeName: string): boolean {
  if (!getPreviousNodeRisk(session, nodeName)) return false;
  return getPreviousRiskAnswer(session, nodeName) === undefined;
}

/** 该节点的风险是否已被下一节点确认解除（下一节点提交后才生效）。 */
export function isNodeRiskResolvedByNext(session: Session, nodeName: string): boolean {
  const names = session.keyNodes?.names ?? [];
  const index = names.indexOf(nodeName);
  if (index < 0) return false;
  const nextName = names[index + 1];
  if (!nextName || !session.inspectionCompletedAt?.[nextName]) return false;
  return session.stageRecords?.[nextName]?.prevRiskResolved === true;
}

/**
 * 应用内展示用：被下一节点确认解除的风险显示为正常/已解除。
 * 原始风险仍由 assessNodeRisk 保留，导出记录使用原始结果，不靠这里改写历史。
 */
export function assessNodeRiskDisplay(
  session: Session,
  nodeName: string,
): NodeRiskAssessment | null {
  const assessment = assessNodeRisk(session, nodeName);
  if (!assessment) return null;
  const names = session.keyNodes?.names ?? [];
  const index = names.indexOf(nodeName);
  if (
    assessment.rank !== 'low'
    && index >= 0
    && isNodeRiskResolvedByNext(session, nodeName)
  ) {
    return {
      ...assessment,
      resolved: true,
      resolvedBy: names[index + 1],
      rank: 'low',
      safetyLevel: '正常',
      score: 1,
      factors: [],
      hazard: '该节点原风险已由后续节点确认解除。',
      measure: '继续按计划监视。',
      closed: '已闭环',
    };
  }
  return assessment;
}

/** 导出时每个阶段最后显示“本阶段风险是否已解决”。 */
export function getNodeRiskResolution(
  session: Session,
  nodeName: string,
  assessment: NodeRiskAssessment | null = assessNodeRisk(session, nodeName),
): '已解决' | '未解决' | '无风险' | '未判定' {
  if (!assessment) return '未判定';
  if (assessment.rank === 'low') return '无风险';
  const names = session.keyNodes?.names ?? [];
  const index = names.indexOf(nodeName);
  const nextName = index >= 0 ? names[index + 1] : undefined;
  if (!nextName) return '未解决';
  const nextSubmitted = !!session.inspectionCompletedAt?.[nextName];
  const answer = session.stageRecords?.[nextName]?.prevRiskResolved;
  if (typeof answer === 'boolean') {
    if (!nextSubmitted) return '未解决';
    return answer ? '已解决' : '未解决';
  }
  if (!nextSubmitted) return '未解决';
  return derivePreviousFault(session, nextName) === '已解决' ? '已解决' : '未解决';
}

/**
 * 由本节点检查、上一节点遗留异常和数据来源给出风险等级。
 * 危险、处置和闭环都从该结果生成，不由船员填写。
 *
 * b1（BDN 是否满足要求）全程只有一张照片，所以不能按节点各存一份，
 * 这里统一用会话层的识别结果推导，避免第二个节点起 b1 悄悄变回默认的「满足」。
 */
export function assessNodeRisk(
  session: Session,
  nodeName: string,
): NodeRiskAssessment | null {
  const inspection = session.inspections?.[nodeName];
  if (!inspection) return null;
  const previousFault = derivePreviousFault(session, nodeName);
  const b1Satisfied = sessionBdnSatisfied(session);
  const visibility = getCheckVisibility(session);
  const { score } = evaluateInspection(inspection, previousFault, b1Satisfied, visibility);
  const factors = getCurrentRiskFactors(inspection, b1Satisfied, visibility);
  const dataSource = session.stageRecords?.[nodeName]?.dataSource;
  const missingData = hasMissingDataSource(dataSource);
  const rank = adjustRank(rankFromR(score), { dataSource });
  const hazardParts: string[] = [];
  if (missingData) hazardParts.push('本阶段数据缺失，不能按正常处理');
  if (previousFault === '未解决') hazardParts.push('上一节点的故障仍未消除');
  hazardParts.push(...factors.map((factor) => factor.title));
  const measures = [...new Set(
    factors
      .map((factor) => factor.advice)
      .filter(Boolean)
      .flatMap((advice) => advice.split(/[；;\n]/).map((line) => line.trim()).filter(Boolean)),
  )];
  let measure = '继续按计划监视。';
  if (measures.length > 0) measure = measures.join('\n');
  else if (missingData) measure = '补齐本阶段数据后重新评估。';
  return {
    score,
    rank,
    safetyLevel: SAFETY_BY_RANK[rank],
    factors,
    hazard: hazardParts.length > 0
      ? hazardParts.join('；')
      : '未发现可能影响燃油供给或主机运行的异常。',
    measure,
    closed: rank === 'low' ? '已闭环' : '未闭环',
    previousFault,
  };
}

/**
 * 当前风险取最近一个已完成检查的节点。
 * 检查还没填完时不给等级，避免把未作答的默认值当成正常。
 */
export function evaluateSessionRisk(session: Session): { r: number | null; rank: RiskRank | null } {
  const lastFilled = getLatestInspection(session);
  if (!lastFilled) return { r: null, rank: null };
  if (!isInspectionComplete(
    lastFilled.inspection,
    !!session.bdnPhotoUri,
    session,
  )) {
    return { r: null, rank: null };
  }
  const assessment = assessNodeRisk(session, lastFilled.nodeName);
  if (!assessment) return { r: null, rank: null };
  return { r: assessment.score, rank: assessment.rank };
}
