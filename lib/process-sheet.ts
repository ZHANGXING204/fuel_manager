import { dateAfterHours } from './changeover-progress';
import { formatDateTimeShort, formatTime } from './data';
import { EQUIPMENT_CHECK_ITEMS } from './equipment-check';
import type { EquipmentInspection, Session } from './types';
import type { VesselInfo } from './vessel';

const MISSING = '未记录';

const VESSEL_FIELDS: { key: keyof VesselInfo; label: string; unit?: string }[] = [
  { key: 'shipName', label: '船名' },
  { key: 'imoNumber', label: 'IMO号' },
  { key: 'shipType', label: '船型' },
  { key: 'draft', label: '吃水', unit: 'm' },
  { key: 'deadweight', label: '载重吨', unit: 't' },
  { key: 'engineModel', label: '主机型号' },
  { key: 'nominalPower', label: '名义功率', unit: 'kW' },
  { key: 'minStableRpm', label: '当前主机最低稳定转速', unit: 'r/min' },
  { key: 'maxContinuousPower', label: '当前主机最大持续功率', unit: 'kW' },
  { key: 'asternResponseTime', label: '当前正常倒车响应时间', unit: 's' },
];

/** 与燃油系统页的 6 项清单保持一致。 */
const FUEL_SYSTEM_ITEMS: { key: string; label: string }[] = [
  { key: 'autoChangeover', label: '是否有自动燃油转换控制系统' },
  { key: 'viscosityControl', label: '是否有燃油黏度控制' },
  { key: 'autoTempControl', label: '是否有自动温控' },
  { key: 'pressureMonitor', label: '是否有燃油压力监测' },
  { key: 'remoteAlarm', label: '是否有远程报警' },
  { key: 'autoSwitchBack', label: '是否可以自动切换回原燃油' },
];

export interface SheetField {
  label: string;
  value: string;
}

export interface SheetTable {
  columns: string[];
  rows: string[][];
}

export interface SheetBlock {
  title: string;
  fields?: SheetField[];
  table?: SheetTable;
  note?: string;
}

export interface ProcessSheetDocument {
  title: string;
  status: string;
  exportedAt: string;
  startedAt: string;
  blocks: SheetBlock[];
  /** 仅格式样例使用，正式导出不传。 */
  sampleNote?: string;
}

export interface BuildProcessSheetInput {
  session: Session;
  vessel: VesselInfo | null;
  /** 归档完成时间；进行中的流程不传。 */
  completedAt?: string;
  exportedAt?: string;
  sampleNote?: string;
}

function filled(value: string | undefined, unit?: string): string {
  const text = value?.trim() ?? '';
  if (!text) return MISSING;
  return unit ? `${text} ${unit}` : text;
}

function formatDecimal(value: number): string {
  if (!Number.isFinite(value)) return MISSING;
  return String(Math.round(value * 1000) / 1000);
}

/** BDN 燃油信息暂不进入记录表。 */
function isFuelInfoItem(key: string, item: string): boolean {
  return key === 'b1' || item.includes('燃油信息') || item.includes('BDN');
}

function inspectionValue(itemKey: string, inspection: EquipmentInspection | undefined, unit?: string): string {
  if (!inspection) return MISSING;
  const choice = inspection.choiceValues?.[itemKey]?.trim() ?? '';
  const numeric = inspection.numericValues?.[itemKey]?.trim() ?? '';
  if (numeric && choice) return `${numeric}${unit ? ` ${unit}` : ''}，${choice}`;
  if (numeric) return `${numeric}${unit ? ` ${unit}` : ''}`;
  if (choice) return choice;
  return MISSING;
}

export function buildProcessSheet(input: BuildProcessSheetInput): ProcessSheetDocument {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const { session, vessel } = input;
  const names = session.keyNodes?.names ?? [];
  const times = session.keyNodes?.times ?? [];
  const checkItems = EQUIPMENT_CHECK_ITEMS.filter(
    (item) => !isFuelInfoItem(item.key, item.item),
  );

  const planFields: SheetField[] = [
    { label: '高硫油总量', value: `${formatDecimal(session.formulaParams.V)} t` },
    { label: '燃油消耗率', value: `${formatDecimal(session.formulaParams.C)} t/h` },
    { label: '高硫油硫含量', value: `${formatDecimal(session.formulaParams.S_hs)} %` },
    { label: '低硫油硫含量', value: `${formatDecimal(session.formulaParams.S_ls)} %` },
    {
      label: '理论换油时间',
      value: Number.isFinite(session.formulaParams.T) ? formatTime(session.formulaParams.T) : MISSING,
    },
    { label: '换油开始时间', value: formatDateTimeShort(session.createdAt) },
    {
      label: input.completedAt ? '归档时间' : '导出时状态',
      value: input.completedAt ? formatDateTimeShort(input.completedAt) : '进行中',
    },
  ];

  const nodeRows = names.length
    ? names.map((name, index) => {
        const submittedAt = session.inspectionCompletedAt?.[name];
        const planned = dateAfterHours(session.createdAt, times[index] ?? 0);
        return [
          name,
          `${formatDateTimeShort(planned)}（+${formatTime(times[index] ?? 0)}）`,
          submittedAt ? formatDateTimeShort(submittedAt) : MISSING,
        ];
      })
    : [['未记录', MISSING, MISSING]];

  const fuelRows = FUEL_SYSTEM_ITEMS.map((item) => {
    const answer = session.fuelSystem?.checklist?.[item.key];
    return [item.label, answer === true ? '是' : answer === false ? '否' : MISSING];
  });

  const blocks: SheetBlock[] = [
    {
      title: '船舶资料',
      fields: VESSEL_FIELDS.map((field) => ({
        label: field.label,
        value: filled(vessel?.[field.key], field.unit),
      })),
    },
    {
      title: '换油计划',
      fields: planFields,
      table: {
        columns: ['节点', '计划时间', '提交时间'],
        rows: nodeRows,
      },
    },
    {
      title: '燃油系统',
      table: {
        columns: ['项目', '记录'],
        rows: fuelRows,
      },
    },
  ];

  if (names.length === 0) {
    blocks.push({
      title: '节点检查记录',
      note: '尚未设置关键节点。',
    });
  } else {
    names.forEach((name, index) => {
      const inspection = session.inspections?.[name];
      const submittedAt = session.inspectionCompletedAt?.[name];
      const planned = dateAfterHours(session.createdAt, times[index] ?? 0);
      blocks.push({
        title: name,
        note: `计划时间 ${formatDateTimeShort(planned)} · 提交时间 ${
          submittedAt ? formatDateTimeShort(submittedAt) : MISSING
        }`,
        table: {
          columns: ['设备', '检查项目', '记录'],
          rows: checkItems.map((item) => [
            item.equipment,
            item.item,
            inspectionValue(item.key, inspection, item.unit),
          ]),
        },
      });
    });
  }

  return {
    title: '船舶换油流程记录',
    status: input.completedAt ? '已归档' : '进行中',
    exportedAt: formatDateTimeShort(exportedAt),
    startedAt: formatDateTimeShort(session.createdAt),
    blocks,
    sampleNote: input.sampleNote,
  };
}

export function processSheetFileName(sheet: ProcessSheetDocument, shipName?: string): string {
  const ship = (shipName ?? '').trim().replace(/[\\/:*?"<>|]+/g, '') || '船舶';
  const stamp = sheet.exportedAt.replace(/[:\s]/g, '').replace(/-/g, '');
  return `换油记录-${ship}-${stamp}.pdf`;
}
