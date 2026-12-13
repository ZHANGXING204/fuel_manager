import AsyncStorage from '@react-native-async-storage/async-storage';

const VESSEL_KEY = '@fuel_changeover_vessel_info';

/** 船舶基础信息。航次和船舶静态资料可留到下一航次再改。 */
export interface VesselInfo {
  /** 船名 */
  shipName: string;
  /** IMO 号 */
  imoNumber: string;
  /** 船型 */
  shipType: string;
  /** 平均吃水（m） */
  draft: string;
  /** 载重吨（t） */
  deadweight: string;
  /** 主机型号 */
  engineModel: string;
  /** 名义功率（kW） */
  nominalPower: string;
  /** 当前主机最低稳定转速（r/min） */
  minStableRpm: string;
  /** 当前主机最大持续功率（kW） */
  maxContinuousPower: string;
  /** 当前正常倒车响应时间（s） */
  asternResponseTime: string;
  /** 记录编号 */
  recordNo: string;
  /** 航次起点—终点 */
  voyageRoute: string;
  /** 计划进入 ECA 或法规控制区的时间 */
  ecaEntryPlan: string;
  /** 计划换油开始/完成时间 */
  plannedChangeover: string;
  /** 换油地点或水域 */
  changeoverLocation: string;
  /** 记录责任人 */
  recorder: string;
  /** 建造年份 */
  buildYear: string;
  /** 总吨 */
  grossTonnage: string;
  /** 船长 / 船宽 / 型深 */
  dimensions: string;
  /** 艏吃水（m） */
  draftBow: string;
  /** 艉吃水（m） */
  draftStern: string;
  /** 主机形式 */
  engineForm: string;
  /** 燃油系统结构 */
  fuelSystemStructure: string;
  /** 转换控制方式 */
  changeoverControl: string;
  /** 船时相对手机时间的小时差，可正可负 */
  shipTimeOffsetHours: string;
  /** 与本次换油相关的缺陷、维修或限制 */
  remarks: string;
}

export const EMPTY_VESSEL: VesselInfo = {
  shipName: '',
  imoNumber: '',
  shipType: '',
  draft: '',
  deadweight: '',
  engineModel: '',
  nominalPower: '',
  minStableRpm: '',
  maxContinuousPower: '',
  asternResponseTime: '',
  recordNo: '',
  voyageRoute: '',
  ecaEntryPlan: '',
  plannedChangeover: '',
  changeoverLocation: '',
  recorder: '',
  buildYear: '',
  grossTonnage: '',
  dimensions: '',
  draftBow: '',
  draftStern: '',
  engineForm: '',
  fuelSystemStructure: '',
  changeoverControl: '',
  shipTimeOffsetHours: '',
  remarks: '',
};

/** 可编辑字段的键集合 */
export const EDITABLE_VESSEL_FIELDS = [
  'shipName',
  'imoNumber',
  'shipType',
  'draft',
  'deadweight',
  'engineModel',
  'nominalPower',
  'minStableRpm',
  'maxContinuousPower',
  'asternResponseTime',
] as const;

export type EditableVesselField = (typeof EDITABLE_VESSEL_FIELDS)[number];

/**
 * 读取船舶基础信息；未保存过时返回 null。
 */
export async function loadVesselInfo(): Promise<VesselInfo | null> {
  try {
    const raw = await AsyncStorage.getItem(VESSEL_KEY);
    if (!raw) return null;
    return { ...EMPTY_VESSEL, ...(JSON.parse(raw) as Partial<VesselInfo>) };
  } catch {
    return null;
  }
}

/**
 * 覆盖保存船舶基础信息。
 */
export async function saveVesselInfo(info: VesselInfo): Promise<void> {
  await AsyncStorage.setItem(VESSEL_KEY, JSON.stringify(info));
}

/** 清除已保存的船舶基础信息。 */
export async function clearVesselInfo(): Promise<void> {
  await AsyncStorage.removeItem(VESSEL_KEY);
}

/**
 * 判断是否已保存过船舶基础信息。
 */
export async function hasVesselInfo(): Promise<boolean> {
  const info = await loadVesselInfo();
  return isVesselInfoComplete(info);
}

/** 判断船舶信息是否已完整填写。 */
export function isVesselInfoComplete(info: VesselInfo | null): info is VesselInfo {
  return !!info && EDITABLE_VESSEL_FIELDS.every((key) => info[key].trim() !== '');
}
