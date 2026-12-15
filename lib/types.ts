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
 * 节点数量最低为 6。前 3 项由持续时长换算为累计时间点保存，
 * 进江节点直接保存从换油开始起的节点时间点。
 */
export interface KeyNodeConfig {
  /** 节点数量（>= 6） */
  count: number;
  /** 各节点名称，长度与 count 一致 */
  names: string[];
  /** 各节点发生时间点（小时），长度与 count 一致 */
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
  /** 沉淀柜是否无大量沉淀。只作记录，不进入文档风险公式。 */
  b2: boolean;
  /** 分油机是否故障（true = 故障 → a2=-0.1） */
  a2: boolean;
  /** 日用柜出口温度是否偏离正常值（true → a3=-0.1） */
  a3: boolean;
  /** 滤器是否堵塞（true → a4=-0.1） */
  a4: boolean;
  /** 精滤器是否堵塞（true → -0.3） */
  a5: boolean;
  /** 高压泵是否故障（true → -0.5） */
  a6: boolean;
  /** 主机排气温度是否不正常（true → -0.5） */
  a7: boolean;
  /** 主机转速记录（仅记录，不再与设定转速自动比较） */
  a8: boolean;
  /** 主机负荷是否异常（true → -0.5） */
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
  /** 传感器是否报警（true → a19=-0.1） */
  a19: boolean;
  /**
   * 数值项原始录入（日用柜温度 / 供应泵压力 / 循环泵压力 / 加热器温度）
   * key 为检查项 key，value 为录入的数值字符串
   */
  numericValues: Record<string, string>;
  /**
   * 与正常值比较的项的参考值（a3 出口温度、a20 三通阀温度等）。
   * 参考值来自设备配置的设定值，可在此覆盖。
   */
  referenceValues?: Record<string, string>;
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
   * 从 BDN 照片抽出的燃油信息。只存储，界面暂不展示。
   */
  bdnExtracted?: BdnExtractedField[];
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
  /**
   * 各关键节点的阶段记录：数据来源和本阶段事件。
   * 风险等级由检查结果生成，不在这里由船员填写。
   */
  stageRecords?: Record<string, StageRecord>;
}

/** 从 BDN 照片抽出的一项燃油信息。 */
export interface BdnExtractedField {
  name: string;
  value: string;
}

export type DataSource = '自动采集' | '仪表实测' | '人工记录' | '估算' | '缺失';
export type FaultFollowup = '无' | '已解决' | '未解决';
export type SafetyLevel = '正常' | '一般' | '严重';
export type ClosureState = '已闭环' | '未闭环';

/** 一个关键节点上由船员记录的事实。风险等级不在这里填写。 */
export interface StageRecord {
  /** 数据来源可多选；旧记录仍是单个字符串。 */
  dataSource?: DataSource | DataSource[];
  /** 换油、阀门、滤器、报警、故障和处置 */
  events?: string;
  /**
   * 下一节点对上一节点风险的处理确认：
   * true = 已解除/已处理；false = 未解除/未处理；undefined = 未确认。
   */
  prevRiskResolved?: boolean;
}
