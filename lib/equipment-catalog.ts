import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FuelSystemSelection } from './types';

const CATALOG_KEY = '@fuel_changeover_equipment_catalog';
const EXTRA_FUEL_KEY = '@fuel_changeover_fuel_system_extra';

export interface EquipmentRecord {
  id: string;
  name: string;
  /** 制造商、型号或规格 */
  spec: string;
  /** 关键参数设定值 */
  setpoint: string;
  /** 温度/压力/黏度传感器：三个设定值 */
  temperatureSetpoint?: string;
  pressureSetpoint?: string;
  viscositySetpoint?: string;
  unit: string;
  /** 设定值字段名称，例如「出口温度」「压差」 */
  setpointLabel: string;
  /** 是否按必填项显示星号 */
  setpointRequired: boolean;
  /** 本船是否有该设备。没有的设备不展开填写，也不参与评估。 */
  installed: boolean;
  /** 与该设备关联的自动化能力问题；没有则为空 */
  question: string;
  /** 自动化能力清单键；没有则为空 */
  checklistKey: string;
  /** 空字符串表示本船未填 */
  status: '' | '正常' | '异常';
  lastService: string;
  remark: string;
}

export const EQUIPMENT_TEMPLATE: EquipmentRecord[] = [
  { id: 'settling', name: 'FO沉淀柜', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'purifier', name: 'FO分油机', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'service-tank', name: 'FO日用柜', spec: '', setpoint: '', unit: '℃', setpointLabel: '出口温度', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'strainer', name: '粗滤器', spec: '', setpoint: '', unit: 'MPa', setpointLabel: '压差', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'supply-pump', name: '燃油供给泵', spec: '', setpoint: '', unit: 'MPa', setpointLabel: '出口压力', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'circ-pump', name: '燃油循环泵', spec: '', setpoint: '', unit: 'MPa', setpointLabel: '出口压力', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'heater', name: '燃油加热器', spec: '', setpoint: '', unit: '℃', setpointLabel: '出口温度', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'cooler', name: '燃油冷却器', spec: '', setpoint: '', unit: '℃', setpointLabel: '出口温度', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'fine-filter', name: '细滤器', spec: '', setpoint: '', unit: 'MPa', setpointLabel: '压差', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'viscosity', name: '黏度控制器', spec: '', setpoint: '', unit: 'cSt', setpointLabel: '黏度', setpointRequired: false, installed: true, question: '是否有燃油黏度控制', checklistKey: 'viscosityControl', status: '', lastService: '', remark: '' },
  { id: 'piping', name: '供回油管路', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'valve', name: '三通阀', spec: '', setpoint: '', unit: '℃', setpointLabel: '切换温度', setpointRequired: true, installed: true, question: '是否有自动燃油转换控制系统', checklistKey: 'autoChangeover', status: '', lastService: '', remark: '' },
  { id: 'sensor', name: '温度/压力/黏度传感器', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '是否有燃油压力监测', checklistKey: 'pressureMonitor', status: '', lastService: '', remark: '' },
  { id: 'engine-speed', name: '主机转速参考', spec: '', setpoint: '', unit: 'rpm', setpointLabel: '额定转速', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'engine-pump', name: '主机高压油泵', spec: '', setpoint: '', unit: 'MPa', setpointLabel: '出口压力', setpointRequired: true, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'injector', name: '喷油器', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'hp-pipe', name: '主机功率', spec: '', setpoint: '', unit: 'kW', setpointLabel: '额定功率', setpointRequired: false, installed: true, question: '', checklistKey: '', status: '', lastService: '', remark: '' },
  { id: 'alarm', name: '主机报警与监控', spec: '', setpoint: '', unit: '', setpointLabel: '', setpointRequired: false, installed: true, question: '是否有远程报警', checklistKey: 'remoteAlarm', status: '', lastService: '', remark: '' },
];

/** 没有对应设备的自动化能力问题，统一显示在设备配置页末尾。 */
export const EXTRA_FUEL_QUESTIONS: { key: string; label: string }[] = [
  { key: 'autoTempControl', label: '是否有自动温控' },
];

/** 全部燃油系统自动化能力问题（顺序与 Web 端一致）。 */
export const FUEL_QUESTIONS: { key: string; label: string }[] = [
  ...EQUIPMENT_TEMPLATE
    .filter((item) => item.question && item.checklistKey)
    .map((item) => ({ key: item.checklistKey, label: item.question })),
  ...EXTRA_FUEL_QUESTIONS,
];

export type ExtraFuelAnswers = Record<string, boolean | undefined>;

