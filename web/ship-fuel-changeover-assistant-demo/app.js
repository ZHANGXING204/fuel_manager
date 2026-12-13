const KEY = 'fuel-web-showcase-v5';
const S_LIMIT = 0.1;
const MIN_NODES = 6;
const MAX_NODES = 12;

/** [key, label, unit, options] 与本地船舶资料页保持一致。 */
const VESSEL_FIELDS = [
  ['recordNo', '记录编号'],
  ['voyageRoute', '航次起点—终点'],
  ['ecaEntryPlan', '计划进入控制区时间'],
  ['plannedChangeover', '计划换油开始/完成时间'],
  ['changeoverLocation', '换油地点/水域'],
  ['recorder', '记录责任人'],
  ['shipName', '船名'],
  ['imoNumber', 'IMO 号'],
  ['shipType', '船型'],
  ['buildYear', '建造年份'],
  ['grossTonnage', '总吨', 'GT'],
  ['deadweight', '载重吨', 't'],
  ['dimensions', '船长/船宽/型深', 'm'],
  ['draftBow', '艏吃水', 'm'],
  ['draftStern', '艉吃水', 'm'],
  ['draft', '平均吃水', 'm'],
  ['engineModel', '主机型号'],
  ['engineForm', '主机形式', '', ['二冲程低速', '四冲程中速', '其他']],
  ['nominalPower', '主机额定功率', 'kW'],
  ['minStableRpm', '当前主机最低稳定转速', 'r/min'],
  ['maxContinuousPower', '当前主机最大持续功率', 'kW'],
  ['asternResponseTime', '当前正常倒车响应时间', 's'],
  ['fuelSystemStructure', '燃油系统结构', '', ['单管', '双管', '混合式', '其他']],
  ['changeoverControl', '转换控制方式', '', ['手动', '自动', '半自动']],
  ['shipTimeOffsetHours', '船时校正（小时，可负）'],
  ['remarks', '特殊说明/既往故障'],
];

/** 开始换油前必须填写的字段，与本地 EDITABLE_VESSEL_FIELDS 一致。 */
const VESSEL_REQUIRED = [
  'shipName', 'imoNumber', 'shipType', 'draft', 'deadweight',
  'engineModel', 'nominalPower', 'minStableRpm', 'maxContinuousPower', 'asternResponseTime',
];

/** 燃油系统与主机设备清单，与本地 EQUIPMENT_TEMPLATE 一致。 */
const EQUIPMENT_TEMPLATE = [
  ['settling', 'FO沉淀柜', ''],
  ['purifier', 'FO分油机', ''],
  ['service-tank', 'FO日用柜', '℃'],
  ['strainer', '粗滤器', 'MPa'],
  ['supply-pump', '燃油供给泵', 'MPa'],
  ['circ-pump', '燃油循环泵', 'MPa'],
  ['heater', '燃油加热器', '℃'],
  ['cooler', '燃油冷却器', '℃'],
  ['fine-filter', '细滤器', 'MPa'],
  ['viscosity', '黏度控制器', ''],
  ['piping', '供回油管路', ''],
  ['valve', '三通阀', '℃'],
  ['sensor', '温度/压力/黏度传感器', ''],
  ['engine-speed', '主机转速参考', 'r/min'],
  ['engine-pump', '主机燃油泵', 'MPa'],
  ['injector', '喷油器', ''],
  ['hp-pipe', '高压油管', ''],
  ['alarm', '主机报警与监控', ''],
];

/** 阶段记录的数据来源，缺失数据不能按正常处理。 */
const DATA_SOURCES = ['自动采集', '仪表实测', '人工记录', '估算', '缺失'];

const FUEL_QUESTIONS = [
  ['autoChangeover', '是否有自动燃油转换控制系统'],
  ['viscosityControl', '是否有燃油黏度控制'],
  ['autoTempControl', '是否有自动温控'],
  ['pressureMonitor', '是否有燃油压力监测'],
  ['remoteAlarm', '是否有远程报警'],
  ['autoSwitchBack', '是否可以自动切换回原燃油'],
];

const CHECKS = [
  { key: 'b2', equipment: '沉淀柜', item: '是否有大量沉淀', options: ['无', '有'] },
  { key: 'a2', equipment: '分油机', item: '是否堵塞或跑油', options: ['正常', '故障'] },
  { key: 'a3', equipment: '日用柜', item: '出口温度', unit: '℃', numeric: true, deviation: true },
  { key: 'a20', equipment: '三通阀', item: '温度（是否在合适温度下操作）', unit: '℃', numeric: true, deviation: true, firstOnly: true },
  { key: 'a21', equipment: '三通阀', item: '转换速度', options: ['缓慢', '一般', '较快'], firstOnly: true },
  { key: 'a4', equipment: '滤器', item: '是否堵塞（压差过高）', options: ['正常', '堵塞'] },
  { key: 'a10', equipment: '供应泵', item: '压力', unit: 'MPa', numeric: true, deviation: true },
  { key: 'a11', equipment: '循环泵', item: '压力', unit: 'MPa', numeric: true, deviation: true },
  { key: 'a22', equipment: '加热器', item: '操作（是否停止加热）', options: ['是', '否'] },
  { key: 'a12', equipment: '加热器', item: '温度（输入参数，温度或黏度）', unit: '℃', numeric: true, deviation: true },
  { key: 'a5', equipment: '精滤器', item: '是否堵塞', options: ['是', '否'] },
  { key: 'a6', equipment: '高压泵', item: '是否故障', options: ['正常', '漏油', '气穴'] },
  { key: 'a7', equipment: '主机', item: '排气温度（即使一缸有问题也要记录）', options: ['正常', '不正常'] },
  { key: 'a8', equipment: '主机', item: '转速', unit: 'r/min', numeric: true, deviation: true, note: '偏离 ±5%' },
  { key: 'a9', equipment: '主机', item: '负荷（下降 10%）', options: ['正常', '下降'] },
  { key: 'a19', equipment: '传感器', item: '温度/压力/黏度/压差是否报警', options: ['正常', '报警'] },
];

/** 第一阶段（换油前）才判定的三通阀项。 */
function checksFor(nodeIndex) {
  return CHECKS.filter((item) => !item.firstOnly || nodeIndex === 0);
}

const DEMO_FIELDS = [
  ['氧化安定性(以总不溶物)/(mg/100mL)', '0.3'],
  ['硫含量/(mg/kg)', '2.1'],
  ['酸度(以KOH计)/(mg/100mL)', '3.10'],
  ['10%蒸余物残炭(质量分数)/%', '0.02'],
  ['灰分(质量分数)/%', '0.004'],
  ['铜片腐蚀(50℃,3h)/级', '1a'],
  ['水含量，(体积分数)/%', '痕迹'],
  ['润滑性:校正磨痕直径(60℃)/μm', '420'],
  ['多环芳烃含量(质量分数)/%', '2.5'],
  ['总污染物含量/(mg/kg)', '2.5'],
  ['运动黏度(20℃)/(mm²/s)', '4.862'],
  ['凝点/℃', '-13'],
  ['冷滤点/℃', '-8'],
  ['闪点(闭口)/℃', '67.0'],
  ['十六烷值', '51.7'],
  ['十六烷指数', '54.9'],
  ['50%回收温度/℃', '271.9'],
  ['90%回收温度/℃', '324.8'],
  ['95%回收温度/℃', '344.5'],
  ['密度(20℃)/(kg/m³)', '831.0'],
  ['脂肪酸甲酯含量,%(体积分数)', '<0.05'],
  ['水分,%(质量分数)', '0.0098'],
].map(([name, value]) => ({ name, value }));

const app = document.getElementById('app');
let state;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      parsed.tab = parsed.tab === 'settings' ? 'settings' : 'home';
      parsed.stack = Array.isArray(parsed.stack) ? parsed.stack : [];
      parsed.dialog = null;
      parsed.certificateFields = [];
      parsed.scanMessage = '';
      parsed.savedSheets = parsed.savedSheets && typeof parsed.savedSheets === 'object' ? parsed.savedSheets : {};
      // 设备清单以当前模板为准，只把用户填过的值覆盖上去，
      // 这样模板新增的设备（如主机转速参考）能出现在已保存的会话里。
      const savedEquip = Array.isArray(parsed.equipment) ? parsed.equipment : [];
      const savedById = new Map(savedEquip.map((row) => [row.id, row]));
      parsed.equipment = blankEquipment().map((row) => ({ ...row, ...(savedById.get(row.id) || {}) }));
      // 旧版本（含预置演示数据）一律丢弃，回到空白初始状态
      if (parsed.demoVersion !== 6) return seed();
      return parsed;
    }
  } catch { /* empty store */ }
  return seed();
}

function save() {
  const image = state.certificateImage || '';
  const bdn = state.session?.bdnPhoto || '';
  const session = state.session ? { ...state.session, bdnPhoto: '' } : null;
  const { dialog, nodeDraft, fuelDraft, riskNode, ...rest } = state;
  localStorage.setItem(KEY, JSON.stringify({
    ...rest,
    certificateImage: '',
    session,
    scanning: false,
    dialog: null,
    scanMessage: state.certificateFields?.length ? '' : (state.scanMessage || ''),
  }));
  if (image) localStorage.setItem(KEY + ':cert', image);
  else localStorage.removeItem(KEY + ':cert');
  if (bdn) localStorage.setItem(KEY + ':bdn', bdn);
  else localStorage.removeItem(KEY + ':bdn');
}

function hydrate() {
  state.certificateImage = localStorage.getItem(KEY + ':cert') || state.certificateImage || '';
  if (state.session) {
    state.session.bdnPhoto = localStorage.getItem(KEY + ':bdn') || state.session.bdnPhoto || '';
  }
  state.certificateFields = state.certificateImage ? DEMO_FIELDS : [];
  state.scanMessage = state.certificateImage ? '这是茂名合格证样张，共 22 项。没有识别这张照片，结果也不写入换油公式。' : '';
}

function seed() {
  return {
    vessel: {},
    equipment: blankEquipment(),
    session: null,
    history: [],
    savedSheets: {},
    // 只预设拍照扫描的演示样张，其他数据一律留空由用户自己填
    certificateFields: DEMO_FIELDS,
    certificateImage: DEMO_CERT,
    tab: 'home',
    stack: [],
    demoVersion: 6,
  };
}

function blankEquipment() {
  return EQUIPMENT_TEMPLATE.map(([id, name, unit]) => ({
    id, name, unit, spec: '', setpoint: '', status: '', lastService: '', remark: '',
  }));
}

/** 已填设备全部正常为正常，出现异常为严重，都没填为未评估。 */
function preparationSafety(list = state.equipment || []) {
  const filled = list.filter((item) => item.status === '正常' || item.status === '异常');
  if (filled.length === 0) return '未评估';
  return filled.every((item) => item.status === '正常') ? '正常' : '严重';
}

