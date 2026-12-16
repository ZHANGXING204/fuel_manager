import { dateAfterHours } from './changeover-progress';
import { formatDateTimeShort, formatTime } from './data';
import { describeSulfur, judgeSulfur } from './fuel-compliance';
import { FUEL_QUESTIONS, preparationSafety, type EquipmentRecord } from './equipment-catalog';
import {
  assessNodeRisk,
  getSessionCheckItems,
  getNodeRiskResolution,
  isInspectionComplete,
  RISK_RANK_LABEL,
} from './equipment-check';
import type { EquipmentInspection, Session } from './types';
import type { VesselInfo } from './vessel';

const MISSING = '未记录';

const VESSEL_FIELDS: { key: keyof VesselInfo; label: string; unit?: string }[] = [
  { key: 'recordNo', label: '记录编号（船名+年月日）' },
  { key: 'voyageRoute', label: '航次终点' },
  { key: 'ecaEntryPlan', label: '计划进入控制区时间' },
  { key: 'plannedChangeover', label: '计划换油开始/完成时间' },
  { key: 'changeoverLocation', label: '换油地点/水域' },
  { key: 'recorder', label: '记录人职务' },
  { key: 'shipName', label: '船名' },
  { key: 'imoNumber', label: 'IMO 号' },
  { key: 'shipType', label: '船型' },
  { key: 'buildYear', label: '建造年份' },
  { key: 'grossTonnage', label: '总吨', unit: 'GT' },
  { key: 'deadweight', label: '载重吨', unit: 't' },
  { key: 'shipLength', label: '船长', unit: 'm' },
  { key: 'shipBreadth', label: '船宽', unit: 'm' },
  { key: 'shipDepth', label: '型深', unit: 'm' },
  { key: 'draftBow', label: '艏吃水', unit: 'm' },
  { key: 'draftStern', label: '艉吃水', unit: 'm' },
  { key: 'draft', label: '平均吃水', unit: 'm' },
  { key: 'engineModel', label: '主机型号' },
  { key: 'engineForm', label: '主机型式' },
  { key: 'nominalPower', label: '主机额定功率', unit: 'kW' },
  { key: 'minStableRpm', label: '当前主机最低稳定转速', unit: 'r/min' },
  { key: 'maxContinuousPower', label: '当前主机最大持续功率', unit: 'kW' },
  { key: 'fuelSystemStructure', label: '燃油系统结构' },
  { key: 'changeoverControl', label: '转换控制方式' },
  { key: 'remarks', label: '特殊说明/既往故障' },
];

export interface SheetField {
  label: string;
  value: string;
}

export interface SheetTable {
  /** 表格上方的小标题，一个区块里有多张表时用来区分 */
  title?: string;
  columns: string[];
  rows: string[][];
}