/** 配置页三通阀：只有没有自动燃油转换控制系统（即有三通阀）时才填写。 */
export function isValveConfigVisible(row: EquipmentRecord | undefined): boolean {
  return !!row && row.installed === false;
}

/** 有自动温控时隐藏燃油加热器和冷却器的填写。 */
export function isTemperatureConfigVisible(extra: ExtraFuelAnswers): boolean {
  return extra.autoTempControl !== true;
}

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
    // 设备名称、单位、字段名由模板维护；旧存档只覆盖用户填写值。
    const catalog: EquipmentRecord[] = EQUIPMENT_TEMPLATE.map((item) => {
      const old = saved.get(item.id);
      if (!old) return { ...item };
      return {
        ...item,
        spec: typeof old.spec === 'string' ? old.spec : '',
        setpoint: typeof old.setpoint === 'string' ? old.setpoint : '',
        temperatureSetpoint: typeof old.temperatureSetpoint === 'string' ? old.temperatureSetpoint : '',
        pressureSetpoint: typeof old.pressureSetpoint === 'string' ? old.pressureSetpoint : '',
        viscositySetpoint: typeof old.viscositySetpoint === 'string' ? old.viscositySetpoint : '',
        installed: old.installed !== false,
        status: old.status === '正常' || old.status === '异常' ? old.status : '',
        lastService: typeof old.lastService === 'string' ? old.lastService : '',
        remark: typeof old.remark === 'string' ? old.remark : '',
      };
    });
    // 旧版本在末尾单独询问“是否有自动燃油转换控制系统”，更早的版本还问过
    // “是否可以自动切换回原燃油”。现在三通阀由“是否有自动燃油转换控制系统”
    // 控制，读取旧数据时一次性迁移到三通阀的 installed，并清掉旧答案。
    try {
      const rawExtra = await AsyncStorage.getItem(EXTRA_FUEL_KEY);
      const oldExtra = rawExtra ? JSON.parse(rawExtra) as Record<string, unknown> : null;
      if (oldExtra) {
        const valve = catalog.find((item) => item.id === 'valve');
        const hasChangeover = typeof oldExtra.autoChangeover === 'boolean';
        const hasSwitchBack = typeof oldExtra.autoSwitchBack === 'boolean';
        let migrated = false;
        if (hasChangeover) {
          if (valve) valve.installed = oldExtra.autoChangeover === true;
          migrated = true;
        } else if (hasSwitchBack) {
          if (valve) valve.installed = oldExtra.autoSwitchBack === true;
          migrated = true;
        }
        if (migrated) {
          delete oldExtra.autoChangeover;
          delete oldExtra.autoSwitchBack;
          await AsyncStorage.setItem(EXTRA_FUEL_KEY, JSON.stringify(oldExtra));
          await AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
        }
      }
    } catch {
      // 忽略旧额外问题读取失败，不影响设备配置。
    }
    return catalog;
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

export async function loadExtraFuelAnswers(): Promise<ExtraFuelAnswers> {
  try {
    const raw = await AsyncStorage.getItem(EXTRA_FUEL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: ExtraFuelAnswers = {};
    for (const question of EXTRA_FUEL_QUESTIONS) {
      const value = parsed[question.key];
      if (typeof value === 'boolean') result[question.key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

export async function saveExtraFuelAnswers(answers: ExtraFuelAnswers): Promise<void> {
  await AsyncStorage.setItem(EXTRA_FUEL_KEY, JSON.stringify(answers));
}

export async function clearExtraFuelAnswers(): Promise<void> {
  await AsyncStorage.removeItem(EXTRA_FUEL_KEY);
}

/** 由设备安装状态和末尾额外自动化问题推导 6 项燃油系统能力清单。 */
export function deriveFuelSystemSelection(
  list: EquipmentRecord[],
  extra: ExtraFuelAnswers,
): FuelSystemSelection {
  const checklist: Record<string, boolean> = {};
  for (const question of FUEL_QUESTIONS) {
    const device = list.find((item) => item.checklistKey === question.key);
    if (device) checklist[question.key] = device.installed !== false;
    else checklist[question.key] = extra[question.key] === true;
  }
  const yesCount = FUEL_QUESTIONS.filter((question) => checklist[question.key]).length;
  return { checklist, d1: 1 + yesCount * 0.05 };
}

/** 已填写的设备全部正常则为正常；出现异常则为高风险。没填的设备不参与。 */
export function preparationSafety(list: EquipmentRecord[]): '正常' | '高风险' | '未评估' {
  const filled = list.filter((item) => item.installed !== false && item.status !== '');
  if (filled.length === 0) return '未评估';
  return filled.every((item) => item.status === '正常') ? '正常' : '高风险';
}