function demoSvg(title, lines) {
  const body = lines.map((line, index) => `<text x="40" y="${128 + index * 34}" font-size="22" fill="#1a4f86">${line}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="440"><rect width="100%" height="100%" fill="#f4efe4"/><rect x="18" y="18" width="684" height="404" fill="none" stroke="#1a4f86" stroke-width="3"/><text x="40" y="72" font-size="32" fill="#121212">${title}</text>${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEMO_CERT = demoSvg('茂名石化柴油合格证', ['样品名称 0号车用柴油', '船名 远航 07', '共 22 项检测结果', '网页演示样张']);
const DEMO_BDN = demoSvg('BDN 燃油单据', ['船名 远航 07', 'IMO 9876543', '低硫柴油 8 t', '网页演示照片']);

/**
 * 演示用的 BDN 识别结果。
 * 硫含量按合格证「检测结果」列的口径给 2.1 mg/kg，判定为合格。
 */
const DEMO_BDN_FIELDS = [
  { name: 'BDN编号', value: 'NO-2026-0116' },
  { name: '燃油批次', value: 'MPGC026011601L1' },
  { name: '燃油种类', value: '0号车用柴油(VI)' },
  { name: '硫含量', value: '2.1' },
  { name: '密度', value: '831.0' },
  { name: '闪点', value: '67.0' },
];

const DEMO_VESSEL = {
  recordNo: 'RC-2026-1213-01',
  voyageRoute: '宁波—上海',
  ecaEntryPlan: '2026-12-13 14:00',
  plannedChangeover: '2026-12-13 08:00 / 08:40',
  changeoverLocation: '虾峙门外锚地',
  recorder: '大管轮 王',
  shipName: '远航 07',
  imoNumber: '9876543',
  shipType: '散货船',
  buildYear: '2014',
  grossTonnage: '42000',
  deadweight: '76000',
  dimensions: '225 / 32 / 19',
  draftBow: '11.0',
  draftStern: '11.4',
  draft: '11.2',
  engineModel: 'MAN B&W 6S50',
  engineForm: '二冲程低速',
  nominalPower: '9480',
  minStableRpm: '78',
  maxContinuousPower: '8900',
  asternResponseTime: '18',
  fuelSystemStructure: '双管',
  changeoverControl: '手动',
  shipTimeOffsetHours: '0',
  remarks: '三号滤器上次清洗后压差偏高，注意观察。',
};

/** 与本地演示一致的已填设备，供燃油系统与记录表使用。 */
function demoEquipment() {
  const filled = {
    settling: { spec: '12 m³ 沉淀柜', setpoint: '45', status: '正常', lastService: '2026-11-20', remark: '定期放残' },
    purifier: { spec: 'ALFA LAVAL MOPX', setpoint: '1.5', status: '正常', lastService: '2026-11-28', remark: '' },
    'service-tank': { spec: '8 m³ 日用柜', setpoint: '85', status: '正常', lastService: '2026-12-01', remark: '' },
    strainer: { spec: '粗滤器 200 目', setpoint: '', status: '正常', lastService: '2026-12-05', remark: '' },
    'supply-pump': { spec: '螺杆泵', setpoint: '0.45', status: '正常', lastService: '2026-11-10', remark: '' },
    'circ-pump': { spec: '螺杆泵', setpoint: '0.38', status: '正常', lastService: '2026-11-10', remark: '' },
    heater: { spec: '蒸汽加热器', setpoint: '135', status: '正常', lastService: '2026-10-30', remark: '' },
    'fine-filter': { spec: '精滤器 10 μm', setpoint: '', status: '正常', lastService: '2026-12-08', remark: '换油后更换滤芯' },
    valve: { spec: '气动三通阀', setpoint: '120', status: '正常', lastService: '2026-10-12', remark: '' },
    sensor: { spec: '温度/压力/黏度', setpoint: '', status: '正常', lastService: '2026-11-15', remark: '' },
    'engine-speed': { spec: '主机额定转速', setpoint: '78', status: '正常', lastService: '2026-11-15', remark: '正常营运转速' },
    alarm: { spec: '主机报警系统', setpoint: '', status: '正常', lastService: '2026-11-15', remark: '' },
  };
  return blankEquipment().map((row) => ({ ...row, ...(filled[row.id] || {}) }));
}

function demoInspection(index) {
  // 数值贴近设备配置的设定值，保证演示数据判定为正常
  const numbers = {
    a3: ['85.5', '84.8', '86.1', '85.2', '84.6', '85.9'],
    a10: ['0.46', '0.45', '0.44', '0.45', '0.46', '0.45'],
    a11: ['0.39', '0.38', '0.37', '0.38', '0.39', '0.38'],
    a12: ['136', '135', '134', '135', '136', '135'],
    a8: ['78', '78.5', '77.5', '78', '78.3', '77.8'],
    a20: ['120', '119', '121', '120', '119', '121'],
  };
  const choices = {
    b2: '无', a2: '正常', a21: '一般', a4: '正常',
    a22: '是', a5: '否', a6: '正常',
    a7: '正常', a9: '正常', a19: '正常',
  };
  let inspection = blankInspection();
  // 演示数据的参考值直接取自演示设备配置，避免依赖 state 的初始化顺序
  const demoEquip = demoEquipment();
  Object.entries(DEVIATION_SPECS).forEach(([key, spec]) => {
    const equip = demoEquip.find((row) => row.id === spec.referenceFrom);
    if (equip?.setpoint) inspection.referenceValues[key] = equip.setpoint;
  });
  checksFor(index).forEach((item) => {
    if (item.deviation) {
      inspection.numericValues[item.key] = numbers[item.key][index] || numbers[item.key][0];
      return;
    }
    inspection = applyChoice(inspection, item, choices[item.key]);
    if (item.numeric) inspection.numericValues[item.key] = numbers[item.key]?.[index] || numbers[item.key]?.[0];
  });
  return applyDerivedFlags(inspection);
}

/** 演示用的阶段记录：数据来源和本阶段事件。 */
function demoStage(index) {
  const rows = [
    { dataSource: '仪表实测', events: '08:02 开启三通阀，先慢速转换，黏度稳定。' },
    { dataSource: '仪表实测', events: '08:20 分油机运行平稳，日用柜温度维持 85℃。' },
    { dataSource: '人工记录', events: '08:41 转换完成，主机负荷正常。' },
    { dataSource: '仪表实测', events: '10:10 滤器压差正常，未见报警。' },
    { dataSource: '自动采集', events: '12:00 各项参数自动记录，无异常。' },
    { dataSource: '仪表实测', events: '14:00 进入控制区前复核硫含量记录。' },
  ];
  return rows[index] || { dataSource: '', events: '' };
}

function demoSession(startedAt, bdnPhoto, completedCount = 6) {
  const V = 8;
  const C = 1.2;
  const S_hs = 0.5;
  const S_ls = 0.01;
  const T = calculateT(V, C, S_hs, S_ls);
  const names = namesFor(6);
  const times = defaultTimes(6, T);
  const inspections = {};
  const inspectionCompletedAt = {};
  const stageRecords = {};
  const start = new Date(startedAt).getTime();
  names.forEach((name, index) => {
    stageRecords[name] = demoStage(index);
    if (index < completedCount) {
      inspections[name] = demoInspection(index);
      inspectionCompletedAt[name] = new Date(start + times[index] * 3600000 + 8 * 60000).toISOString();
    }
  });
  return {
    createdAt: startedAt,
    formulaParams: { V, C, S_hs, S_ls, T },
    keyNodes: { count: 6, names, times },
    fuelSystem: {
      checklist: {
        autoChangeover: true,
        viscosityControl: true,
        autoTempControl: true,
        pressureMonitor: true,
        remoteAlarm: true,
        autoSwitchBack: false,
      },
      d1: 1.25,
    },
    inspections,
    inspectionCompletedAt,
    stageRecords,
    bdnPhoto,
  };
}

function demoClock(hour) {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  if (date.getTime() > Date.now()) date.setDate(date.getDate() - 1);
  return date;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function calculateT(V, C, S_hs, S_ls) {
  const numerator = Math.abs(S_hs - S_ls);
  const denominator = Math.max(S_LIMIT - S_ls, 0.001);
  if (numerator <= 0 || denominator <= 0 || C <= 0) return NaN;
  return (V / C) * Math.log(numerator / denominator);
}

function formatTime(hours) {
  if (!Number.isFinite(hours)) return '无法计算';
  if (hours <= 0) return '0分钟';
  let h = Math.floor(hours);
  let m = Math.floor((hours - h) * 60);
  if (m === 60) { h += 1; m = 0; }
  if (h === 0) return `${m}分钟`;
  if (m === 0) return `${h}小时`;
  return `${h}小时${m}分钟`;
}

function namesFor(count) {
  return Array.from({ length: count }, (_, i) => (
    i < 3 ? ['换油前', '换油中', '换油后'][i] : `进江安全节点${i - 2}`
  ));
}

function defaultTimes(count, theoryT) {
  const end = Number.isFinite(theoryT) && theoryT > 0 ? Math.min(theoryT, 24) : 6;
  return Array.from({ length: count }, (_, i) => Math.round((end * i) / (count - 1) * 10) / 10);
}

function vesselReady() {
  return !!state.vessel && VESSEL_REQUIRED.every((key) => String(state.vessel[key] || '').trim());
}

function blankInspection() {
  return { choiceValues: {}, numericValues: {}, flags: {}, referenceValues: {} };
}

/**
 * 需要与「正常值」比较才能判定的项。
 * 正常值不写死，统一取设备配置里的设定值，缺配置就不判定。
 */
const DEVIATION_SPECS = {
  a3: { tolerancePercent: 10, referenceFrom: 'service-tank', unit: '℃',
        measuredLabel: '实测出口温度', referenceLabel: '正常出口温度 FOTK_T' },
  a20: { tolerancePercent: 10, referenceFrom: 'valve', unit: '℃',
         measuredLabel: '实测操作温度', referenceLabel: '合适操作温度 SW_T1' },
  a8: { tolerancePercent: 5, referenceFrom: 'engine-speed', unit: 'r/min',
        measuredLabel: '实际转速', referenceLabel: '正常营运转速' },
  a10: { tolerancePercent: 10, referenceFrom: 'supply-pump', unit: 'MPa',
         measuredLabel: '实测出口压力', referenceLabel: '正常出口压力 SP1/SP2' },
  a11: { tolerancePercent: 10, referenceFrom: 'circ-pump', unit: 'MPa',
         measuredLabel: '实测出口压力', referenceLabel: '正常出口压力 CP1/CP2' },
  a12: { tolerancePercent: 10, referenceFrom: 'heater', unit: '℃',
         measuredLabel: '实测温度或黏度', referenceLabel: '正常出口温度 Ht1' },
};

/** 偏差项的布尔语义：a3/a8/a10/a11/a12 的 true 表示偏离，a20 的 true 表示温度合适。 */
const DEVIATION_FLAG_SEMANTICS = {
  a3: 'deviated', a8: 'deviated', a10: 'deviated', a11: 'deviated', a12: 'deviated',
  a20: 'acceptable',
};

/** 读一个数值录入。空、非数、负值一律视为没填。 */
function parseNumericInput(text) {
  const raw = String(text ?? '').trim().replace(/[,，]/g, '');
  if (!raw) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/**
 * 按公式算偏差：|(实测 − 正常) / 正常| 超过容许值即为偏离。
 * 留 1e-9 余量，避免 81.9/78 这类刚好等于 ±5% 的值被浮点误差判成偏离。
 */
function computeDeviation(key, measuredText, referenceText) {
  const spec = DEVIATION_SPECS[key];
  if (!spec) return null;
  const measured = parseNumericInput(measuredText);
  const reference = parseNumericInput(referenceText);
  if (measured === null || reference === null || reference <= 0) return null;
  const ratio = (measured - reference) / reference;
  const percent = ratio * 100;
  return {
    measured, reference, ratio, percent,
    tolerancePercent: spec.tolerancePercent,
    deviated: Math.abs(percent) - spec.tolerancePercent > 1e-9,
  };
}

/** 偏差的一句话说明。 */
function describeDeviation(key, result) {
  const spec = DEVIATION_SPECS[key];
  const unit = spec?.unit ?? '';
  const direction = result.percent > 0 ? '偏高' : result.percent < 0 ? '偏低' : '无偏差';
  const within = result.deviated ? `超出 ±${result.tolerancePercent}%` : `在 ±${result.tolerancePercent}% 内`;
  return `记录 ${result.measured}${unit} / 正常 ${result.reference}${unit}，${direction} ${Math.abs(result.percent).toFixed(1)}%（${within}）`;
}

/** 按设备配置的设定值补全参考值，缺配置的项保持空白。 */
function resolveReference(inspection, key) {
  const stored = String(inspection?.referenceValues?.[key] ?? '').trim();
  if (stored) return stored;
  const fromEquipment = DEVIATION_SPECS[key]?.referenceFrom;
  if (!fromEquipment) return '';
  // 初始化演示数据时 state 可能还没赋值，这里要容错
  const list = (typeof state !== 'undefined' && state?.equipment) || [];
  const equip = list.find((item) => item.id === fromEquipment);
  return String(equip?.setpoint ?? '').trim();
}

/** 用公式结果覆盖偏差项的布尔值，参考值和实测值都填了才算。 */
function applyDerivedFlags(inspection) {
  const next = {
    choiceValues: { ...inspection.choiceValues },
    numericValues: { ...inspection.numericValues },
    flags: { ...inspection.flags },
    referenceValues: { ...inspection.referenceValues },
  };
  Object.entries(DEVIATION_FLAG_SEMANTICS).forEach(([key, semantics]) => {
    const reference = resolveReference(inspection, key);
    if (reference) next.referenceValues[key] = reference;
    const result = computeDeviation(key, inspection.numericValues?.[key], reference);
    if (!result) return;
    const flag = semantics === 'deviated' ? result.deviated : !result.deviated;
    next.flags[key] = flag;
    next.choiceValues[key] = result.deviated
      ? `偏离（${result.percent.toFixed(1)}%）`
      : '正常';
  });
  return next;
}

/**
 * 硫含量合规判定：只判硫含量，不大于限值为合格。
 * 限值 10 对应合格表表格上的 mg/kg 口径。
 */
const SULFUR_LIMIT = 10;

/** 判断某个文字是否指向硫含量，容忍 OCR 残缺（硫含／、硫 含 等）。 */
function isSulfurLabel(text) {
  const t = String(text ?? '').replace(/\s+/g, '');
  if (!t) return false;
  if (t.includes('硫化') || t.includes('硫醇') || t.includes('硫酸')) return false;
  return t.includes('硫') && t.includes('含');
}

/** 解析硫含量数值。含中文或标准号一律视为读不到，不猜。 */
function parseSulfurValue(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  if (/[\u4e00-\u9fa5]/.test(text)) return null;
  if (/gbt|gb\s*\/\s*t|astm|iso|en\s*\d/i.test(text)) return null;
  const cleaned = text
    .replace(/[<>≤≥~约＝=]/g, '')
    .replace(/[,，]/g, '')
    .replace(/(mg\/kg|%|ppm|m\/m)/gi, '')
    .trim();
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

/** 只判硫含量：≤限值合格，>限值不合格，读不到为未找到。 */
function judgeSulfur(fields) {
  const hit = (fields || []).find((f) => isSulfurLabel(f.name));
  if (!hit) return { verdict: '未找到', value: null, raw: '', limit: SULFUR_LIMIT };
  const value = parseSulfurValue(hit.value);
  if (value === null) return { verdict: '未找到', value: null, raw: hit.value, limit: SULFUR_LIMIT };
  return {
    verdict: value <= SULFUR_LIMIT ? '合格' : '不合格',
    value, raw: hit.value, limit: SULFUR_LIMIT,
  };
}

function describeSulfur(check) {
  if (check.verdict === '未找到') return '未扫描到相关数据';
  return `硫含量 ${check.raw} · ${check.verdict}（限值 ≤${check.limit}）`;
}

function applyChoice(inspection, item, option) {
  const next = {
    choiceValues: { ...inspection.choiceValues, [item.key]: option },
    numericValues: { ...inspection.numericValues },
    flags: { ...inspection.flags },
    referenceValues: { ...inspection.referenceValues },
  };
  if (item.key === 'b2') next.flags.b2 = option === '无';
  else if (item.key === 'a21') next.flags.a21 = option === '较快';
  else if (item.key === 'a22') next.flags.a22 = option === '是';
  else if (item.key === 'a6') next.flags.a6 = option !== '正常';
  else if (!item.numeric) {
    const normal = (option === '正常' && item.options.includes('正常')) || (option === '否' && item.options.includes('否'));
    next.flags[item.key] = !normal;
  }
  return next;
}

function inspectionComplete(inspection, bdnFilled, nodeIndex = 0) {
  if (!inspection || !bdnFilled) return false;
  return checksFor(nodeIndex).every((item) => {
    // 偏差项只要求填实测值，是否偏离由公式算
    if (item.deviation) {
      return (inspection.numericValues[item.key] || '').trim() !== '';
    }
    if (item.numeric) {
      return (inspection.choiceValues[item.key] || '').trim() && (inspection.numericValues[item.key] || '').trim();
    }
    return (inspection.choiceValues[item.key] || '').trim();
  });
}

function nodeDone(index, session = state.session) {
  if (!session?.keyNodes) return false;
  const name = session.keyNodes.names[index];
  return !!session.inspectionCompletedAt?.[name]
    && inspectionComplete(session.inspections?.[name], !!session.bdnPhoto, index);
}

function firstOpenNode(session = state.session) {
  const names = session?.keyNodes?.names ?? [];
  const index = names.findIndex((_, i) => !nodeDone(i, session));
  return index === -1 ? names.length : index;
}

/** 异常项标题与处置建议，与本地 equipment-check 保持一致。 */
const RISK_META = {
  b1: { equipment: '燃油舱', title: 'BDN 燃油信息不满足要求', advice: '立即上报船长，停止换油操作。' },
  b2: { equipment: '沉淀柜', title: '发现大量沉淀', advice: '确认沉淀来源，暂停向日用柜驳油，并安排清理。' },
  a2: { equipment: '分油机', title: '堵塞或跑油', advice: '停止分油，判断燃油是否不兼容，并清洗分油机。' },
  a3: { equipment: '日用柜', title: '出口温度偏离正常值', advice: '调节加热器，使日用柜出口温度回到本船正常范围。' },
  a4: { equipment: '滤器', title: '滤器堵塞或压差过高', advice: '切换备用滤器，清洗脏堵滤器，并初步判断原因。' },
  a5: { equipment: '精滤器', title: '精滤器堵塞', advice: '切换备用精滤器，清洗脏堵滤器，并初步判断原因。' },
  a6: { equipment: '高压泵', title: '高压泵运行异常', advice: '核实主机入口温度和黏度，按主机厂规定调整；无法恢复时降负荷或按说明书处理。' },
  a7: { equipment: '主机', title: '排气温度异常', advice: '比较各缸排气温度，检查燃油温度、黏度、压力和滤器压差，必要时降负荷。' },
  a8: { equipment: '主机', title: '转速偏离 ±5%', advice: '暂停继续转换燃油，检查液位、泵、压力和阀门，并与驾驶台协调降负荷。' },
  a9: { equipment: '主机', title: '负荷下降 10%', advice: '核实负荷是否真实下降，检查供油、滤器和高压油泵；持续下降时报告船长。' },
  a10: { equipment: '供应泵', title: '压力偏离正常值', advice: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。' },
  a11: { equipment: '循环泵', title: '压力偏离正常值', advice: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。' },
  a12: { equipment: '加热器', title: '温度或黏度偏离正常值', advice: '按偏离的是温度还是黏度，调整加热或温控；自动失灵时改为手动。' },
  a20: { equipment: '三通阀', title: '未在合适温度下操作', advice: '调节加热，使操作温度落在合适区间。自动调节异常时改为手动。' },
  a21: { equipment: '三通阀', title: '转换速度较快', advice: '放慢转换，使温度变化不超过每分钟 2℃。' },
  a22: { equipment: '加热器', title: '换油时未停止加热', advice: '换油时停止加热。' },
  a19: { equipment: '传感器', title: '传感器报警', advice: '先确认是不是误报警。报警属实则尽快查明原因，必要时停止加热。' },
};

/** 本节点计入风险的异常项。三通阀只在第一个节点计入。 */
function riskFactorsOf(inspection, nodeIndex) {
  if (!inspection) return [];
  const triggered = [];
  if (inspection.flags?.b1 === false) triggered.push('b1');
  ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12', 'a19']
    .forEach((key) => { if (itemHit(inspection, key)) triggered.push(key); });
  if (nodeIndex === 0 && inspection.flags?.a20 === false) triggered.push('a20');
  if (nodeIndex === 0 && inspection.flags?.a21 === true) triggered.push('a21');
  if (inspection.flags?.a22 === false) triggered.push('a22');
  return triggered.map((key) => {
    const meta = RISK_META[key] || { equipment: '', title: key, advice: '' };
    const recorded = inspection.numericValues?.[key] || inspection.choiceValues?.[key];
    const unit = (CHECKS.find((item) => item.key === key) || {}).unit || '';
    return {
      key,
      equipment: meta.equipment,
      title: meta.title,
      detail: recorded ? `记录值：${recorded}${unit}` : '检查结果触发风险条件',
      advice: meta.advice,
    };
  });
}

/**
 * 按文档系数算 R：R =（1 + 各项扣分）× b1 × b2。
 * b2 取上一节点故障；缺数据时低风险升为中风险。
 */
function riskOf(inspection, nodeName, session = state.session) {
  if (!inspection) return null;
  const names = session?.keyNodes?.names || [];
  const nodeIndex = Math.max(0, names.indexOf(nodeName));
  const previousFault = previousFaultOf(session, nodeIndex);
  // 扣分都是 0.1 的整数倍，用「十分之一」为单位做整数累加。
  // 直接小数相加会出现 0.1+0.3+0.1=0.5000000000000001，把 R=0.5 的高风险错判成中风险。
  const penalties = [1, 1, 1, 3, 5, 5, 5, 5, 1, 1, 1];
  const keys = ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12'];
  let tenths = 10;
  keys.forEach((key, i) => { if (itemHit(inspection, key)) tenths -= penalties[i]; });
  if (nodeIndex === 0 && inspection.flags?.a20 === false) tenths -= 1;
  if (nodeIndex === 0 && inspection.flags?.a21 === true) tenths -= 1;
  if (inspection.flags?.a22 === false) tenths -= 1;
  if (itemHit(inspection, 'a19')) tenths -= 1;
  const b1 = inspection.flags?.b1 === false ? 0 : 1;
  const b2 = previousFault === '未解决' ? 0 : 1;
  const score = (tenths / 10) * b1 * b2;
  const factors = riskFactorsOf(inspection, nodeIndex);
  const missing = session?.stageRecords?.[nodeName]?.dataSource === '缺失';
  let rank = score >= 1 ? 'low' : score <= 0.5 ? 'high' : 'medium';
  if (missing && rank === 'low') rank = 'medium';
  const label = rank === 'low' ? '低风险' : rank === 'medium' ? '中风险' : '高风险';
  const safety = rank === 'low' ? '正常' : rank === 'medium' ? '一般' : '严重';
  const hazardParts = [];
  if (missing) hazardParts.push('本阶段数据缺失，不能按正常处理');
  if (previousFault === '未解决') hazardParts.push('上一节点的故障仍未消除');
  hazardParts.push(...factors.map((factor) => factor.title));
  const measures = [...new Set(factors.map((factor) => factor.advice).filter(Boolean))];
  const measure = measures.length
    ? measures.join('；')
    : missing ? '补齐本阶段数据后重新评估。' : '继续按计划监视。';
  return {
    rank,
    label,
    score,
    safety,
    factors,
    previousFault,
    closed: rank === 'low' ? '已闭环' : '未闭环',
    hazard: hazardParts.length ? hazardParts.join('；') : '未发现可能影响燃油供给或主机运行的异常。',
    measure,
  };
}

/** 用前后两个节点的异常项判断上一节点故障有没有消除。 */
function previousFaultOf(session, nodeIndex) {
  if (nodeIndex <= 0) return '无';
  const names = session?.keyNodes?.names || [];
  const previous = session.inspections?.[names[nodeIndex - 1]];
  if (!previous) return '无';
  const previousKeys = riskFactorsOf(previous, nodeIndex - 1).map((factor) => factor.key);
  if (previousKeys.length === 0) return '无';
  const current = session.inspections?.[names[nodeIndex]];
  if (!current) return '未解决';
  const currentKeys = new Set(riskFactorsOf(current, nodeIndex).map((factor) => factor.key));
  return previousKeys.some((key) => currentKeys.has(key)) ? '未解决' : '已解决';
}

function itemHit(inspection, key) {
  const flags = inspection.flags || {};
  // 偏差项（a3/a8/a10/a11/a12）已由 applyDerivedFlags 写入 flags，直接读
  if (DEVIATION_FLAG_SEMANTICS[key] === 'deviated') return !!flags[key];
  if (key === 'a20' || key === 'a22' || key === 'b2') return flags[key] === false;
  return !!flags[key];
}

function currentRisk(session = state.session) {
  const names = session?.keyNodes?.names ?? [];
  let latest = null;
  names.forEach((name) => {
    // 只看已提交的节点，草稿不参与风险评估
    if (session.inspectionCompletedAt?.[name] && session.inspections?.[name]) {
      latest = { name, inspection: session.inspections[name] };
    }
  });
  if (!latest) return { rank: 'idle', label: '等待节点填写', factors: [] };
  const risk = riskOf(latest.inspection, latest.name, session);
  const short = risk.label.replace('风险', '');
  return { ...risk, label: `当前风险等级：${short}` };
}

let ctx = { session: null, readOnly: false, edit: false, historyId: null };

function dateAfterHours(startedAt, hours) {
  return new Date(new Date(startedAt).getTime() + hours * 3600000);
}

function formatDateTimeShort(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function elapsedHours(startedAt) {
  const start = new Date(startedAt).getTime();
  if (Number.isNaN(start)) return '0.0';
  return Math.max(0, (Date.now() - start) / 3600000).toFixed(1);
}

function flowEnd(session) {
  const finalNode = Math.max(0, ...(session.keyNodes?.times || [0]));
  return dateAfterHours(session.createdAt, Math.max(session.formulaParams?.T || 0, finalNode));
}

function allNodesComplete(session = state.session) {
  const names = session?.keyNodes?.names ?? [];
  return names.length > 0 && names.every((_, index) => nodeDone(index, session));
}

function hasInspection(session = state.session) {
  return Object.keys(session?.inspections || {}).length > 0;
}

function applyCtx() {
  const top = state.stack[state.stack.length - 1];
  if (!top) {
    ctx = { session: state.session, readOnly: false, edit: false, historyId: null };
    return null;
  }
  if (top.historyId) {
    const record = state.history.find((item) => item.id === top.historyId);
    ctx = { session: record?.session || null, readOnly: true, edit: false, historyId: top.historyId };
  } else {
    ctx = { session: state.session, readOnly: false, edit: !!top.edit, historyId: null };
  }
  return top;
}

function readFile(file, done) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => done(String(reader.result));
  reader.readAsDataURL(file);
}

function commitArchive() {
  const session = state.session;
  if (!session || !allNodesComplete(session)) return false;
  const snapshot = JSON.parse(JSON.stringify(session));
  if (typeof snapshot.bdnPhoto === 'string' && snapshot.bdnPhoto.startsWith('data:')) snapshot.bdnPhoto = 'saved';
  state.history.unshift({
    id: session.createdAt,
    shipName: state.vessel?.shipName || '未命名船舶',
    startedAt: session.createdAt,
    completedAt: new Date().toISOString(),
    t: session.formulaParams?.T,
    risk: currentRisk(session).label,
    session: snapshot,
  });
  state.session = null;
  state.nodeDraft = null;
  state.fuelDraft = null;
  localStorage.removeItem(KEY + ':bdn');
  save();
  return true;
}

function maybeAutoArchive() {
  const session = state.session;
  if (!session?.formulaParams || !allNodesComplete(session)) return;
  if (flowEnd(session).getTime() > Date.now()) return;
  commitArchive();
}

function showDialog(dialog) {
  state.dialog = dialog;
  render();
}

function closeDialog() {
  state.dialog = null;
  render();
}

function openPage(route, options = {}) {
  const item = { route, edit: !!options.edit, historyId: options.historyId || null };
  if (options.replace && state.stack.length) state.stack[state.stack.length - 1] = item;
  else state.stack.push(item);
  state.dialog = null;
  state.nodeDraft = null;
  state.fuelDraft = null;
  save();
  render();
}

function back() {
  state.stack.pop();
  state.dialog = null;
  state.nodeDraft = null;
  state.fuelDraft = null;
  save();
  render();
}

function advance(route) {
  if (ctx.edit) {
    back();
    return;
  }
  if (state.stack.length) state.stack[state.stack.length - 1] = { route, edit: false, historyId: null };
  else state.stack.push({ route, edit: false, historyId: null });
  state.nodeDraft = null;
  state.fuelDraft = null;
  save();
  render();
}

function showTab(tab) {
  state.tab = tab;
  state.stack = [];
  state.dialog = null;
  save();
  render();
}

function header(title, menu) {
  return `<header class="topbar"><button type="button" class="back" data-action="back">返回</button><h1>${esc(title)}</h1>${menu ? '<button type="button" class="menu" data-action="flow-menu">菜单</button>' : '<span></span>'}</header>`;
}

function dialogHtml() {
  const dialog = state.dialog;
  if (!dialog) return '';
  return `<div class="backdrop"><div class="dialog" role="dialog"><h2>${esc(dialog.title)}</h2><p>${esc(dialog.message || '')}</p><div class="dialog-actions">${(dialog.buttons || []).map((button, index) => `<button type="button" class="btn ${button.ghost ? 'ghost' : ''} ${button.danger ? 'danger' : ''}" data-dialog="${index}">${esc(button.text)}</button>`).join('')}</div></div></div>`;
}

function tabs() {
  if (state.stack.length) return '';
  return `<header class="sitebar"><div class="brand"><b>船舶换油助手</b><span>网页展示</span></div><nav class="tabs"><button type="button" data-tab="home" class="${state.tab === 'home' ? 'active' : ''}">首页</button><button type="button" data-tab="settings" class="${state.tab === 'settings' ? 'active' : ''}">设置</button></nav></header>`;
}

function render() {
  maybeAutoArchive();
  const top = applyCtx();
  const body = top ? stackView(top) : (state.tab === 'settings' ? settingsView() : homeView());
  app.innerHTML = `${state.stack.length ? '' : tabs()}<div class="frame">${body}</div>${dialogHtml()}`;
  bind();
}

function homeRiskText() {
  const session = state.session;
  if (!session) return '未开始流程';
  if (!(vesselReady() && session.formulaParams && session.keyNodes && session.fuelSystem)) return '信息尚未完善';
  return currentRisk(session).label;
}

function progressSteps() {
  const session = state.session;
  const steps = [
    { key: 'vessel', label: '船舶信息', done: vesselReady() },
    { key: 'formula', label: '换油时间计算', done: !!session?.formulaParams },
    { key: 'keyNodes', label: '关键节点设置', done: !!session?.keyNodes },
    { key: 'fuelSystem', label: '燃油系统类别', done: !!session?.fuelSystem },
  ];
  (session?.keyNodes?.names || []).forEach((name, index) => {
    steps.push({ key: `node:${index}`, label: name, done: nodeDone(index, session) });
  });
  return steps;
}

function stepOpen(step, session) {
  if (step.key === 'vessel') return true;
  if (!session) return false;
  if (step.key === 'formula') return true;
  if (step.key === 'keyNodes') return !!session.formulaParams;
  if (step.key === 'fuelSystem') return !!session.keyNodes;
  if (String(step.key).startsWith('node:')) {
    const index = Number(String(step.key).slice(5));
    return !!session.fuelSystem && index <= firstOpenNode(session);
  }
  return false;
}

/**
 * 节点状态用颜色区分：
 * 已完成 = 灰色，进行中 = 绿色，未完成 = 琥珀色。
 * 「未开放」只是还不能点，颜色仍属未完成，用虚线边框区分。
 */
function stepStatus(step, current) {
  if (step.done) return 'done';
  if (step === current) return 'current';
  return 'pending';
}

function stepCell(step, current, session) {
  const status = stepStatus(step, current);
  const open = stepOpen(step, session);
  const hint = status === 'done' ? '已完成'
    : status === 'current' ? '进行中'
      : open ? '待填写' : '未完成';
  const cls = `pill-step ${status}${open ? '' : ' locked'}`;
  const body = `<b>${esc(step.label)}</b><small>${hint}</small>`;
  if (!open) return `<div class="${cls}">${body}</div>`;
  return `<button type="button" class="${cls}" data-step="${step.key}">${body}</button>`;
}

function plannedCompletion(session) {
  const params = session?.formulaParams;
  if (!session?.createdAt || !params) return null;
  const hours = Number.isFinite(params.T)
    ? params.T
    : calculateT(Number(params.V), Number(params.C), Number(params.S_hs), Number(params.S_ls));
  if (!Number.isFinite(hours)) return null;
  return dateAfterHours(session.createdAt, hours);
}

function homeView() {
  const session = state.session;
  const vessel = state.vessel || {};
  const steps = progressSteps();
  const current = steps.find((step) => !step.done);
  const names = session?.keyNodes?.names || [];
  const times = session?.keyNodes?.times || [];
  const nodeIndex = session?.fuelSystem ? names.findIndex((_, index) => !nodeDone(index, session)) : -1;
  const nodeAt = session && nodeIndex >= 0 ? dateAfterHours(session.createdAt, times[nodeIndex] || 0) : null;
  const completion = plannedCompletion(session);
  const minutes = nodeAt ? Math.ceil((nodeAt.getTime() - Date.now()) / 60000) : null;
  const notice = nodeIndex >= 0 && minutes !== null && minutes <= 30;
  const nodeName = nodeIndex >= 0 ? names[nodeIndex] : '';
  return `
    <h1 class="page-title">海船入江换油安全评估与动态监测系统</h1>
    <p class="subtitle">Ship Fuel Changeover Safety Assessment System (SFC-SAS)</p>
    <section class="board">
      <div class="board-top">
        <div class="vessel-plain">
          <b>${esc(vessel.shipName || '未填写船名')}</b>
          <span>${esc(vessel.shipType || '未填写船型')} · IMO ${esc(vessel.imoNumber || '未填写')} · ${esc(vessel.engineModel || '未填写主机')}</span>
          <em>${esc(homeRiskText())}</em>
          <button type="button" class="text-btn" data-action="vessel-card">查看船舶资料</button>
        </div>
        <div class="stats">
          <div><span>当前节点</span><b>${session ? esc(current?.label || '全部完成') : '—'}</b></div>
          <div><span>计划完成时间</span><b>${completion ? esc(formatDateTimeShort(completion)) : '—'}</b></div>
          <div><span>已进行</span><b>${session ? `${elapsedHours(session.createdAt)} 小时` : '—'}</b></div>
          ${session ? '<button type="button" class="text-btn" data-action="open-flow">查看流程详情</button>' : ''}
        </div>
      </div>
      ${notice ? `<div class="notice"><span>${minutes <= 0 ? `已到${esc(nodeName)}，请填写设备检查` : `还有 ${minutes} 分钟到${esc(nodeName)}`}</span><button type="button" class="btn" data-open="node/${nodeIndex}" data-edit="1">去填写</button></div>` : ''}
      <div class="step-grid">
        ${steps.map((step) => stepCell(step, current, session)).join('')}
      </div>
      ${session ? '' : '<div class="mask"><div>未开始换油流程</div><button class="btn" type="button" data-action="start">开始</button></div>'}
    </section>
    <div class="pair">
      <div class="panel">
        <b>拍照扫描<span class="tag-web">网页仅演示</span></b>
        <span>网页没有相机和识别能力，只能展示固定样张。真正的合格证识别请在安卓 App 上操作。</span>
        <button type="button" class="btn" data-open="certificate">查看说明</button>
      </div>
      <div class="panel">
        <b>历史记录</b>
        ${state.history.length ? state.history.map((item) => {
          const saved = state.savedSheets?.[item.id];
          const upload = saved?.uploadStatus === 'uploaded' ? ' · 已上传' : saved?.uploadStatus === 'pending' ? ' · 未上传' : '';
          return `<button type="button" class="text-btn" data-history="${esc(item.id)}">${esc(formatDateTimeShort(item.startedAt || item.completedAt))}　${esc(formatTime(item.t))}${esc(upload)}</button>`;
        }).join('') : '<span class="muted">暂无已归档流程</span>'}
      </div>
    </div>
  `;
}

function settingsView() {
  const count = state.history.length;
  const hasVessel = !!(state.vessel && Object.values(state.vessel).some((value) => String(value || '').trim()));
  const hasEquipment = (state.equipment || []).some((item) =>
    [item.spec, item.setpoint, item.status, item.lastService, item.remark].some((value) => String(value || '').trim()));
  const hasData = count > 0 || hasVessel || hasEquipment || !!state.session;
  return `
    <h1 class="page-title">设置</h1>
    <div class="settings-grid">
      <section class="card">
        <h2>船舶资料</h2>
        <button class="list-row" data-open="vessel"><span>船舶基础信息</span><span class="chev">›</span></button>
        <button class="list-row" data-open="equipment"><span>设备配置</span><span class="chev">›</span></button>
      </section>
      <section class="card">
        <h2>拍照扫描</h2>
        <button class="list-row" data-open="certificate"><span>拍照扫描<span class="tag-web">网页仅演示</span></span><span class="chev">›</span></button>
      </section>
      <section class="card">
        <h2>关于</h2>
        <button class="list-row" data-action="guide"><span>了解本应用</span><span class="chev">›</span></button>
        <div class="list-row"><span>应用版本</span><span>1.0.2</span></div>
        <button class="list-row" data-action="about"><span>关于本应用</span><span class="chev">›</span></button>
      </section>
      <section class="card">
        <h2>数据管理</h2>
        <button class="list-row" data-action="clear-history" ${count ? '' : 'disabled'}><span class="${count ? 'danger' : ''}">清除全部历史记录</span><span>${count ? `${count} 条` : '暂无'}</span></button>
        <button class="list-row" data-action="clear-all" ${hasData ? '' : 'disabled'}><span class="${hasData ? 'danger' : ''}">清除所有数据</span><span>${hasData ? '' : '暂无'}</span></button>
      </section>
    </div>
  `;
}

/** 设备配置：设定值、状态、检修和备注，可留空。 */
function equipmentView() {
  const locked = ctx.readOnly;
  const rows = state.equipment || [];
  return `
    ${header('设备配置')}
    <p class="lede">填写本船已有设备的正常参数和当前状态。没有的设备留空。这些资料可以留到下一航次。</p>
    <p class="lede">准备阶段安全评估：<b class="${preparationSafety() === '严重' ? 'danger' : ''}">${esc(preparationSafety())}</b>（已填设备全部正常为正常，出现异常为严重）</p>
    <form class="card" data-form="equipment">
      ${rows.map((row) => `
        <div class="equipment-row">
          <div class="equipment-name">${esc(row.name)}</div>
          <div class="choice">
            ${['正常', '异常'].map((status) => `<button type="button" class="${row.status === status ? 'on' : ''}" data-equip-status="${esc(row.id)}" data-value="${status}" ${locked ? 'disabled' : ''}>${status}</button>`).join('')}
          </div>
          <div class="grid fields">
            <label>型号/规格<input name="spec-${esc(row.id)}" value="${esc(row.spec)}" ${locked ? 'disabled' : ''} /></label>
            <label>${row.unit ? `设定值（${esc(row.unit)}）` : '设定值'}<input name="setpoint-${esc(row.id)}" value="${esc(row.setpoint)}" ${locked ? 'disabled' : ''} /></label>
            <label>最近检修<input name="service-${esc(row.id)}" value="${esc(row.lastService)}" ${locked ? 'disabled' : ''} /></label>
            <label>备注<input name="remark-${esc(row.id)}" value="${esc(row.remark)}" ${locked ? 'disabled' : ''} /></label>
          </div>
        </div>
      `).join('')}
      <button class="btn" type="submit" ${locked ? 'disabled' : ''}>保存</button>
    </form>
  `;
}

function stackView(top) {
  if (top.route === 'vessel') return vesselView();
  if (top.route === 'equipment') return equipmentView();
  if (top.route === 'time') return timeView();
  if (top.route === 'nodes') return nodesView();
  if (top.route === 'system') return systemView();
  if (top.route === 'certificate') return certificateView();
  if (top.route === 'flow') return flowView();
  if (top.route === 'sheet') return sheetView();
  if (top.route === 'risk') return riskView();
  if (String(top.route).startsWith('node/')) return inspectView();
  return homeView();
}

function vesselView() {
  const vessel = state.vessel || {};
  const locked = ctx.readOnly ? 'disabled' : '';
  return `
    ${header('船舶基础信息')}
    <p class="lede">记录编号、航次和船舶静态资料可留到下一航次再改。带 * 的项目在开始换油前必须填写。</p>
    <form class="card grid fields" data-form="vessel">
      ${VESSEL_FIELDS.map(([key, label, unit, options]) => {
        const required = VESSEL_REQUIRED.includes(key) ? 'required' : '';
        const value = vessel[key] || '';
        if (options) {
          return `<label>${esc(label)}<select name="${key}" ${locked}>
            <option value="">未选择</option>
            ${options.map((option) => `<option value="${esc(option)}" ${value === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}
          </select></label>`;
        }
        return `<label>${esc(label)}${unit ? `（${esc(unit)}）` : ''}${VESSEL_REQUIRED.includes(key) ? ' *' : ''}<input name="${key}" value="${esc(value)}" ${locked} ${required} /></label>`;
      }).join('')}
      <div><button class="btn" type="submit" ${locked}>保存</button></div>
    </form>
  `;
}

function timeView() {
  const session = ctx.session;
  if (!ctx.readOnly && !vesselReady()) return `${header('新填报记录')}<div class="card"><h2>船舶信息未完善</h2><p>开始换油前需要先填写船舶基础信息。</p><button class="btn" type="button" data-open="vessel">去填写</button></div>`;
  if (!session && ctx.readOnly) return `${header('查看填报记录')}<p>这条历史没有完整流程内容。</p>`;
  const params = session?.formulaParams || { V: '', C: '', S_hs: '', S_ls: '' };
  const t = calculateT(Number(params.V), Number(params.C), Number(params.S_hs), Number(params.S_ls));
  const locked = ctx.readOnly ? 'disabled' : '';
  return `
    ${header(ctx.readOnly ? '查看填报记录' : '新填报记录')}
    <div class="split">
    <form class="card grid fields" data-form="time">
      <label>系统内高硫油总量 V（t）<input name="V" inputmode="decimal" value="${esc(params.V)}" ${locked} required /></label>
      <label>燃油消耗率 C（t/h）<input name="C" inputmode="decimal" value="${esc(params.C)}" ${locked} required /></label>
      <label>原高硫油硫含量 S高硫（%）<input name="S_hs" inputmode="decimal" value="${esc(params.S_hs)}" ${locked} required /></label>
      <label>新低硫油硫含量 S低硫（%）<input name="S_ls" inputmode="decimal" value="${esc(params.S_ls)}" ${locked} required /></label>
      <div><button class="btn" type="submit" ${locked}>${ctx.edit ? '保存' : '计算并继续'}</button></div>
    </form>
    <section class="card"><h2>理论时间</h2><div class="stat">${Number.isFinite(t) ? formatTime(t) : '—'}</div><p class="note">限值固定为 0.10%。这个数不会从合格证照片里读取。</p></section>
    </div>
  `;
}

function nodeConfig() {
  if (state.nodeDraft) return state.nodeDraft;
  if (ctx.session?.keyNodes) return ctx.session.keyNodes;
  return { count: 6, names: namesFor(6), times: defaultTimes(6, ctx.session?.formulaParams?.T) };
}

/** 提交节点设置时的校验：时间不能倒退。 */
function nodeTimesValid(times) {
  return times.every((time) => Number.isFinite(time) && time >= 0)
    && times.every((time, index) => index === 0 || time >= times[index - 1]);
}

function nodesView() {
  if (!ctx.session?.formulaParams) return `${header('新增填报记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成换油时间设置。</p></div>`;
  const config = nodeConfig();
  const locked = ctx.readOnly;
  const ordered = nodeTimesValid(config.times);
  return `
    ${header(ctx.readOnly ? '历史关键节点设置' : '新增填报记录')}
    <p class="lede">前 3 个节点固定为换油前 / 换油中 / 换油后，之后按需添加进江安全节点。节点时间以小时计，后一个不能早于前一个。</p>
    <form class="card node-form" data-form="nodes">
      <div class="node-list">
        ${config.names.map((name, index) => {
          const isLast = index === config.names.length - 1;
          return `
          <div class="node-row${isLast && !locked ? ' has-add' : ''}">
            <div class="node-index">${index + 1}</div>
            <div class="node-name">${esc(name)}</div>
            <input class="node-time" name="time-${index}" inputmode="decimal" value="${esc(config.times[index] ?? '')}" ${locked ? 'disabled' : ''} />
            <span class="node-unit">h</span>
            ${isLast && !locked
              ? `<button type="button" class="node-add-inline" data-node-add="1" ${config.count >= MAX_NODES ? 'disabled' : ''} title="${config.count >= MAX_NODES ? `已到上限 ${MAX_NODES} 个节点` : '添加进江节点'}" aria-label="添加进江节点">＋</button>`
              : ''}
          </div>`;
        }).join('')}
        ${locked ? '' : `<p class="node-hint">点最后一个节点右侧的＋可以再加一个进江节点，最多 ${MAX_NODES} 个。</p>`}
      </div>
      ${ordered ? '' : '<p class="note danger">节点时间需依次递增，请检查设置。</p>'}
      <div class="node-actions">
        <button class="btn" type="submit" ${locked || !ordered ? 'disabled' : ''}>${ctx.edit ? '保存' : '继续'}</button>
      </div>
    </form>
  `;
}

function fuelChecklist() {
  if (state.fuelDraft) return state.fuelDraft;
  return ctx.session?.fuelSystem?.checklist || {};
}

function systemView() {
  if (!ctx.session?.keyNodes) return `${header('新增填报记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成关键节点设置。</p></div>`;
  const checklist = fuelChecklist();
  const locked = ctx.readOnly;
  return `
    ${header(locked ? '历史燃油系统设置' : '新增填报记录')}
    <form class="card" data-form="system">
      ${FUEL_QUESTIONS.map(([key, label]) => `
        <div style="margin-bottom:16px">
          <div>${label}</div>
          <div class="choice">
            ${['是', '否'].map((option) => {
              const on = checklist[key] === (option === '是');
              return `<button type="button" class="${on ? 'on' : ''}" data-fuel="${key}" data-value="${option}" ${locked ? 'disabled' : ''}>${option}</button>`;
            }).join('')}
          </div>
        </div>
      `).join('')}
      <button class="btn" type="submit" ${locked ? 'disabled' : ''}>${ctx.edit ? '保存' : '继续'}</button>
    </form>
  `;
}

function inspectView() {
  const session = ctx.session;
  if (!session?.fuelSystem) return `${header('设备检查记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成燃油系统类型设置。</p></div>`;
  const index = Number(String(state.stack[state.stack.length - 1].route).split('/')[1]);
  const names = session.keyNodes.names;
  if (!Number.isInteger(index) || index < 0 || index >= names.length) return `${header('设备检查记录')}<div class="card"><p>没有这个节点。</p></div>`;
  if (!ctx.readOnly && index > firstOpenNode(session)) {
    const previous = names[index - 1];
    return `${header('设备检查记录')}<div class="card"><h2>请按顺序填写</h2><p>请先完成“${esc(previous)}”节点的检查填写。</p></div>`;
  }
  const name = names[index];
  const inspection = session.inspections?.[name] || blankInspection();
  const locked = ctx.readOnly || !!session.inspectionCompletedAt?.[name];
  const stage = session.stageRecords?.[name] || {};
  const items = checksFor(index);
  const groups = [];
  items.forEach((item) => {
    const last = groups[groups.length - 1];
    if (!last || last.equipment !== item.equipment) groups.push({ equipment: item.equipment, items: [item] });
    else last.items.push(item);
  });
  const photo = session.bdnPhoto || '';
  const photoBlock = photo.startsWith('data:')
    ? `<img class="preview" alt="BDN" src="${photo}" />`
    : photo ? '<div class="drop">已保存 BDN 燃油照片</div>' : '<div class="drop">还没有照片</div>';
  const complete = inspectionComplete(inspection, !!photo, index);
  const assessment = complete ? riskOf(inspection, name, session) : null;
  // 硫含量判定：只看 BDN 识别到的硫含量，其余检测项不参与
  const sulfurCheck = judgeSulfur(photo ? DEMO_BDN_FIELDS : []);
  const sulfurClass = sulfurCheck.verdict === '合格' ? 'ok'
    : sulfurCheck.verdict === '不合格' ? 'bad' : 'warn';
  const sulfurBlock = `<div class="sulfur-card ${sulfurClass}">
      <div class="sulfur-title">硫含量合规判定</div>
      <div class="sulfur-verdict">${
        photo ? (sulfurCheck.verdict === '未找到' ? '未扫描到相关数据' : `硫含量${sulfurCheck.verdict}`) : '未扫描到相关数据'
      }</div>
      <div class="sulfur-detail">${
        photo ? describeSulfur(sulfurCheck) : `还没有识别到硫含量。拍摄 BDN 燃油信息照片后自动判定，限值 ≤${SULFUR_LIMIT}。`
      }</div>
      ${sulfurCheck.verdict === '不合格'
        ? '<div class="sulfur-alert">按文档要求，BDN 不满足要求时本节点风险按否决处理，请上报船长。</div>'
        : ''}
    </div>`;
  return `
    ${header(ctx.readOnly ? '历史设备检查记录' : '设备检查记录')}
    <p class="lede">${esc(name)} · 第 ${index + 1} / ${names.length} 个节点 · 节点时间 ${esc(formatTime(session.keyNodes.times[index] || 0))}</p>
    <section class="card" style="margin-bottom:16px">
      <h2>BDN 燃油照片</h2>
      <p>全程只留一张。拍过之后，后面的节点不用再拍。</p>
      ${photoBlock}
      ${locked ? '' : '<div class="row" style="margin-top:12px"><label style="margin:0">选择照片<input type="file" accept="image/*" data-file="bdn" /></label></div>'}
      ${sulfurBlock}
    </section>
    <form class="grid" data-form="inspect" data-node="${index}">
      ${groups.map((group) => `<section class="card"><h2>${esc(group.equipment)}</h2>${group.items.map((item) => checkControl(item, inspection, locked)).join('')}</section>`).join('')}
      <section class="card">
        <h2>阶段记录</h2>
        <div class="label-line">数据来源</div>
        <div class="choice">${DATA_SOURCES.map((source) => `<button type="button" class="${stage.dataSource === source ? 'on' : ''}" data-source="${esc(source)}" ${locked ? 'disabled' : ''}>${esc(source)}</button>`).join('')}</div>
        ${stage.dataSource === '缺失' ? '<p class="note">缺失数据不能按正常处理，本节点低风险会升为中风险。</p>' : ''}
        <label style="margin-top:16px">本阶段事件
          <textarea name="events" rows="3" ${locked ? 'disabled' : ''} placeholder="换油、阀门、滤器、报警、故障和处置">${esc(stage.events || '')}</textarea>
        </label>
        ${assessment ? `
          <div class="risk-box">
            <div class="risk-box-label">本阶段风险等级</div>
            <div class="risk-box-rank ${assessment.rank}">${esc(assessment.label)} · ${esc(assessment.safety)}</div>
            <div class="risk-box-label">可能的危险</div>
            <p>${esc(assessment.hazard)}</p>
            <div class="risk-box-label">预防或处置</div>
            <p>${esc(assessment.measure)}</p>
            <p class="note">上一节点故障：${esc(assessment.previousFault)} · 风险${esc(assessment.closed)}</p>
          </div>
        ` : '<p class="note">完成本节点检查后，系统给出风险等级。</p>'}
      </section>
      <div><button class="btn" type="submit" ${locked ? 'disabled' : ''}>${locked ? '已提交' : '提交'}</button></div>
    </form>
  `;
}

function checkControl(item, inspection, locked) {
  const disabled = locked ? 'disabled' : '';
  // 偏差项：只填实测值，正常值从设备配置带入且只读，结论由公式算
  if (item.deviation) {
    const spec = DEVIATION_SPECS[item.key];
    const value = inspection.numericValues?.[item.key] || '';
    const reference = resolveReference(inspection, item.key);
    const result = computeDeviation(item.key, value, reference);
    const missingRef = !reference;
    const verdict = result
      ? `<div class="dev-verdict ${result.deviated ? 'bad' : 'ok'}">${
          result.deviated ? '偏离' : '正常'
        } · 偏差 ${result.percent > 0 ? '+' : ''}${result.percent.toFixed(1)}%（容许 ±${result.tolerancePercent}%）</div>`
      : missingRef
        ? `<div class="dev-verdict warn">正常值未配置，无法判定。请到「设置 → 设备配置」填写设定值。</div>`
        : '<div class="dev-hint">填写实测值后自动判定</div>';
    return `<div class="dev-row">
      <div class="dev-cell">
        <div class="dev-label">${esc(spec?.measuredLabel || '实测值')}</div>
        <div class="dev-input"><input name="num-${item.key}" inputmode="decimal" value="${esc(value)}" placeholder="请输入" ${disabled} /><span>${esc(item.unit || '')}</span></div>
      </div>
      <div class="dev-cell">
        <div class="dev-label">${esc(spec?.referenceLabel || '正常值')} <span class="dev-lock">只读</span></div>
        <div class="dev-input readonly"><span class="dev-ref">${missingRef ? '未配置' : esc(reference)}</span>${
          missingRef ? '' : `<span>${esc(item.unit || '')}</span>`
        }</div>
      </div>
    </div>${verdict}`;
  }
  if (item.numeric) {
    const value = inspection.numericValues?.[item.key] || '';
    const choice = inspection.choiceValues?.[item.key] || '';
    return `<label>${esc(item.item)}（${item.unit}）<input name="num-${item.key}" value="${esc(value)}" ${disabled} />
      <div class="choice">${['正常', '偏离'].map((option) => `<button type="button" class="${choice === option ? 'on' : ''}" data-choice="${item.key}" data-value="${option}" ${disabled}>${option}</button>`).join('')}</div>
    </label>`;
  }
  const choice = inspection.choiceValues?.[item.key] || '';
  return `<div style="margin-bottom:14px"><div>${esc(item.item)}</div><div class="choice">${item.options.map((option) => `<button type="button" class="${choice === option ? 'on' : ''}" data-choice="${item.key}" data-value="${option}" ${disabled}>${option}</button>`).join('')}</div></div>`;
}

/**
 * 平台能力表。Web 端没有相机和 OCR，只有演示样张；
 * 这些差异必须在页面上写清楚，不能让访客误以为网页也能识别。
 */
const PLATFORM_CAPABILITIES = [
  ['拍摄合格证', '相机直接拍摄', '没有相机权限'],
  ['从相册选图', '打开系统相册', '不支持'],
  ['文字识别（OCR）', '设备端 ML Kit 离线识别', '不支持'],
  ['检测结果', '按表格列位真实抽取', '固定样张，与照片无关'],
  ['写入换油记录', '识别结果可用于复盘', '不写入，不参与公式'],
];

function certificateView() {
  const hasDemo = !!state.certificateImage;
  const fields = hasDemo ? DEMO_FIELDS : [];
  const status = state.scanning
    ? '正在展示样张结果…'
    : (fields.length ? '下面是固定样张的 22 项结果，与所选照片无关。' : '还没有演示结果。');

  return `
    ${header('拍照扫描')}
    <div class="notice-platform">
      <b>网页版没有识别能力</b>
      <span>本站是静态展示页，没有相机权限，也没有 OCR 引擎，因此<u>无法真正识别合格证</u>。下面展示的是固定样张，用来演示安卓版的界面和字段结构。</span>
    </div>

    <div class="section-label">平台能力对照</div>
    <div class="cap-table">
      <div class="cap-row cap-head">
        <span>功能</span><span>安卓 App</span><span>网页演示</span>
      </div>
      ${PLATFORM_CAPABILITIES.map(([name, android, web]) => `
        <div class="cap-row">
          <span>${esc(name)}</span>
          <span class="cap-yes">${esc(android)}</span>
          <span class="${web === '不支持' ? 'cap-no' : 'cap-warn'}">${esc(web)}</span>
        </div>
      `).join('')}
    </div>

    <div class="split" style="margin-top:18px">
      <section class="card">
        <h2>演示样张</h2>
        <p>下面是内置的茂名合格证样张，已默认载入，用来预览安卓版识别出的字段结构。</p>
        ${hasDemo ? `<img class="preview" alt="内置合格证样张" src="${state.certificateImage}" />` : '<div class="drop">还没有加载样张</div>'}
        <div class="row" style="margin-top:12px">
          <button class="btn" type="button" data-demo="load" ${state.scanning ? 'disabled' : ''}>重新载入样张</button>
          <button class="btn ghost" type="button" data-demo="clear">清除</button>
        </div>
        <p class="note">要真正识别合格证，请在安卓手机上使用「船舶换油助手」App，用相机拍摄或从相册选图。</p>
        <p class="note" id="scan-status">${esc(status)}</p>
      </section>

      <section class="paper">
        <h2>检测结果</h2>
        <div class="note">安卓版会抽出「分析项目」和「检测结果」两列；这里显示的是固定样张。</div>
        ${fields.length ? `
          <table class="sheet"><tbody>
            ${fields.map((field) => `<tr><td>${esc(field.name)}</td><td>${esc(field.value)}</td></tr>`).join('')}
          </tbody></table>
        ` : '<p>加载样张后，这里列出它的 22 项分析项目和检测结果。</p>'}
      </section>
    </div>
  `;
}

function flowView() {
  const session = ctx.session;
  if (!session) return `${header(ctx.readOnly ? '历史换油记录' : '换油流程详情')}<div class="card"><p>没有可查看的流程。</p></div>`;
  const risk = currentRisk(session);
  const names = session.keyNodes?.names || [];
  const times = session.keyNodes?.times || [];
  const expectedAt = session.formulaParams ? dateAfterHours(session.createdAt, session.formulaParams.T) : null;
  const setup = [
    ['formula', '换油时间设置', 'time', !!session.formulaParams, !!session || ctx.readOnly],
    ['keyNodes', '关键节点设置', 'nodes', !!session.keyNodes, !!session.formulaParams || ctx.readOnly],
    ['fuelSystem', '燃油系统类型设置', 'system', !!session.fuelSystem, !!session.keyNodes || ctx.readOnly],
  ];
  return `
    ${header(ctx.readOnly ? '历史换油记录' : '换油流程详情', !ctx.readOnly)}
    <div class="summary">
      <div class="list-row"><span class="row-main">换油开始时间<small>${esc(formatDateTimeShort(session.createdAt))}</small></span></div>
      <div class="list-row"><span class="row-main">预计换油时间<small>${session.formulaParams ? `${esc(formatTime(session.formulaParams.T))}　${esc(formatDateTimeShort(expectedAt))}` : '-'}</small></span></div>
      <div class="list-row"><span class="row-main">${ctx.readOnly ? '换油时长' : '当前已进行时长'}<small>${ctx.readOnly ? esc(formatTime(((new Date(state.history.find((item) => item.id === ctx.historyId)?.completedAt || session.createdAt)) - new Date(session.createdAt)) / 3600000)) : `${elapsedHours(session.createdAt)} 小时`}</small></span></div>
    </div>
    <div class="section-label">流程记录</div>
    <button class="list-row" data-open="sheet" ${ctx.historyId ? `data-history-keep="${esc(ctx.historyId)}"` : ''}>
      <span class="row-main">查看并保存记录表<small>保存到本机后自动上传，燃油信息暂不列入</small></span>
    </button>
    <div class="section-label">风险评估</div>
    <button class="list-row" data-open="risk" ${ctx.historyId ? `data-history-keep="${esc(ctx.historyId)}"` : ''}>
      <span class="row-main">${ctx.readOnly ? '历史风险因素' : '当前风险因素'}<small>${hasInspection(session) ? `${esc(risk.label)} · ${risk.factors.length} 项风险因素` : '填写检查结果后显示'}</small></span>
    </button>
    <div class="section-label">流程设置</div>
    <div class="stack">
      ${setup.map(([key, label, route, done, accessible]) => `<button class="list-row" data-setup="${key}" data-route="${route}" ${accessible ? '' : 'disabled'}><span>${label}</span><span>${done ? '已完成' : accessible ? '填写' : '未开放'}</span></button>`).join('')}
    </div>
    <div class="section-label">关键时间节点</div>
    ${names.length ? `<div class="stack">${names.map((name, index) => {
      const done = nodeDone(index, session);
      const current = !done && index === firstOpenNode(session);
      const accessible = ctx.readOnly || (session.fuelSystem && index <= firstOpenNode(session));
      const at = session.inspectionCompletedAt?.[name];
      const scheduled = dateAfterHours(session.createdAt, times[index] || 0);
      const nodeState = done ? 'done' : accessible ? 'current' : 'pending';
      const stateLabel = done ? '已完成' : accessible ? '进行中' : '未完成';
      return `<button class="list-row node-row-${nodeState}" data-node="${index}" ${accessible ? '' : 'disabled'}>
        <span class="row-main">
          <span class="node-title">${esc(name)}</span>
          <span class="node-state ${nodeState}">${stateLabel}</span>
          <small>节点时间 +${esc(formatTime(times[index] || 0))} · 计划 ${esc(formatDateTimeShort(scheduled))}</small>
          <small>${at ? `提交时间 ${esc(formatDateTimeShort(at))}` : accessible ? '等待填写' : '完成前一节点后开放'}</small>
        </span>
        <span class="chev">›</span>
      </button>`;
    }).join('')}</div>` : '<p class="muted">完成关键节点设置后显示</p>'}
  `;
}

function recordId(session) {
  return session?.createdAt || '';
}

function sheetRecord() {
  const session = ctx.session;
  if (!session) return null;
  const id = ctx.historyId || recordId(session);
  const archived = state.history.find((item) => item.id === id);
  return {
    id,
    saved: state.savedSheets?.[id] || null,
    completedAt: archived?.completedAt,
    sheet: buildProcessSheet(session, state.vessel, archived?.completedAt, state.savedSheets?.[id]?.savedAt),
  };
}

function inspectionText(item, inspection) {
  if (!inspection) return '未记录';
  const choice = String(inspection.choiceValues?.[item.key] || '').trim();
  const numeric = String(inspection.numericValues?.[item.key] || '').trim();
  if (numeric && choice) return `${numeric}${item.unit ? ` ${item.unit}` : ''}，${choice}`;
  if (numeric) return `${numeric}${item.unit ? ` ${item.unit}` : ''}`;
  if (choice) return choice;
  return '未记录';
}

function buildProcessSheet(session, vessel, completedAt, savedAt) {
  const params = session.formulaParams || {};
  const names = session.keyNodes?.names || [];
  const times = session.keyNodes?.times || [];
  const nodeRows = names.length ? names.map((name, index) => {
    const submittedAt = session.inspectionCompletedAt?.[name];
    const planned = dateAfterHours(session.createdAt, times[index] || 0);
    return [name, `${formatDateTimeShort(planned)}（+${formatTime(times[index] || 0)}）`, submittedAt ? formatDateTimeShort(submittedAt) : '未记录'];
  }) : [['未记录', '未记录', '未记录']];
  const equipmentRows = (state.equipment || [])
    .filter((item) => [item.spec, item.setpoint, item.status, item.lastService, item.remark].some((value) => String(value || '').trim()))
    .map((item) => [
      item.name,
      String(item.setpoint || '').trim() ? `${item.setpoint}${item.unit ? ` ${item.unit}` : ''}` : '未记录',
      item.status || '未记录',
      [item.spec, item.lastService, item.remark].filter((value) => String(value || '').trim()).join('；') || '未记录',
    ]);
  const blocks = [
    {
      title: '船舶资料',
      fields: VESSEL_FIELDS.map(([key, label, unit]) => ({
        label: unit ? `${label}（${unit}）` : label,
        value: String(vessel?.[key] || '').trim() || '未记录',
      })),
    },
    {
      title: '换油计划',
      fields: [
        ['高硫油总量', Number.isFinite(params.V) ? `${params.V} t` : '未记录'],
        ['燃油消耗率', Number.isFinite(params.C) ? `${params.C} t/h` : '未记录'],
        ['高硫油硫含量', Number.isFinite(params.S_hs) ? `${params.S_hs} %` : '未记录'],
        ['低硫油硫含量', Number.isFinite(params.S_ls) ? `${params.S_ls} %` : '未记录'],
        ['理论换油时间', Number.isFinite(params.T) ? formatTime(params.T) : '未记录'],
        ['换油开始时间', formatDateTimeShort(session.createdAt)],
        [completedAt ? '归档时间' : '导出时状态', completedAt ? formatDateTimeShort(completedAt) : '进行中'],
      ].map(([label, value]) => ({ label, value })),
      tables: [{ columns: ['节点', '计划时间', '提交时间'], rows: nodeRows }],
    },
    {
      title: '燃油系统',
      fields: [{ label: '准备阶段安全评估', value: preparationSafety() }],
      tables: [
        {
          title: '设备配置',
          columns: ['设备', '设定值', '状态', '备注'],
          rows: equipmentRows.length ? equipmentRows : [['未记录', '未记录', '未记录', '未记录']],
        },
        {
          title: '燃油系统自动化清单',
          columns: ['项目', '记录'],
          rows: FUEL_QUESTIONS.map(([key, label]) => {
            const answer = session.fuelSystem?.checklist?.[key];
            return [label, answer === true ? '是' : answer === false ? '否' : '未记录'];
          }),
        },
      ],
    },
  ];
  names.forEach((name, index) => {
    const planned = dateAfterHours(session.createdAt, times[index] || 0);
    const submittedAt = session.inspectionCompletedAt?.[name];
    const stage = session.stageRecords?.[name] || {};
    const inspection = session.inspections?.[name];
    // 与本地一致：检查项填完整才生成风险等级，未填完的不按正常处理
    const risk = inspection && inspectionComplete(inspection, !!session.bdnPhoto, index)
      ? riskOf(inspection, name, session)
      : null;
    const factorRows = !risk
      ? [['未记录', '未记录', '未记录', '未记录']]
      : risk.factors.length
        ? risk.factors.map((factor) => [factor.equipment, factor.title, factor.detail, factor.advice || '未记录'])
        : [['—', '未发现风险因素', '—', '继续按计划监视。']];
    blocks.push({
      title: name,
      note: `计划时间 ${formatDateTimeShort(planned)} · 提交时间 ${submittedAt ? formatDateTimeShort(submittedAt) : '未记录'}`,
      fields: [
        { label: '数据来源', value: stage.dataSource || '未记录' },
        { label: '上个节点故障', value: risk?.previousFault || (index === 0 ? '无' : '未记录') },
        { label: '阶段事件', value: String(stage.events || '').trim() || '未记录' },
        { label: '风险等级', value: risk ? risk.label : '未记录' },
        { label: '安全评价', value: risk ? risk.safety : '未记录' },
        { label: '可能的危险', value: risk ? risk.hazard : '未记录' },
        { label: '预防或处置', value: risk ? risk.measure : '未记录' },
        { label: '风险闭环', value: risk ? risk.closed : '未记录' },
      ],
      tables: [
        {
          title: risk ? `本阶段风险因素（${risk.factors.length} 项）` : '本阶段风险因素',
          columns: ['设备', '风险因素', '记录', '处置建议'],
          rows: factorRows,
        },
        {
          title: '本阶段设备检查记录',
          columns: ['设备', '检查项目', '记录'],
          rows: checksFor(index).map((item) => [item.equipment, item.item, inspectionText(item, inspection)]),
        },
      ],
    });
  });
  if (!names.length) blocks.push({ title: '节点检查记录', note: '尚未设置关键节点。' });
  return {
    title: '船舶换油流程记录',
    status: completedAt ? '已归档' : '进行中',
    exportedAt: formatDateTimeShort(savedAt || new Date().toISOString()),
    startedAt: formatDateTimeShort(session.createdAt),
    blocks,
  };
}

function sheetTable(table) {
  if (!table) return '';
  const caption = table.title ? `<p class="record-meta">${esc(table.title)}</p>` : '';
  return `${caption}<table class="record-table"><thead><tr>${table.columns.map((column) => `<th>${esc(column)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function sheetView() {
  const current = sheetRecord();
  if (!current) return `${header('换油流程记录')}<div class="card"><p>没有可查看的流程。</p></div>`;
  const saved = current.saved;
  const note = saved
    ? `这份记录已保存为「${saved.fileName}」，不会再次生成。${saved.uploadStatus === 'uploaded' ? '文件已上传。' : '文件尚未上传，网络恢复后会自动补传。'}`
    : '下面是即将保存的记录表。燃油信息暂不列入。每条记录只保存一次，保存后下载到本机，并按当前网络标记上传状态。';
  const label = saved?.uploadStatus === 'uploaded' ? '已保存并上传' : saved ? '已保存，未上传' : '保存并上传';
  return `
    ${header('换油流程记录')}
    <p class="lede">${esc(note)}</p>
    <section class="paper record">
      <h2>${esc(current.sheet.title)}</h2>
      <p class="record-meta">状态 ${esc(current.sheet.status)} · 开始于 ${esc(current.sheet.startedAt)} · 导出时间 ${esc(current.sheet.exportedAt)}</p>
      ${current.sheet.blocks.map((block) => `<h3>${esc(block.title)}</h3>${block.note ? `<p class="record-meta">${esc(block.note)}</p>` : ''}${block.fields ? `<table class="record-table"><tbody>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</tbody></table>` : ''}${(block.tables || []).map(sheetTable).join('')}`).join('')}
      <p class="record-meta">本表只收录已填写的换油过程记录。燃油信息暂不列入。</p>
    </section>
    <div class="sheet-actions"><button type="button" class="btn" data-action="save-sheet" ${saved ? 'disabled' : ''}>${label}</button></div>
  `;
}

function sheetFileName(sheet) {
  const ship = String(state.vessel?.shipName || '船舶').replace(/[\\/:*?"<>|]+/g, '') || '船舶';
  const stamp = String(sheet.exportedAt || '').replace(/[:\s-]/g, '');
  return `换油记录-${ship}-${stamp}.html`;
}

function downloadSheet(sheet, fileName) {
  const tables = (block) => (block.tables || []).map((table) => `${table.title ? `<p>${esc(table.title)}</p>` : ''}<table><tr>${table.columns.map((column) => `<th>${esc(column)}</th>`).join('')}</tr>${table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</table>`).join('');
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(sheet.title)}</title></head><body><h1>${esc(sheet.title)}</h1><p>状态 ${esc(sheet.status)} · 开始于 ${esc(sheet.startedAt)}</p>${sheet.blocks.map((block) => `<h2>${esc(block.title)}</h2>${block.note ? `<p>${esc(block.note)}</p>` : ''}${block.fields ? `<table>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</table>` : ''}${tables(block)}`).join('')}<p>燃油信息暂不列入。</p></body></html>`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function saveProcessSheet() {
  const current = sheetRecord();
  if (!current || current.saved) return;
  const fileName = sheetFileName(current.sheet);
  downloadSheet(current.sheet, fileName);
  const uploaded = navigator.onLine;
  state.savedSheets = state.savedSheets || {};
  state.savedSheets[current.id] = {
    fileName,
    savedAt: new Date().toISOString(),
    uploadStatus: uploaded ? 'uploaded' : 'pending',
  };
  save();
  showDialog({
    title: uploaded ? '已保存并上传' : '已保存，未上传',
    message: uploaded
      ? `记录表已下载到本机：${fileName}，并已标记为已上传。`
      : `记录表已下载到本机：${fileName}。当前网络不可用，本次记录已标记为未上传。`,
    buttons: [{ text: '知道了', action: 'close' }],
  });
}

function riskView() {
  const session = ctx.session;
  if (!session) return `${header(ctx.readOnly ? '历史风险评估' : '当前风险因素')}<p>没有可查看的检查结果。</p>`;
  const names = session.keyNodes?.names || [];
  // 取最近完成的一个节点，草稿不算
  const latestIndex = names.reduce(
    (found, nodeName, nodeIndex) => (session.inspectionCompletedAt?.[nodeName] ? nodeIndex : found),
    -1,
  );
  const index = ctx.readOnly ? (Number.isInteger(state.riskNode) ? state.riskNode : names.length - 1) : latestIndex;
  const name = names[index] || '';
  const inspection = name ? session.inspections?.[name] : null;
  const risk = inspection ? riskOf(inspection, name, session) : null;
  const recordedAt = name ? session.inspectionCompletedAt?.[name] : null;
  return `
    ${header(ctx.readOnly ? '历史风险评估' : '当前风险因素')}
    ${ctx.readOnly ? `<div class="chips">${names.map((nodeName, nodeIndex) => `<button type="button" class="${nodeIndex === index ? 'on' : ''}" data-risk-node="${nodeIndex}">${esc(nodeName)}</button>`).join('')}</div>` : ''}
    ${risk ? `
      <section class="risk-hero ${risk.rank}">
        <h2>${esc(risk.label)}</h2>
        <p>安全评价：${esc(risk.safety)} · 风险${esc(risk.closed)} · R = ${risk.score.toFixed(2)}</p>
        <p>${esc(name)} 的检查结果记录了 ${risk.factors.length} 项风险因素。</p>
        ${recordedAt ? `<p class="note">最近更新 ${esc(formatDateTimeShort(recordedAt))}</p>` : ''}
      </section>
      <div class="section-label">当前风险因素（${risk.factors.length} 项）</div>
      ${risk.factors.length ? `<div class="factor-list">${risk.factors.map((factor) => `
        <div class="factor">
          <div class="factor-equipment">${esc(factor.equipment)}</div>
          <div class="factor-title">${esc(factor.title)}</div>
          <div class="factor-detail">${esc(factor.detail)}</div>
          ${factor.advice ? `<div class="factor-advice">${esc(factor.advice)}</div>` : ''}
        </div>
      `).join('')}</div>` : '<div class="card"><p>本节点各项检查结果均未触发异常条件。</p></div>'}
      <div class="section-label">危险与处置</div>
      <section class="card">
        <h3>可能的危险</h3>
        <p>${esc(risk.hazard)}</p>
        <h3>预防或处置</h3>
        <p>${esc(risk.measure)}</p>
      </section>
    ` : `
      <section class="card">
        <h2>${inspection ? '风险等级待生成' : '暂无风险结果'}</h2>
        <p>${inspection ? '完成本节点检查后，系统给出风险等级。' : '完成任一关键节点的检查填写后，当前风险因素将在此更新。'}</p>
      </section>
    `}
  `;
}

function tryOpenStep(key) {
  const session = state.session;
  if (key === 'vessel') {
    openPage('vessel');
    return;
  }
  if (!session) return;
  if (key === 'formula') {
    openPage('time', { edit: true });
    return;
  }
  if (key === 'keyNodes') {
    if (!session.formulaParams) {
      showDialog({ title: '暂时无法进入', message: '请先完成换油时间设置。', buttons: [{ text: '知道了', ghost: true, action: 'close' }] });
      return;
    }
    openPage('nodes', { edit: true });
    return;
  }
  if (key === 'fuelSystem') {
    if (!session.keyNodes) {
      showDialog({ title: '暂时无法进入', message: '请先完成关键节点设置。', buttons: [{ text: '知道了', ghost: true, action: 'close' }] });
      return;
    }
    openPage('system', { edit: true });
    return;
  }
  const index = Number(String(key).slice(5));
  if (!session.fuelSystem) {
    showDialog({ title: '请按顺序填写', message: '请先完成燃油系统类型设置。', buttons: [{ text: '知道了', ghost: true, action: 'close' }] });
    return;
  }
  if (index > firstOpenNode(session)) {
    const previous = session.keyNodes.names[index - 1];
    showDialog({ title: '请按顺序填写', message: `请先完成“${previous}”节点的检查填写。`, buttons: [{ text: '知道了', ghost: true, action: 'close' }] });
    return;
  }
  openPage(`node/${index}`, { edit: true });
}

function startFlow() {
  if (!vesselReady()) {
    showDialog({
      title: '船舶信息未完善',
      message: '开始换油流程前，需要先完善船舶信息。是否立即前往填写？',
      buttons: [
        { text: '取消', ghost: true, action: 'close' },
        { text: '确定', action: 'open-vessel' },
      ],
    });
    return;
  }
  state.session = null;
  state.nodeDraft = null;
  state.fuelDraft = null;
  localStorage.removeItem(KEY + ':bdn');
  save();
  openPage('time');
}


/**
 * 加载内置演示样张。网页端刻意不提供真机拍摄/识别入口，
 * 只用固定样张展现安卓版的字段结构，避免让人误以为网页能识别。
 */
function loadDemoCertificate() {
  state.certificateImage = DEMO_CERT;
  state.certificateFields = DEMO_FIELDS;
  state.scanMessage = '下面是固定样张的 22 项结果，与所选照片无关。';
  save();
  render();
}

function clearDemoCertificate() {
  state.certificateImage = '';
  state.certificateFields = [];
  state.scanMessage = '';
  save();
  render();
}

function bind() {
  app.querySelectorAll('[data-tab]').forEach((node) => {
    node.addEventListener('click', () => showTab(node.dataset.tab));
  });
  app.querySelectorAll('[data-open]').forEach((node) => {
    node.addEventListener('click', () => openPage(node.dataset.open, {
      edit: node.dataset.edit === '1',
      historyId: node.dataset.historyKeep || null,
    }));
  });
  app.querySelectorAll('[data-step]').forEach((node) => {
    node.addEventListener('click', () => tryOpenStep(node.dataset.step));
  });
  app.querySelectorAll('[data-history]').forEach((node) => {
    node.addEventListener('click', () => openPage('flow', { historyId: node.dataset.history }));
  });
  app.querySelectorAll('[data-setup]').forEach((node) => {
    node.addEventListener('click', () => {
      if (node.disabled) return;
      openPage(node.dataset.route, ctx.readOnly ? { historyId: ctx.historyId } : { edit: true });
    });
  });
  app.querySelectorAll('[data-node]').forEach((node) => {
    node.addEventListener('click', () => {
      if (node.disabled) return;
      openPage(`node/${node.dataset.node}`, ctx.readOnly ? { historyId: ctx.historyId } : { edit: true });
    });
  });
  app.querySelectorAll('[data-risk-node]').forEach((node) => {
    node.addEventListener('click', () => {
      state.riskNode = Number(node.dataset.riskNode);
      render();
    });
  });
  app.querySelectorAll('[data-dialog]').forEach((node) => {
    node.addEventListener('click', () => runDialog(Number(node.dataset.dialog)));
  });
  app.querySelector('[data-action="back"]')?.addEventListener('click', back);
  app.querySelector('[data-action="save-sheet"]')?.addEventListener('click', saveProcessSheet);
  app.querySelector('[data-action="start"]')?.addEventListener('click', startFlow);
  app.querySelector('[data-action="vessel-card"]')?.addEventListener('click', () => {
    if (hasInspection()) openPage('risk');
    else openPage('vessel');
  });
  app.querySelector('[data-action="open-flow"]')?.addEventListener('click', () => {
    if (state.session) openPage('flow');
  });
  app.querySelector('[data-action="guide"]')?.addEventListener('click', () => {
    showDialog({
      title: '了解本应用',
      message: [
        '1. 记录航次、船舶静态资料和燃油系统设备配置，这些资料可以留给下一航次再改。',
        '2. 按航行计划设置关键节点：换油前、换油中、换油后，以及进江安全节点。节点不少于 6 个，可在换油后之后直接添加。',
        '3. 每个节点记录设备参数、数据来源和本阶段事件。缺失数据不能按正常处理。',
        '4. 上一节点的故障还没解决时，本节点按高风险提示，并给出处置方向。',
        '5. 每个节点提交后自动生成风险等级、可能的危险和预防措施。',
        '6. 到理论结束时间后进入历史记录，记录表按阶段保留风险因素和检查记录，供船员和船公司复盘。',
      ].join('\n'),
      buttons: [{ text: '知道了', action: 'close' }],
    });
  });
  app.querySelector('[data-action="about"]')?.addEventListener('click', () => {
    showDialog({
      title: '关于船舶换油助手',
      message: '面向船员的低硫油换油作业辅助工具，提供理论计算、流程引导与记录归档。',
      buttons: [{ text: '知道了', action: 'close' }],
    });
  });
  app.querySelector('[data-action="clear-history"]')?.addEventListener('click', () => {
    if (!state.history.length) return;
    showDialog({
      title: '清除全部历史记录',
      message: `将删除本机保存的 ${state.history.length} 条换油记录，此操作不可撤销。`,
      buttons: [
        { text: '取消', ghost: true, action: 'close' },
        { text: '确认清除', danger: true, action: 'clear-history' },
      ],
    });
  });
  app.querySelector('[data-action="clear-all"]')?.addEventListener('click', () => {
    showDialog({
      title: '清除所有数据',
      message: '将删除船舶基础信息、设备配置、进行中的换油流程及其照片，以及全部换油历史记录。此操作不可撤销。',
      buttons: [
        { text: '取消', ghost: true, action: 'close' },
        { text: '确认清除', danger: true, action: 'clear-all' },
      ],
    });
  });
  app.querySelector('[data-action="flow-menu"]')?.addEventListener('click', () => {
    showDialog({
      title: '流程菜单',
      message: '全部关键节点提交后可结束并归档流程。',
      buttons: [
        { text: '结束流程', action: 'archive' },
        { text: '取消当前流程', danger: true, action: 'cancel-flow' },
        { text: '关闭', ghost: true, action: 'close' },
      ],
    });
  });
  app.querySelector('[data-demo="load"]')?.addEventListener('click', loadDemoCertificate);
  app.querySelector('[data-demo="clear"]')?.addEventListener('click', clearDemoCertificate);
  app.querySelector('[data-form="vessel"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    state.vessel = Object.fromEntries(new FormData(event.target).entries());
    save();
    back();
  });
  app.querySelector('[data-form="equipment"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const data = Object.fromEntries(new FormData(event.target).entries());
    state.equipment = (state.equipment || blankEquipment()).map((row) => ({
      ...row,
      spec: String(data[`spec-${row.id}`] ?? row.spec ?? '').trim(),
      setpoint: String(data[`setpoint-${row.id}`] ?? row.setpoint ?? '').trim(),
      lastService: String(data[`service-${row.id}`] ?? row.lastService ?? '').trim(),
      remark: String(data[`remark-${row.id}`] ?? row.remark ?? '').trim(),
    }));
    save();
    showDialog({ title: '已保存', message: '设备配置已保存到本机，可留到下一航次再改。', buttons: [{ text: '知道了', action: 'close' }] });
  });
  app.querySelectorAll('[data-equip-status]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const id = node.dataset.equipStatus;
      const value = node.dataset.value;
      state.equipment = (state.equipment || blankEquipment()).map((row) => (
        row.id === id ? { ...row, status: row.status === value ? '' : value } : row
      ));
      // 先记住输入框里已填但还没保存的内容，避免重绘丢数据
      const form = app.querySelector('[data-form="equipment"]');
      if (form) {
        const data = Object.fromEntries(new FormData(form).entries());
        state.equipment = state.equipment.map((row) => ({
          ...row,
          spec: String(data[`spec-${row.id}`] ?? row.spec ?? '').trim(),
          setpoint: String(data[`setpoint-${row.id}`] ?? row.setpoint ?? '').trim(),
          lastService: String(data[`service-${row.id}`] ?? row.lastService ?? '').trim(),
          remark: String(data[`remark-${row.id}`] ?? row.remark ?? '').trim(),
        }));
      }
      save();
      render();
    });
  });
  app.querySelector('[data-form="time"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const data = Object.fromEntries(new FormData(event.target).entries());
    const V = Number(data.V);
    const C = Number(data.C);
    const S_hs = Number(data.S_hs);
    const S_ls = Number(data.S_ls);
    const T = calculateT(V, C, S_hs, S_ls);
    if (![V, C, S_hs, S_ls, T].every((value) => Number.isFinite(value) && value > 0)) {
      showDialog({ title: '无法计算', message: '请填写大于 0 的 V、C、硫含量。低硫油硫含量还要低于 0.10%。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    if (!state.session) {
      const now = new Date().toISOString();
      state.session = { createdAt: now, updatedAt: now, inspections: {}, inspectionCompletedAt: {}, bdnPhoto: '' };
    }
    state.session.formulaParams = { V, C, S_hs, S_ls, T };
    save();
    advance('nodes');
  });
  /**
   * 从节点表单读回当前编辑内容，供增减节点重新渲染时保留已填时间。
   */
  const readNodeDraft = () => {
    const form = app.querySelector('[data-form="nodes"]');
    const config = nodeConfig();
    if (!form) return { count: config.count, names: namesFor(config.count), times: [...config.times] };
    const times = config.names.map((_, index) => {
      const field = form.querySelector(`[name="time-${index}"]`);
      const value = field ? Number(field.value) : Number.NaN;
      return Number.isFinite(value) ? value : (config.times[index] ?? 0);
    });
    return { count: config.count, names: namesFor(config.count), times };
  };

  app.querySelector('[data-node-add]')?.addEventListener('click', (event) => {
    if (ctx.readOnly || event.currentTarget.disabled) return;
    const draft = readNodeDraft();
    if (draft.count >= MAX_NODES) return;
    const count = draft.count + 1;
    const next = defaultTimes(count, ctx.session.formulaParams.T);
    state.nodeDraft = {
      count,
      names: namesFor(count),
      // 新节点继承最后一个节点的时间，不打断已填的顺序
      times: Array.from({ length: count }, (_, index) => (
        index < draft.count ? draft.times[index] : draft.times[draft.count - 1] ?? next[index]
      )),
    };
    render();
  });

  app.querySelector('[data-form="nodes"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const draft = readNodeDraft();
    const count = Math.min(MAX_NODES, Math.max(MIN_NODES, draft.count));
    const names = namesFor(count);
    const times = draft.times.slice(0, count);
    if (times.some((time) => !Number.isFinite(time) || time < 0)) {
      showDialog({ title: '时间不正确', message: '每个节点都要填写不小于 0 的小时数。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    if (!times.every((time, index) => index === 0 || time >= times[index - 1])) {
      showDialog({ title: '时间不正确', message: '后一个节点的时间不能早于前一个。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    const kept = {};
    names.forEach((name) => {
      if (state.session.inspections?.[name]) kept[name] = state.session.inspections[name];
    });
    state.session.keyNodes = { count, names, times };
    state.session.inspections = kept;
    state.nodeDraft = null;
    save();
    advance('system');
  });
  app.querySelectorAll('[data-fuel]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const checklist = { ...fuelChecklist() };
      checklist[node.dataset.fuel] = node.dataset.value === '是';
      state.fuelDraft = checklist;
      render();
    });
  });
  app.querySelector('[data-form="system"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const checklist = fuelChecklist();
    if (FUEL_QUESTIONS.some(([key]) => checklist[key] === undefined)) {
      showDialog({ title: '还有项目没回答', message: '六项都要回答。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    const yesCount = FUEL_QUESTIONS.filter(([key]) => checklist[key]).length;
    state.session.fuelSystem = { checklist, d1: 1 + yesCount * 0.05 };
    state.fuelDraft = null;
    save();
    const next = firstOpenNode(state.session);
    advance(next >= state.session.keyNodes.names.length ? 'flow' : `node/${next}`);
  });
  app.querySelector('[data-file="bdn"]')?.addEventListener('change', (event) => {
    readFile(event.target.files[0], (url) => {
      state.session.bdnPhoto = url;
      save();
      render();
    });
  });
  /** 把检查表单里的数值和阶段事件写回会话。 */
  function captureInspectForm(index) {
    const form = app.querySelector('[data-form="inspect"]');
    const name = state.session.keyNodes.names[index];
    if (!form) return name;
    let inspection = state.session.inspections[name] || blankInspection();
    checksFor(index).filter((item) => item.numeric).forEach((item) => {
      const input = form.querySelector(`[name="num-${item.key}"]`);
      if (input) inspection.numericValues[item.key] = input.value.trim();
    });
    // 偏差项由公式定结论，写入 flags 供风险计算使用
    inspection = applyDerivedFlags(inspection);
    state.session.inspections[name] = inspection;
    const events = form.querySelector('[name="events"]');
    state.session.stageRecords = state.session.stageRecords || {};
    state.session.stageRecords[name] = {
      ...(state.session.stageRecords[name] || {}),
      ...(events ? { events: events.value } : {}),
    };
    return name;
  }

  app.querySelectorAll('[data-source]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const index = Number(app.querySelector('[data-form="inspect"]').dataset.node);
      const name = captureInspectForm(index);
      state.session.stageRecords = state.session.stageRecords || {};
      const current = state.session.stageRecords[name] || {};
      state.session.stageRecords[name] = {
        ...current,
        dataSource: current.dataSource === node.dataset.source ? undefined : node.dataset.source,
      };
      save();
      render();
    });
  });

  app.querySelectorAll('[data-choice]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const index = Number(app.querySelector('[data-form="inspect"]').dataset.node);
      const name = captureInspectForm(index);
      if (state.session.inspectionCompletedAt?.[name]) return;
      const item = CHECKS.find((check) => check.key === node.dataset.choice);
      const current = state.session.inspections[name] || blankInspection();
      if (!item) return;
      if (item.numeric) {
        state.session.inspections[name] = {
          ...current,
          choiceValues: { ...current.choiceValues, [item.key]: node.dataset.value },
          flags: { ...current.flags, [item.key]: node.dataset.value === '偏离' },
        };
      } else {
        state.session.inspections[name] = applyChoice(current, item, node.dataset.value);
      }
      save();
      render();
    });
  });
  app.querySelector('[data-form="inspect"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const index = Number(event.target.dataset.node);
    const name = state.session.keyNodes.names[index];
    if (state.session.inspectionCompletedAt?.[name]) return;
    captureInspectForm(index);
    let inspection = state.session.inspections[name] || blankInspection();
    // 偏差项缺正常值就没有判定依据，不能按正常放过去
    const unresolved = checksFor(index)
      .filter((item) => item.deviation)
      .filter(
        (item) =>
          String(inspection.numericValues[item.key] || '').trim() !== ''
          && !resolveReference(inspection, item.key),
      );
    if (unresolved.length > 0) {
      showDialog({
        title: '正常值未配置',
        message: `以下项缺少正常值，无法判定是否偏离：${unresolved
          .map((item) => DEVIATION_SPECS[item.key]?.measuredLabel || item.key)
          .join('、')}。请先到「设置 → 设备配置」填写对应设定值。`,
        buttons: [
          { text: '取消', ghost: true, action: 'close' },
          { text: '去设备配置', action: 'open-equipment' },
        ],
      });
      return;
    }
    save();
    if (!inspectionComplete(inspection, !!state.session.bdnPhoto, index)) {
      showDialog({ title: '检查项目未完成', message: '请先留下 BDN 照片，并填完本节点的每一项。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    showDialog({
      title: '确认提交？',
      message: '提交后当前节点的设备检查记录将不能修改。',
      nodeIndex: index,
      buttons: [
        { text: '取消', ghost: true, action: 'close' },
        { text: '确认提交', action: 'submit-node' },
      ],
    });
  });
}

function runDialog(index) {
  const dialog = state.dialog;
  const button = dialog?.buttons?.[index];
  if (!button) return;
  if (button.action === 'close') {
    closeDialog();
    return;
  }
  if (button.action === 'open-vessel') {
    state.dialog = null;
    openPage('vessel');
    return;
  }
  if (button.action === 'open-equipment') {
    state.dialog = null;
    openPage('equipment');
    return;
  }
  if (button.action === 'clear-history') {
    state.history = [];
    state.savedSheets = {};
    state.dialog = null;
    save();
    render();
    return;
  }
  if (button.action === 'clear-all') {
    localStorage.removeItem(KEY);
    localStorage.removeItem(KEY + ':cert');
    localStorage.removeItem(KEY + ':bdn');
    state = seed();
    hydrate();
    save();
    render();
    return;
  }
  if (button.action === 'archive') {
    if (!allNodesComplete()) {
      showDialog({ title: '还不能结束', message: '全部关键节点提交后才能结束并归档。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    showDialog({
      title: '结束并归档流程？',
      message: '结束后当前流程将移入首页历史记录，不能再继续填写或修改。',
      buttons: [
        { text: '取消', ghost: true, action: 'close' },
        { text: '结束流程', action: 'archive-now' },
      ],
    });
    return;
  }
  if (button.action === 'archive-now') {
    commitArchive();
    state.stack = [];
    state.tab = 'home';
    state.dialog = null;
    save();
    render();
    return;
  }
  if (button.action === 'cancel-flow') {
    showDialog({
      title: '取消当前流程？',
      message: '取消后当前流程填写进度将被删除，且无法恢复。',
      buttons: [
        { text: '继续流程', ghost: true, action: 'close' },
        { text: '确认取消', danger: true, action: 'cancel-now' },
      ],
    });
    return;
  }
  if (button.action === 'cancel-now') {
    state.session = null;
    state.nodeDraft = null;
    state.fuelDraft = null;
    localStorage.removeItem(KEY + ':bdn');
    state.stack = [];
    state.tab = 'home';
    state.dialog = null;
    save();
    render();
    return;
  }
  if (button.action === 'submit-node') {
    const nodeIndex = dialog.nodeIndex;
    const name = state.session.keyNodes.names[nodeIndex];
    state.session.inspectionCompletedAt[name] = new Date().toISOString();
    save();
    showDialog({
      title: '提交成功',
      message: '当前节点的设备检查记录已提交，提交后不能修改。',
      buttons: [{ text: '返回', action: 'back' }],
    });
    return;
  }
  if (button.action === 'back') {
    back();
  }
}


state = load();
hydrate();
if (state.demoFresh) {
  delete state.demoFresh;
  save();
}
render();