export interface SheetBlock {
  title: string;
  fields?: SheetField[];
  /** 按顺序渲染的多张表，例如阶段风险因素和阶段检查记录 */
  tables?: SheetTable[];
  /** 打印在区块最末尾的字段，例如本阶段风险是否已解决 */
  footer?: SheetField[];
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
  equipment?: EquipmentRecord[];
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

function equipmentSetpointText(item: EquipmentRecord): string {
  if (item.id === 'sensor') {
    return [
      item.temperatureSetpoint ? `温度 ${item.temperatureSetpoint} ℃` : '',
      item.pressureSetpoint ? `压力 ${item.pressureSetpoint} MPa` : '',
      item.viscositySetpoint ? `黏度 ${item.viscositySetpoint} cSt` : '',
    ].filter(Boolean).join('；');
  }
  return item.setpoint ? `${item.setpoint}${item.unit ? ` ${item.unit}` : ''}` : '';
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
  const stamp = (value: string) => formatDateTimeShort(value);
  const names = session.keyNodes?.names ?? [];
  const times = session.keyNodes?.times ?? [];
  const checkItems = getSessionCheckItems(session).filter(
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
    { label: '换油开始时间', value: stamp(session.createdAt) },
    {
      label: input.completedAt ? '归档时间' : '导出时状态',
      value: input.completedAt ? stamp(input.completedAt) : '进行中',
    },
  ];

  const nodeRows = names.length
    ? names.map((name, index) => {
        const submittedAt = session.inspectionCompletedAt?.[name];
        const planned = dateAfterHours(session.createdAt, times[index] ?? 0);
        return [
          name,
          `${stamp(planned.toISOString())}（+${formatTime(times[index] ?? 0)}）`,
          submittedAt ? stamp(submittedAt) : MISSING,
        ];
      })
    : [['未记录', MISSING, MISSING]];

  const equipment = input.equipment ?? [];
  const filledEquipment = equipment.filter((item) =>
    [
      item.spec,
      item.setpoint,
      item.temperatureSetpoint,
      item.pressureSetpoint,
      item.viscositySetpoint,
      item.status,
      item.lastService,
      item.remark,
    ].some((value) => String(value ?? '').trim() !== ''),
  );
  const fuelRows = filledEquipment.length
    ? filledEquipment.map((item) => [
        item.name,
        equipmentSetpointText(item) || MISSING,
        item.status || MISSING,
        [item.spec, item.lastService, item.remark].filter((value) => value.trim()).join('；') || MISSING,
      ])
    : [['未记录', MISSING, MISSING, MISSING]];

  const blocks: SheetBlock[] = [
    {
      title: '船舶资料',
      fields: VESSEL_FIELDS.map((field) => ({
        label: field.unit ? `${field.label}（${field.unit}）` : field.label,
        value: filled(vessel?.[field.key]),
      })),
    },
    {
      title: '换油计划',
      fields: planFields,
      tables: [
        {
          columns: ['节点', '计划时间', '提交时间'],
          rows: nodeRows,
        },
      ],
    },
    {
      title: '燃油系统',
      fields: [
        { label: '准备阶段安全评估', value: preparationSafety(equipment) },
      ],
      tables: [
        {
          title: '机舱燃油+动力系统配置',
          columns: ['设备', '设定值', '状态', '备注'],
          rows: fuelRows,
        },
        {
          title: '燃油系统自动化清单',
          columns: ['项目', '记录'],
          rows: FUEL_QUESTIONS.map((question) => {
            const answer = session.fuelSystem?.checklist?.[question.key];
            return [
              question.label,
              answer === true ? '是' : answer === false ? '否' : '未记录',
            ];
          }),
        },
      ],
    },
    {
      title: '燃油信息',
      fields: [
        {
          label: '硫含量合规判定',
          value: describeSulfur(judgeSulfur(session.bdnExtracted ?? [])),
        },
      ],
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
      const stage = session.stageRecords?.[name];
      const dataSources = Array.isArray(stage?.dataSource)
        ? stage.dataSource.join('、')
        : stage?.dataSource ?? '';
      const assessment = inspection && isInspectionComplete(inspection, !!session.bdnPhotoUri, session)
        ? assessNodeRisk(session, name)
        : null;
      const resolution = getNodeRiskResolution(session, name, assessment);
      const factorRows = !assessment
        ? [[MISSING, MISSING, MISSING, MISSING]]
        : assessment.factors.length
          ? assessment.factors.map((factor) => [
              factor.equipment,
              factor.title,
              factor.detail,
              factor.advice || MISSING,
            ])
          : [['—', '未发现风险因素', '—', '继续按计划监视。']];
      blocks.push({
        title: name,
        note: `计划时间 ${stamp(planned.toISOString())} · 提交时间 ${
          submittedAt ? stamp(submittedAt) : MISSING
        }`,
        fields: [
          { label: '数据来源', value: dataSources || MISSING },
          { label: '上个节点故障', value: assessment?.previousFault ?? (index === 0 ? '无' : MISSING) },
          { label: '阶段事件', value: stage?.events?.trim() || MISSING },
          { label: '风险等级', value: assessment ? RISK_RANK_LABEL[assessment.rank] : MISSING },
          { label: '安全评价', value: assessment?.safetyLevel || MISSING },
          { label: '可能的危险', value: assessment?.hazard || MISSING },
          { label: '预防或处置', value: assessment?.measure || MISSING },
          { label: '风险闭环', value: assessment?.closed || MISSING },
        ],
        tables: [
          {
            title: `本阶段风险因素（${assessment?.factors.length ?? 0} 项）`,
            columns: ['设备', '风险因素', '记录', '处置建议'],
            rows: factorRows,
          },
          {
            title: '本阶段设备检查记录',
            columns: ['设备', '检查项目', '记录'],
            rows: checkItems.map((item) => [
              item.equipment,
              item.item,
              inspectionValue(item.key, inspection, item.unit),
            ]),
          },
        ],
        footer: [
          { label: '本阶段风险是否已解决', value: resolution },
        ],
      });
    });
  }

  return {
    title: '船舶换油流程记录',
    status: input.completedAt ? '已归档' : '进行中',
    exportedAt: formatDateTimeShort(exportedAt),
    startedAt: stamp(session.createdAt),
    blocks,
    sampleNote: input.sampleNote,
  };
}

export function processSheetFileName(sheet: ProcessSheetDocument, shipName?: string): string {
  const ship = (shipName ?? '').trim().replace(/[\\/:*?"<>|]+/g, '') || '船舶';
  const stamp = sheet.exportedAt.replace(/[:\s]/g, '').replace(/-/g, '');
  return `换油记录-${ship}-${stamp}.pdf`;
}
