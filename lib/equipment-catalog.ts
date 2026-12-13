import AsyncStorage from '@react-native-async-storage/async-storage';

const CATALOG_KEY = '@fuel_changeover_equipment_catalog';

export interface EquipmentRecord {
  id: string;
  name: string;
  /** 制造商、型号或规格 */
  spec: string;
  /** 关键参数设定值 */
  setpoint: string;
  unit: string;
  /** 空字符串表示本船没有或未填 */
  status: '' | '正常' | '异常';
  lastService: string;
  remark: string;
}

export const EQUIPMENT_TEMPLATE: EquipmentRecord[] = [
  { id: 'settling', name: 'FO沉淀柜', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'purifier', name: 'FO分油机', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'service-tank', name: 'FO日用柜', spec: '', setpoint: '', unit: '℃', status: '', lastService: '', remark: '出口温度 FOTK_T' },
  { id: 'strainer', name: '粗滤器', spec: '', setpoint: '', unit: 'MPa', status: '', lastService: '', remark: '压差/出口压力' },
  { id: 'supply-pump', name: '燃油供给泵', spec: '', setpoint: '', unit: 'MPa', status: '', lastService: '', remark: '出口压力 SP1/SP2' },
  { id: 'circ-pump', name: '燃油循环泵', spec: '', setpoint: '', unit: 'MPa', status: '', lastService: '', remark: '出口压力 CP1/CP2' },
  { id: 'heater', name: '燃油加热器', spec: '', setpoint: '', unit: '℃', status: '', lastService: '', remark: '出口温度 Ht1' },
  { id: 'cooler', name: '燃油冷却器', spec: '', setpoint: '', unit: '℃', status: '', lastService: '', remark: '出口温度 Cl1' },
  { id: 'fine-filter', name: '细滤器', spec: '', setpoint: '', unit: 'MPa', status: '', lastService: '', remark: '压差/出口压力 Fil1/Fil2' },
  { id: 'viscosity', name: '黏度控制器', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'piping', name: '供回油管路', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'valve', name: '三通阀', spec: '', setpoint: '', unit: '℃', status: '', lastService: '', remark: '温度 SW_T1' },
  { id: 'sensor', name: '温度/压力/黏度传感器', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'engine-speed', name: '主机转速参考', spec: '', setpoint: '', unit: 'r/min', status: '', lastService: '', remark: '正常营运转速，用于判定转速偏离 ±5%' },
  { id: 'engine-pump', name: '主机燃油泵', spec: '', setpoint: '', unit: 'MPa', status: '', lastService: '', remark: '进口压力 ME_P / 进口温度 ME_T' },
  { id: 'injector', name: '喷油器', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'hp-pipe', name: '高压油管', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
  { id: 'alarm', name: '主机报警与监控', spec: '', setpoint: '', unit: '', status: '', lastService: '', remark: '状态' },
];

export function blankEquipmentCatalog(): EquipmentRecord[] {
  return EQUIPMENT_TEMPLATE.map((item) => ({ ...item }));
}

export async function loadEquipmentCatalog(): Promise<EquipmentRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(CATALOG_KEY);
    if (!raw) return blankEquipmentCatalog();
    const parsed = JSON.parse(raw) as EquipmentRecord[];
    if (!Array.isArray(parsed)) return blankEquipmentCatalog();
    const saved = new Map(parsed.map((item) => [item.id, item]));
    return EQUIPMENT_TEMPLATE.map((item) => ({ ...item, ...saved.get(item.id) }));
  } catch {
    return blankEquipmentCatalog();
  }
}

export async function saveEquipmentCatalog(list: EquipmentRecord[]): Promise<void> {
  await AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(list));
}

export async function clearEquipmentCatalog(): Promise<void> {
  await AsyncStorage.removeItem(CATALOG_KEY);
}

/** 已填写的设备全部正常则为正常；出现异常则为严重。没填的设备不参与。 */
export function preparationSafety(list: EquipmentRecord[]): '正常' | '严重' | '未评估' {
  const filled = list.filter((item) => item.status !== '');
  if (filled.length === 0) return '未评估';
  return filled.every((item) => item.status === '正常') ? '正常' : '严重';
}
