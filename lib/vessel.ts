import AsyncStorage from '@react-native-async-storage/async-storage';

const VESSEL_KEY = '@fuel_changeover_vessel_info';

/** 船舶基础信息。 */
export interface VesselInfo {
  /** 船名 */
  shipName: string;
  /** IMO 号 */
  imoNumber: string;
  /** 船型 */
  shipType: string;
  /** 吃水（m） */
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
}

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
    return raw ? (JSON.parse(raw) as VesselInfo) : null;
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
