/**
 * 公式参数
 */
export interface FormulaParams {
  /**
   * 系统内高硫油总量（管路容积 + 日用舱余量）
   */
  V: number;
  /**
   * 主机/发电机燃油消耗率
   */
  C: number;
  /**
   * 原高硫油的硫含量
   */
  S_hs: number;
  /**
   * 新低硫油的硫含量
   */
  S_ls: number;
  /**
   * 计算出的理论换油时间
   */
  T: number;
}

/**
 * 关键时间节点设置
 * 前 3 个节点固定命名为换油前 / 换油中 / 换油后，
 * 后续节点命名为进江安全节点 1、2、……
 * 节点数量最低为 6，各节点时间需保持单调不减。
 */
export interface KeyNodeConfig {
  /** 节点数量（>= 6） */
  count: number;
  /** 各节点名称，长度与 count 一致 */
  names: string[];
  /** 各节点发生时间（小时），单调不减，长度与 count 一致 */
  times: number[];
}

/**
 * 燃油系统类别选择
 * 通过 6 项自动化能力清单（是/否）评估，每项"是"加 0.05，全"否"为 1.0。
 */
export interface FuelSystemSelection {
  /**
   * 各问题的回答（true = 是）
   */
  checklist: Record<string, boolean>;
  /**
   * 后台评估系数 d1（最低 1.0）
   */
  d1: number;
}

/**
 * 单次节点检查记录。
 * 每项语义：true 表示该项"异常/触发扣分"（b1/b2 为 false 表示否决项不满足）。
 */
export interface EquipmentInspection {
  /** BDN 是否满足要求（false = 不满足 → b1=0） */
  b1: boolean;
  /** 沉淀柜是否无大量沉淀（false = 有大量沉淀 → b2=0） */
  b2: boolean;
  /** 分油机是否故障（true = 故障 → a2=-0.1） */
  a2: boolean;
  /** 日用柜出口温度是否偏离正常值（true → a3=-0.1） */
  a3: boolean;
  /** 滤器是否堵塞（true → a4=-0.1） */
  a4: boolean;
  /** 精滤器是否堵塞（true → a5=-0.1） */
  a5: boolean;
  /** 高压泵是否故障（true → a6=-0.5） */
  a6: boolean;
  /** 主机排气温度是否不正常（true → a7=-0.3） */
  a7: boolean;
  /** 主机转速是否偏离 ±5%（true → a8=-0.3） */
  a8: boolean;
  /** 主机负荷是否下降 10%（true → a9=-0.3） */
  a9: boolean;
  /** 供应泵压力是否偏离正常值（true → a10=-0.1） */
  a10: boolean;
  /** 循环泵压力是否偏离正常值（true → a11=-0.1） */
  a11: boolean;
  /** 加热器温度是否偏离正常值（true → a12=-0.1） */
  a12: boolean;
  /** 三通阀温度是否在合适范围（false = 否 → a20=-0.1） */
  a20: boolean;
  /** 三通阀转换是否较快（true → a21=-0.1） */
  a21: boolean;
  /** 加热器是否未停止加热（false = 否 → a22=-0.1） */
  a22: boolean;
  /**
   * 数值项原始录入（日用柜温度 / 供应泵压力 / 循环泵压力 / 加热器温度）
   * key 为检查项 key，value 为录入的数值字符串
   */
  numericValues: Record<string, string>;
  /**
   * 各 choice 项勾选的选项原文（key 为检查项 key）
   */
  choiceValues: Record<string, string>;
}

/**
 * 换油操作会话
 */
export interface Session {
  /**
   * 公式参数
   */
  formulaParams: FormulaParams;
  /**
   * 燃油系统类别评估结果（后台风控因子，不对用户展示数值）
   */
  fuelSystem?: FuelSystemSelection;
  /**
   * 关键时间节点设置
   */
  keyNodes?: KeyNodeConfig;
  /**
   * BDN 燃油信息照片（全程录入一次，URI）
   */
  bdnPhotoUri?: string;
  /**
   * 各关键时间节点的检查记录，key 为节点名（与 keyNodes.names 对应）
   */
  inspections?: Record<string, EquipmentInspection>;
  /**
   * 各关键时间节点完成填写的时间，key 为节点名。
   */
  inspectionCompletedAt?: Record<string, string>;
  /**
   * 创建时间
   */
  createdAt: string;
  /**
   * 最后修改时间
   */
  updatedAt: string;
  /**
   * 是否完成
   */
  completed: boolean;
}
