const KEY = 'fuel-web-showcase-v5';
const S_LIMIT = 0.1;
const MIN_NODES = 6;
const MAX_NODES = 12;
const NODE_TIME_MAX = 72;

/**
 * [key, 标签, 单位, 选项, 控件类型] 与本地船舶资料页保持一致。
 * 控件类型用浏览器原生时间输入：datetime-local=年月日时分，month=年月，date=年月日。
 * 留空表示普通文本框。
 */
const VESSEL_FIELDS = [
  ['recordNo', '记录编号（船名+年月日）'],
  ['voyageRoute', '航次终点'],
  ['ecaEntryPlan', '计划进入控制区时间', '', null, 'datetime-local'],
  ['plannedChangeover', '计划换油开始/完成时间', '', null, 'datetime-local'],
  ['changeoverLocation', '换油地点/水域'],
  ['recorder', '记录人职务', '', ['轮机长', '大管轮', '二管轮', '三管轮', '其他']],
  ['shipName', '船名'],
  ['imoNumber', 'IMO 号'],
  ['shipType', '船型'],
  ['buildYear', '建造年份', '', null, 'month'],
  ['grossTonnage', '总吨', 'GT'],
  ['deadweight', '载重吨', 't'],
  ['shipLength', '船长', 'm'],
  ['shipBreadth', '船宽', 'm'],
  ['shipDepth', '型深', 'm'],
  ['draftBow', '艏吃水', 'm'],
  ['draftStern', '艉吃水', 'm'],
  ['draft', '平均吃水', 'm'],
  ['engineModel', '主机型号'],
  ['engineForm', '主机型式', '', ['二冲程低速', '四冲程中速']],
  ['nominalPower', '主机额定功率', 'kW'],
  ['minStableRpm', '当前主机最低稳定转速', 'r/min'],
  ['maxContinuousPower', '当前主机最大持续功率', 'kW'],
  ['fuelSystemStructure', '燃油系统结构', '', ['单管', '双管', '其他']],
  ['changeoverControl', '转换控制方式', '', ['手动', '自动', '半自动']],
  ['remarks', '特殊说明/既往故障'],
];

/** 开始换油前必须填写的字段。 */
const VESSEL_REQUIRED = [
  'shipName', 'imoNumber', 'shipType', 'buildYear', 'grossTonnage',
  'deadweight', 'shipLength', 'shipBreadth', 'shipDepth', 'draftBow', 'draft',
  'engineModel', 'nominalPower', 'minStableRpm', 'maxContinuousPower',
];

/**
 * 燃油系统与主机设备清单。
 * [id, 设备名, 单位, 设定值字段名, 设定值是否标 *, 自动化能力问题, 清单键]
 *
 * 原来「燃油系统类别」页上的六问合并到设备配置。
 * 能对应到具体设备的问题挂在该设备行上；对应不上的两项见 EXTRA_FUEL_QUESTIONS，
 * 统一列在页面末尾。设备数量与原来保持一致，不新增。
 */
const EQUIPMENT_TEMPLATE = [
  ['settling', 'FO沉淀柜', '', '', false, '', ''],
  ['purifier', 'FO分油机', '', '', false, '', ''],
  ['service-tank', 'FO日用柜', '℃', '出口温度', true, '', ''],
  ['strainer', '粗滤器', 'MPa', '压差', true, '', ''],
  ['supply-pump', '燃油供给泵', 'MPa', '出口压力', true, '', ''],
  ['circ-pump', '燃油循环泵', 'MPa', '出口压力', true, '', ''],
  ['heater', '燃油加热器', '℃', '出口温度', true, '', ''],
  ['cooler', '燃油冷却器', '℃', '出口温度', true, '', ''],
  ['fine-filter', '细滤器', 'MPa', '压差', true, '', ''],
  ['viscosity', '黏度控制器', 'cSt', '黏度', false, '是否有燃油黏度控制', 'viscosityControl'],
  ['piping', '供回油管路', '', '', false, '', ''],
  ['valve', '三通阀', '℃', '切换温度', true, '是否有自动燃油转换控制系统', 'autoChangeover'],
  ['sensor', '温度/压力/黏度传感器', '', '', false, '是否有燃油压力监测', 'pressureMonitor'],
  ['engine-speed', '主机转速参考', 'rpm', '额定转速', true, '', ''],
  ['engine-pump', '主机高压油泵', 'MPa', '出口压力', true, '', ''],
  ['injector', '喷油器', '', '', false, '', ''],
  ['hp-pipe', '主机功率', 'kW', '额定功率', false, '', ''],
  ['alarm', '主机报警与监控', '', '', false, '是否有远程报警', 'remoteAlarm'],
];

/** 阶段记录的数据来源，缺失数据不能按正常处理。 */
const DATA_SOURCES = ['自动采集', '仪表实测', '人工记录', '估算', '缺失'];

/**
 * 自动化能力清单。
 * 能对应到具体设备的问题（答案取自「本船是否有该设备」），
 * 没有对应设备的问题单独在设备配置页末尾询问。
 */
const EXTRA_FUEL_QUESTIONS = [
  ['autoTempControl', '是否有自动温控'],
];

const FUEL_QUESTIONS = [
  ...EQUIPMENT_TEMPLATE
    .filter(([, , , , , question, key]) => question && key)
    .map(([, name, , , , question, key]) => [key, question, name]),
  ...EXTRA_FUEL_QUESTIONS.map(([key, label]) => [key, label, '']),
];

const CHECKS = [
  { key: 'b2', equipment: '沉淀柜', item: '是否有大量沉淀', options: ['无', '有'] },
  { key: 'a2', equipment: '分油机', item: '是否堵塞或跑油', options: ['正常', '故障'] },
  { key: 'a3', equipment: '日用柜', item: '出口温度', unit: '℃', numeric: true, deviation: true },
  { key: 'a20', equipment: '三通阀', item: '温度（是否在合适温度下操作）', unit: '℃', numeric: true, deviation: true },
  { key: 'a21', equipment: '三通阀', item: '转换速度', options: ['缓慢', '一般', '较快'] },
  { key: 'a4', equipment: '滤器', item: '是否堵塞（压差过高）', options: ['正常', '堵塞'] },
  { key: 'a10', equipment: '供应泵', item: '压力', unit: 'MPa', numeric: true, deviation: true },
  { key: 'a11', equipment: '循环泵', item: '压力', unit: 'MPa', numeric: true, deviation: true },
  { key: 'a22', equipment: '加热器', item: '操作（是否停止加热）', options: ['是', '否'] },
  { key: 'a12', equipment: '加热器', item: '温度（输入参数，温度或黏度）', unit: '℃', numeric: true, deviation: true },
  { key: 'a5', equipment: '精滤器', item: '是否堵塞', options: ['是', '否'] },
  { key: 'a6', equipment: '高压泵', item: '是否故障', options: ['正常', '异常'] },
  { key: 'a7', equipment: '主机', item: '排气温度（即使一缸有问题也要记录）', options: ['正常', '不正常'] },
  { key: 'a8', equipment: '主机', item: '实际转速（浮动超过5%为异常）', options: ['正常', '异常'] },
  { key: 'a9', equipment: '主机', item: '负荷（浮动超过5%为异常）', options: ['正常', '异常'] },
  { key: 'a19', equipment: '传感器', item: '温度/压力/黏度/压差是否报警', options: ['正常', '报警'] },
];

/** 按设备配置筛选本船需要检查的项目。 */
function checksFor(session = (typeof state !== 'undefined' ? state.session : null)) {
  const checklist = session?.fuelSystem?.checklist;
  const valveVisible = checklist?.autoChangeover === false;
  const heaterVisible = checklist?.autoTempControl !== true;
  return CHECKS.filter((item) => {
    if ((item.key === 'a20' || item.key === 'a21') && !valveVisible) return false;
    if ((item.key === 'a12' || item.key === 'a22') && !heaterVisible) return false;
    return true;
  });
}

const app = document.getElementById('app');
let state;
const WEB_DATA_API = (typeof window !== 'undefined' && window.FUEL_WEB_DATA_API)
  || 'http://182.92.89.180:3000/api/web-data';
let serverSyncReady = false;
let serverSaveTimer = null;
let serverSyncInFlight = false;
let serverSyncQueued = false;

/** 把本地旧存档或服务器数据统一升级成当前结构。 */
function normalizeLoadedState(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return seed();
  parsed.tab = parsed.tab === 'settings' ? 'settings' : 'home';
  parsed.stack = Array.isArray(parsed.stack) ? parsed.stack : [];
  parsed.dialog = null;
  parsed.savedSheets = parsed.savedSheets && typeof parsed.savedSheets === 'object' ? parsed.savedSheets : {};
  parsed.extraQuestions = parsed.extraQuestions && typeof parsed.extraQuestions === 'object'
    ? parsed.extraQuestions
    : {};
  // 设备清单以当前模板为准，只把用户填过的值覆盖上去，
  // 这样模板新增的设备或改过的名称/单位能出现在已保存的会话里。
  // 名称、单位、设定值字段名属于模板定义，不能让旧存档覆盖。
  const savedEquip = Array.isArray(parsed.equipment) ? parsed.equipment : [];
  const savedById = new Map(savedEquip.map((row) => [row.id, row]));
  parsed.equipment = blankEquipment().map((row) => {
    const saved = savedById.get(row.id);
    if (!saved) return row;
    return {
      ...row,
      installed: saved.installed !== false,
      spec: String(saved.spec ?? '').trim(),
      setpoint: String(saved.setpoint ?? '').trim(),
      temperatureSetpoint: String(saved.temperatureSetpoint ?? '').trim(),
      pressureSetpoint: String(saved.pressureSetpoint ?? '').trim(),
      viscositySetpoint: String(saved.viscositySetpoint ?? '').trim(),
      status: saved.status === '正常' ? '正常' : '异常',
      lastService: String(saved.lastService ?? '').trim(),
      remark: String(saved.remark ?? '').trim(),
    };
  });
  if (parsed.vessel && typeof parsed.vessel === 'object') {
    const vessel = { ...parsed.vessel };
    if (!vessel.shipLength && !vessel.shipBreadth && !vessel.shipDepth && vessel.dimensions) {
      const parts = String(vessel.dimensions)
        .split(/[\/×xX,，\s]+/)
        .map((part) => part.trim())
        .filter(Boolean);
      vessel.shipLength = parts[0] || '';
      vessel.shipBreadth = parts[1] || '';
      vessel.shipDepth = parts[2] || '';
    }
    if (vessel.engineForm === '其他') vessel.engineForm = '';
    delete vessel.dimensions;
    delete vessel.asternResponseTime;
    parsed.vessel = vessel;
  }
  // 三通阀改由“是否有自动燃油转换控制系统”控制；旧版本单独存的
  // autoChangeover / autoSwitchBack 答案一次性迁移到三通阀的 installed。
  {
    const hasChangeover = typeof parsed.extraQuestions.autoChangeover === 'boolean';
    const hasSwitchBack = typeof parsed.extraQuestions.autoSwitchBack === 'boolean';
    const valve = parsed.equipment.find((row) => row.id === 'valve');
    if (valve && hasChangeover) valve.installed = parsed.extraQuestions.autoChangeover === true;
    else if (valve && hasSwitchBack) valve.installed = parsed.extraQuestions.autoSwitchBack === true;
    if (hasChangeover || hasSwitchBack) {
      delete parsed.extraQuestions.autoChangeover;
      delete parsed.extraQuestions.autoSwitchBack;
    }
  }
  // 旧版本（含预置演示数据）一律丢弃，回到空白初始状态
  if (parsed.demoVersion !== 6) return seed();
  // 旧版本主机实际转速是数值项，改成“正常/异常”选项时按 ±5% 推导。
  const migrateSessionInspections = (session) => {
    if (!session || typeof session !== 'object' || !session.inspections
      || typeof session.inspections !== 'object') return;
    Object.keys(session.inspections).forEach((name) => {
      session.inspections[name] = migrateInspectionA8(session.inspections[name]);
    });
  };
  migrateSessionInspections(parsed.session);
  if (Array.isArray(parsed.history)) {
    parsed.history.forEach((record) => migrateSessionInspections(record?.session));
  }
  return parsed;
}

/** 旧版本的主机实际转速是数值项，改成“正常/异常”选项时按 ±5% 推导。 */
function migrateInspectionA8(inspection) {
  if (!inspection || typeof inspection !== 'object') return inspection;
  const choiceValues = { ...(inspection.choiceValues || {}) };
  const flags = { ...(inspection.flags || {}) };
  const choice = String(choiceValues.a8 || '').trim();
  if (choice === '正常' || choice === '异常') {
    flags.a8 = choice === '异常';
  } else {
    const actual = parseNumericInput(inspection.numericValues?.a8);
    const reference = parseNumericInput(inspection.referenceValues?.a8);
    if (actual !== null && reference !== null && reference > 0) {
      const abnormal = Math.abs(actual - reference) / reference * 100 - 5 > 1e-9;
      choiceValues.a8 = abnormal ? '异常' : '正常';
      flags.a8 = abnormal;
    }
  }
  return { ...inspection, choiceValues, flags };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizeLoadedState(JSON.parse(raw));
  } catch { /* empty store */ }
  return seed();
}

/** 生成可持久化的状态；服务器版本包含 BDN 照片，本地版本单独存照片。 */
function snapshotState(includeBdn = false) {
  const bdn = state.session?.bdnPhoto || '';
  const session = state.session ? { ...state.session, bdnPhoto: includeBdn ? bdn : '' } : null;
  const { dialog, nodeDraft, fuelDraft, riskNode, missingTouched, ...rest } = state;
  return {
    ...rest,
    session,
    dialog: null,
  };
}

function writeLocalState() {
  const bdn = state.session?.bdnPhoto || '';
  localStorage.setItem(KEY, JSON.stringify(snapshotState(false)));
  if (bdn) localStorage.setItem(KEY + ':bdn', bdn);
  else localStorage.removeItem(KEY + ':bdn');
  // 合格证扫描入口已移除：顺手清掉旧版本留下的样张缓存，避免继续占用配额。
  localStorage.removeItem(KEY + ':cert');
}

function save() {
  writeLocalState();
  scheduleServerSave();
}

function hydrate() {
  if (state.session) {
    state.session.bdnPhoto = localStorage.getItem(KEY + ':bdn') || state.session.bdnPhoto || '';
  }
}

/** 判断浏览器里是否已经有值得迁移到服务器的旧数据。 */
function hasMeaningfulLocalData() {
  if (state.session || (state.history?.length ?? 0) > 0) return true;
  if (Object.keys(state.savedSheets || {}).length > 0) return true;
  if (Object.values(state.vessel || {}).some((value) => String(value ?? '').trim())) return true;
  if (Object.values(state.extraQuestions || {}).some((value) => value === true)) return true;
  return (state.equipment || []).some((item) =>
    item.installed === false
    || item.status === '正常'
    || [item.spec, item.setpoint, item.temperatureSetpoint, item.pressureSetpoint, item.viscositySetpoint, item.lastService, item.remark]
      .some((value) => String(value ?? '').trim() !== ''));
}

function canSyncWithServer() {
  return typeof window !== 'undefined' && typeof window.fetch === 'function';
}

/** 页面改动后延迟提交，连续操作只保留最后一次；服务器只存这一份数据。 */
function scheduleServerSave(delay = 600) {
  if (!serverSyncReady || !canSyncWithServer()) return;
  if (serverSaveTimer) clearTimeout(serverSaveTimer);
  serverSaveTimer = setTimeout(() => {
    serverSaveTimer = null;
    void pushServerState();
  }, delay);
}

async function pushServerState() {
  if (!serverSyncReady || !canSyncWithServer()) return;
  if (serverSyncInFlight) {
    serverSyncQueued = true;
    return;
  }
  serverSyncInFlight = true;
  try {
    const response = await window.fetch(WEB_DATA_API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshotState(true)),
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    console.warn('[web-data] save failed', error);
    if (serverSyncReady) scheduleServerSave(3000);
  } finally {
    serverSyncInFlight = false;
    if (serverSyncQueued) {
      serverSyncQueued = false;
      scheduleServerSave(0);
    }
  }
}

async function fetchServerState() {
  if (!canSyncWithServer()) return { found: false };
  let controller = null;
  let timeout = null;
  if (typeof AbortController === 'function') {
    controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), 5000);
  }
  try {
    const response = await window.fetch(WEB_DATA_API, {
      method: 'GET',
      cache: 'no-store',
      signal: controller?.signal,
    });
    if (response.status === 204 || response.status === 404) return { found: false };
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    return { found: true, data };
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

async function boot() {
  state = load();
  hydrate();
  if (!canSyncWithServer()) {
    render();
    return;
  }
  if (app) {
    app.innerHTML = '<div class="frame"><section class="card"><p>正在读取服务器数据…</p></section></div>';
  }
  let loadedRemote = false;
  try {
    const remote = await fetchServerState();
    if (remote.found) {
      state = normalizeLoadedState(remote.data);
      writeLocalState();
      loadedRemote = true;
    }
  } catch (error) {
    console.warn('[web-data] load failed', error);
  }
  serverSyncReady = true;
  render();
  // 服务器还没有数据时，把当前浏览器里的旧数据补上去。
  if (!loadedRemote && hasMeaningfulLocalData()) scheduleServerSave(0);
}

function seed() {
  return {
    vessel: {},
    equipment: blankEquipment(),
    // 没有对应设备的自动化问题（自动燃油转换控制系统等）单独存这里。
    extraQuestions: {},
    session: null,
    history: [],
    savedSheets: {},
    tab: 'home',
    stack: [],
    demoVersion: 6,
  };
}

function blankEquipment() {
  return EQUIPMENT_TEMPLATE.map(([id, name, unit, setpointLabel, setpointRequired, question, checklistKey]) => ({
    id,
    name,
    unit,
    setpointLabel: setpointLabel || '',
    setpointRequired: !!setpointRequired,
    // 原「燃油系统类别」页的问题，合并到对应设备上；没问题的设备这两项为空。
    question: question || '',
    checklistKey: checklistKey || '',
    // 本船是否有这台设备。选「否」就不用填细节，也不参与评估。
    installed: true,
    spec: '',
    setpoint: '',
    temperatureSetpoint: '',
    pressureSetpoint: '',
    viscositySetpoint: '',
    // 默认按异常录入：未逐项确认前不预设为正常。
    status: '异常',
    lastService: '',
    remark: '',
  }));
}

/** 把设备表单里的四个文本字段写回设备清单，未提交的行保留原值。 */
function mergeEquipmentFields(list, data) {
  return list.map((row) => ({
    ...row,
    spec: String(data[`spec-${row.id}`] ?? row.spec ?? '').trim(),
    setpoint: String(data[`setpoint-${row.id}`] ?? row.setpoint ?? '').trim(),
    lastService: String(data[`service-${row.id}`] ?? row.lastService ?? '').trim(),
    remark: String(data[`remark-${row.id}`] ?? row.remark ?? '').trim(),
    temperatureSetpoint: String(data[`sensor-temp-${row.id}`] ?? row.temperatureSetpoint ?? '').trim(),
    pressureSetpoint: String(data[`sensor-pressure-${row.id}`] ?? row.pressureSetpoint ?? '').trim(),
    viscositySetpoint: String(data[`sensor-viscosity-${row.id}`] ?? row.viscositySetpoint ?? '').trim(),
  }));
}

/**
 * 准备阶段安全评估。
 * 按文档口径：全部正常为「正常」，只要有一项异常就是「高风险」；都没填为「未评估」。
 */
function preparationSafety(list = state.equipment || []) {
  // 本船没有的设备不参与评估：没装这台设备，谈不上它正常或异常。
  const filled = list.filter((item) => item.installed !== false && (item.status === '正常' || item.status === '异常'));
  if (filled.length === 0) return '未评估';
  return filled.every((item) => item.status === '正常') ? '正常' : '高风险';
}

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

/**
 * 倒计时文案：距计划完成时间还剩多久。已过点则显示超出的时长。
 * 传入的是小时数（可为负），取绝对值交给 formatTime 排版。
 */
function formatCountdown(hours) {
  if (!Number.isFinite(hours)) return '—';
  if (hours > 0) return `剩余 ${formatTime(hours)}`;
  if (hours === 0) return '已到时间';
  return `已超 ${formatTime(-hours)}`;
}

function namesFor(count) {
  return Array.from({ length: count }, (_, i) => (
    i < 3 ? ['换油前', '换油中', '换油后'][i] : `进江关键节点${i - 2}`
  ));
}

function roundHours(value) {
  return Math.round(value * 100) / 100;
}

/** 前 3 项保存的是累计时间点，页面上显示为持续时长。 */
function displayFromStoredTimes(times) {
  const t0 = Number(times[0] ?? 0);
  const t1 = Number(times[1] ?? 0);
  const t2 = Number(times[2] ?? 0);
  return [t0, Math.max(0, t1 - t0), Math.max(0, t2 - t1), ...times.slice(3)];
}

function storedTimesFromDisplay(values) {
  const d0 = Number(values[0] ?? 0);
  const d1 = Number(values[1] ?? 0);
  const d2 = Number(values[2] ?? 0);
  return [roundHours(d0), roundHours(d0 + d1), roundHours(d0 + d1 + d2), ...values.slice(3)];
}

function defaultDisplayTimes(count, theoryT) {
  const total = Number.isFinite(theoryT) && theoryT > 0 ? roundHours(theoryT) : 6;
  const half = roundHours(total / 2);
  const rest = roundHours(total - half);
  return [0, half, rest, ...Array.from({ length: Math.max(0, count - 3) }, () => 0)];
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
  a10: { tolerancePercent: 10, referenceFrom: 'supply-pump', unit: 'MPa',
         measuredLabel: '实测出口压力', referenceLabel: '正常出口压力 SP1/SP2' },
  a11: { tolerancePercent: 10, referenceFrom: 'circ-pump', unit: 'MPa',
         measuredLabel: '实测出口压力', referenceLabel: '正常出口压力 CP1/CP2' },
  a12: { tolerancePercent: 10, referenceFrom: 'heater', unit: '℃',
         measuredLabel: '实测温度或黏度', referenceLabel: '正常出口温度 Ht1' },
};

/** 偏差项的布尔语义：a3/a10/a11/a12 的 true 表示偏离，a20 的 true 表示温度合适。 */
const DEVIATION_FLAG_SEMANTICS = {
  a3: 'deviated', a10: 'deviated', a11: 'deviated', a12: 'deviated',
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

/**
 * 按设备配置的设定值补全参考值，缺配置的项保持空白。
 *
 * 历史记录只认当时落盘的参考值：设备配置事后被改过，也不能拿新设定值
 * 倒推旧记录的偏离结论，否则复盘看到的是「按今天的阈值判昨天的事」。
 */
function resolveReference(inspection, key) {
  const stored = String(inspection?.referenceValues?.[key] ?? '').trim();
  if (stored) return stored;
  if (ctx.readOnly) return '';
  const fromEquipment = DEVIATION_SPECS[key]?.referenceFrom
    || CHECKS.find((item) => item.key === key)?.referenceFrom;
  if (!fromEquipment) return '';
  // 初始化演示数据时 state 可能还没赋值，这里要容错
  const list = (typeof state !== 'undefined' && state?.equipment) || [];
  const equip = list.find((item) => item.id === fromEquipment);
  return String(equip?.setpoint ?? '').trim();
}

/** 复制一份检查记录，改动不影响原对象。 */
function cloneInspection(inspection) {
  return {
    choiceValues: { ...inspection.choiceValues },
    numericValues: { ...inspection.numericValues },
    flags: { ...inspection.flags },
    referenceValues: { ...inspection.referenceValues },
  };
}

/** 用公式结果覆盖偏差项的布尔值，参考值和实测值都填了才算。 */
function applyDerivedFlags(inspection) {
  const next = cloneInspection(inspection);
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
  // 只记录、不自动比较的项也保存当时的设定值快照。
  CHECKS
    .filter((item) => item.plain && item.referenceFrom)
    .forEach((item) => {
      const reference = resolveReference(inspection, item.key);
      if (reference) next.referenceValues[item.key] = reference;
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
  const next = cloneInspection(inspection);
  next.choiceValues[item.key] = option;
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

function inspectionComplete(inspection, bdnFilled, session = (typeof state !== 'undefined' ? state.session : null)) {
  if (!inspection || !bdnFilled) return false;
  return checksFor(session).every((item) => {
    // 偏差项只要求填实测值，是否偏离由公式算
    if (item.deviation) {
      return (inspection.numericValues[item.key] || '').trim() !== '';
    }
    if (item.plain) {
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
    && inspectionComplete(session.inspections?.[name], !!session.bdnPhoto, session);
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
  a9: { equipment: '主机', title: '负荷异常', advice: '核实主机负荷是否异常波动，检查供油、滤器和高压油泵；持续异常时报告船长。' },
  a10: { equipment: '供应泵', title: '压力偏离正常值', advice: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。' },
  a11: { equipment: '循环泵', title: '压力偏离正常值', advice: '检查吸入压力和流量。温度过高引起汽蚀时先降温，原因不明时转换备用泵。' },
  a12: { equipment: '加热器', title: '温度或黏度偏离正常值', advice: '按偏离的是温度还是黏度，调整加热或温控；自动失灵时改为手动。' },
  a20: { equipment: '三通阀', title: '未在合适温度下操作', advice: '调节加热，使操作温度落在合适区间。自动调节异常时改为手动。' },
  a21: { equipment: '三通阀', title: '转换速度较快', advice: '放慢转换，使温度变化不超过每分钟 2℃。' },
  a22: { equipment: '加热器', title: '换油时未停止加热', advice: '换油时停止加热。' },
  a19: { equipment: '传感器', title: '传感器报警', advice: '先确认是不是误报警。报警属实则尽快查明原因，必要时停止加热。' },
};

/** 本节点计入风险的异常项。三通阀、加热器项是否计入由设备配置决定。 */
function riskFactorsOf(inspection, session = (typeof state !== 'undefined' ? state.session : null)) {
  if (!inspection) return [];
  const checklist = session?.fuelSystem?.checklist;
  const valveVisible = checklist?.autoChangeover === false;
  const heaterVisible = checklist?.autoTempControl !== true;
  const triggered = [];
  if (inspection.flags?.b1 === false) triggered.push('b1');
  ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12', 'a19']
    .forEach((key) => {
      if (key === 'a12' && !heaterVisible) return;
      if (itemHit(inspection, key)) triggered.push(key);
    });
  if (valveVisible && inspection.flags?.a20 === false) triggered.push('a20');
  if (valveVisible && inspection.flags?.a21 === true) triggered.push('a21');
  if (heaterVisible && inspection.flags?.a22 === false) triggered.push('a22');
  return triggered.map((key) => {
    const meta = RISK_META[key] || { equipment: '', title: key, advice: '' };
    const recorded = inspection.numericValues?.[key] || inspection.choiceValues?.[key];
    const unit = (CHECKS.find((item) => item.key === key) || {}).unit || '';
    return {
      key,
      equipment: meta.equipment,
      title: meta.title,
      detail: recorded ? `记录值：${recorded}${unit}` : '检查结果触发风险条件',
      advice: meta.advice.replace(/[；;]/g, '\n'),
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
  // 新记录以当前节点最上方的明确选择为准；没有该字段的旧记录沿用原来的自动判断。
  const previousRisk = previousNodeRisk(session, nodeIndex);
  const answer = previousRiskAnswer(session, nodeIndex);
  const previousFault = !previousRisk
    ? '无'
    : answer === undefined
      ? previousFaultOf(session, nodeIndex)
      : answer ? '已解决' : '未解决';
  // 扣分都是 0.1 的整数倍，用「十分之一」为单位做整数累加。
  // 直接小数相加会出现 0.1+0.3+0.1=0.5000000000000001，把 R=0.5 的高风险错判成中风险。
  const penalties = [1, 1, 1, 3, 5, 5, 5, 5, 1, 1, 1];
  const keys = ['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10', 'a11', 'a12'];
  const checklist = session?.fuelSystem?.checklist;
  const valveVisible = checklist?.autoChangeover === false;
  const heaterVisible = checklist?.autoTempControl !== true;
  let tenths = 10;
  keys.forEach((key, i) => {
    if (key === 'a12' && !heaterVisible) return;
    if (itemHit(inspection, key)) tenths -= penalties[i];
  });
  if (valveVisible && inspection.flags?.a20 === false) tenths -= 1;
  if (valveVisible && inspection.flags?.a21 === true) tenths -= 1;
  if (heaterVisible && inspection.flags?.a22 === false) tenths -= 1;
  if (itemHit(inspection, 'a19')) tenths -= 1;
  const b1 = inspection.flags?.b1 === false ? 0 : 1;
  const b2 = previousFault === '未解决' ? 0 : 1;
  const score = (tenths / 10) * b1 * b2;
  const factors = riskFactorsOf(inspection, session);
  const sourceValue = session?.stageRecords?.[nodeName]?.dataSource;
  const missing = Array.isArray(sourceValue) ? sourceValue.includes('缺失') : sourceValue === '缺失';
  let rank = score >= 1 ? 'low' : score <= 0.5 ? 'high' : 'medium';
  if (missing && rank === 'low') rank = 'medium';
  const label = rank === 'low' ? '低风险' : rank === 'medium' ? '中风险' : '高风险';
  const safety = rank === 'low' ? '正常' : rank === 'medium' ? '一般' : '严重';
  const hazardParts = [];
  if (missing) hazardParts.push('本阶段数据缺失，不能按正常处理');
  if (previousFault === '未解决') hazardParts.push('上一节点的故障仍未消除');
  hazardParts.push(...factors.map((factor) => factor.title));
  const measures = [...new Set(
    factors
      .map((factor) => factor.advice)
      .filter(Boolean)
      .flatMap((advice) => advice.split(/[；;\n]/).map((line) => line.trim()).filter(Boolean)),
  )];
  const measure = measures.length
    ? measures.join('\n')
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
  const previousKeys = riskFactorsOf(previous, session).map((factor) => factor.key);
  if (previousKeys.length === 0) return '无';
  const current = session.inspections?.[names[nodeIndex]];
  if (!current) return '未解决';
  const currentKeys = new Set(riskFactorsOf(current, session).map((factor) => factor.key));
  return previousKeys.some((key) => currentKeys.has(key)) ? '未解决' : '已解决';
}

/** 当前节点对上一节点风险的处理选择；undefined 表示还没确认。 */
function previousRiskAnswer(session, nodeIndex) {
  const name = session?.keyNodes?.names?.[nodeIndex];
  if (!name) return undefined;
  const answer = session?.stageRecords?.[name]?.prevRiskResolved;
  return typeof answer === 'boolean' ? answer : undefined;
}

/** 上一节点存在需要处理的原始风险吗？ */
function previousNodeRisk(session, nodeIndex) {
  if (!session || nodeIndex <= 0) return null;
  const names = session?.keyNodes?.names || [];
  const name = names[nodeIndex - 1];
  const inspection = session?.inspections?.[name];
  if (!name || !inspection) return null;
  const risk = riskOf(inspection, name, session);
  if (!risk || risk.rank === 'low') return null;
  return { name, risk };
}

/** 只有下一节点提交后，“已解除/已处理”才生效。 */
function riskResolvedByNext(session, nodeIndex) {
  const names = session?.keyNodes?.names || [];
  const nextName = names[nodeIndex + 1];
  if (!nextName || !session?.inspectionCompletedAt?.[nextName]) return false;
  return session?.stageRecords?.[nextName]?.prevRiskResolved === true;
}

/**
 * 应用内展示用：被下一节点确认解除的风险显示为正常/已解除。
 * 原始风险仍由 riskOf 保留，导出记录使用原始结果，不能靠这里改写历史。
 */
function displayRiskOf(inspection, nodeName, session = state.session) {
  const risk = riskOf(inspection, nodeName, session);
  if (!risk) return null;
  const names = session?.keyNodes?.names || [];
  const index = names.indexOf(nodeName);
  if (risk.rank !== 'low' && index >= 0 && riskResolvedByNext(session, index)) {
    return {
      ...risk,
      resolved: true,
      resolvedBy: names[index + 1],
      rank: 'low',
      label: '已解除',
      safety: '正常',
      score: 1,
      factors: [],
      closed: '已闭环',
      hazard: '该节点原风险已由后续节点确认解除。',
      measure: '继续按计划监视。',
    };
  }
  return risk;
}

/** 导出时每个阶段最后显示“本阶段风险是否已解决”。 */
function nodeRiskResolution(session, nodeIndex, risk) {
  if (!risk) return '未判定';
  if (risk.rank === 'low') return '无风险';
  const names = session?.keyNodes?.names || [];
  const nextName = names[nodeIndex + 1];
  if (!nextName) return '未解决';
  const nextStage = session?.stageRecords?.[nextName];
  const answer = typeof nextStage?.prevRiskResolved === 'boolean'
    ? nextStage.prevRiskResolved
    : undefined;
  if (answer !== undefined) {
    if (!session?.inspectionCompletedAt?.[nextName]) return '未解决';
    return answer ? '已解决' : '未解决';
  }
  // 旧记录没有显式确认字段，沿用原先自动判断“上一节点故障”的口径。
  if (!session?.inspectionCompletedAt?.[nextName]) return '未解决';
  return previousFaultOf(session, nodeIndex + 1) === '已解决' ? '已解决' : '未解决';
}

/** 有上一节点风险时，必须明确选择是否已解除/处理。 */
function previousRiskAnswerMissing(session, nodeIndex) {
  if (!previousNodeRisk(session, nodeIndex)) return false;
  return previousRiskAnswer(session, nodeIndex) === undefined;
}

function itemHit(inspection, key) {
  const flags = inspection.flags || {};
  // 偏差项（a3/a10/a11/a12/a20）已由 applyDerivedFlags 写入 flags，直接读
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

/**
 * 把存档里的时间文本整理成原生时间控件能接受的值。
 * 老存档里是自由文本（如 "2026-12-13 14:00"），控件只认 ISO 写法，
 * 解析不出来就返回空串，让用户重新选，避免显示成一串乱码。
 */
function toDateTimeValue(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})/);
  if (m) {
    const [, y, mo, d, h, mi] = m;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:${mi}`;
  }
  const dateOnly = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (dateOnly) {
    const [, y, mo, d] = dateOnly;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}T00:00`;
  }
  return '';
}

/** 年月控件（type=month）：只认 YYYY-MM。单独写了年份时补成该年 1 月。 */
function toMonthValue(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const full = raw.match(/^(\d{4})-(\d{1,2})/);
  if (full) return `${full[1]}-${String(full[2]).padStart(2, '0')}`;
  const yearOnly = raw.match(/^(\d{4})$/);
  if (yearOnly) return `${yearOnly[1]}-01`;
  return '';
}

/** 日期控件（type=date）：只认 YYYY-MM-DD。 */
function toDateValue(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return '';
  const m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
}

/** 控件提交值转成可读文本存档：datetime-local 去掉中间的 T。 */
function fromControlValue(inputType, value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  if (inputType === 'datetime-local') return raw.replace('T', ' ');
  return raw;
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
  clearTransient();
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

/** 页面切换前统一清掉临时草稿，避免旧页面的录入内容残留到新页面。 */
function clearTransient() {
  state.dialog = null;
  state.nodeDraft = null;
  state.fuelDraft = null;
}

function openPage(route, options = {}) {
  const item = { route, edit: !!options.edit, historyId: options.historyId || null };
  state.stack.push(item);
  clearTransient();
  save();
  render();
}

function back() {
  state.stack.pop();
  clearTransient();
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
  clearTransient();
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

/** 清空当前流程的临时状态，回到首页。结束和取消流程共用。 */
function resetToHome({ cancelSession = false } = {}) {
  if (cancelSession) {
    state.session = null;
    localStorage.removeItem(KEY + ':bdn');
  }
  state.stack = [];
  state.tab = 'home';
  state.missingTouched = {};
  clearTransient();
  save();
  render();
}

function header(title, menu) {
  return `<header class="topbar"><button type="button" class="back" data-action="back">返回</button><h1>${esc(title)}</h1>${menu ? '<button type="button" class="menu" data-action="flow-menu">菜单</button>' : '<span></span>'}</header>`;
}

function dialogHtml() {
  const dialog = state.dialog;
  if (!dialog) return '';
  return `<div class="backdrop" data-backdrop="1"><div class="dialog" role="dialog"><h2>${esc(dialog.title)}</h2><p>${esc(dialog.message || '')}</p><div class="dialog-actions">${(dialog.buttons || []).map((button, index) => `<button type="button" class="btn ${button.ghost ? 'ghost' : ''} ${button.danger ? 'danger' : ''}" data-dialog="${index}">${esc(button.text)}</button>`).join('')}</div></div></div>`;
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

/** 回到页面顶部。保存后需要让用户看到最新的评估结果。 */
function scrollToTop() {
  if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (typeof document !== 'undefined' && document.scrollingElement) {
    document.scrollingElement.scrollTop = 0;
  }
}

/**
 * 轻量提示条。挂在 body 上而不是放进 app 容器，
 * 这样不参与重绘 —— 页面重新渲染时不会把它冲掉。
 */
let toastTimer = null;
function showToast(message, duration = 3200) {
  if (typeof document === 'undefined' || !document.body) return;
  const existing = document.getElementById('app-toast');
  if (existing) existing.remove();
  if (toastTimer) clearTimeout(toastTimer);

  const box = document.createElement('div');
  box.id = 'app-toast';
  box.className = 'app-toast';
  box.textContent = message;
  document.body.appendChild(box);
  // 触发进入动画
  requestAnimationFrame(() => box.classList.add('show'));

  toastTimer = setTimeout(() => {
    box.classList.remove('show');
    setTimeout(() => box.remove(), 200);
  }, duration);
}

function homeRiskText() {
  const session = state.session;
  if (!session) return '未开始流程';
  if (!(vesselReady() && session.formulaParams && session.keyNodes && session.fuelSystem)) return '信息尚未完善';
  return currentRisk(session).label;
}

function progressSteps() {
  const session = state.session;
  // 船舶信息不列入进度格子：卡片上方的「查看船舶资料」已经承担这个入口，
  // 再放一格既重复又容易让人以为它是必须按顺序走的流程步骤。
  // 「燃油系统类别」也已并入设备配置页，不再单独占一格。
  const steps = [
    { key: 'formula', label: '换油时间计算', done: !!session?.formulaParams },
    { key: 'keyNodes', label: '关键节点设置', done: !!session?.keyNodes },
  ];
  (session?.keyNodes?.names || []).forEach((name, index) => {
    // 节点卡片颜色跟随应用内当前风险：正常绿、中风险黄、高风险红。
    // 已由下一节点确认解除的风险通过 displayRiskOf 变回正常绿。
    const inspection = session?.inspections?.[name];
    let riskRank = null;
    if (session && inspection
      && inspectionComplete(inspection, !!session.bdnPhoto, session)
      && !previousRiskAnswerMissing(session, index)) {
      const risk = displayRiskOf(inspection, name, session);
      riskRank = risk?.rank || null;
    }
    steps.push({
      key: `node:${index}`,
      label: name,
      done: nodeDone(index, session),
      riskRank,
    });
  });
  return steps;
}

function stepOpen(step, session) {
  if (!session) return false;
  if (step.key === 'formula') return true;
  if (step.key === 'keyNodes') return !!session.formulaParams;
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
 *
 * 流程还没开始（没有会话）时不存在「进行中」这一步：
 * 那时所有步骤都只是待填写，否则会和卡片上的「未开始换油流程」互相矛盾。
 */
function stepStatus(step, current, session) {
  if (step.done) return 'done';
  if (session && step === current) return 'current';
  return 'pending';
}

function stepCell(step, current, session) {
  const status = stepStatus(step, current, session);
  const open = stepOpen(step, session);
  const hint = status === 'done' ? '已完成'
    : status === 'current' ? '进行中'
      : open ? '待填写' : '未完成';
  const riskCls = step.riskRank ? ` risk-${step.riskRank}` : '';
  const cls = `pill-step ${status}${open ? '' : ' locked'}${riskCls}`;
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
  // 倒计时：距计划完成时间还剩多久，到点后显示已超出多少
  const remainingHours = completion ? (completion.getTime() - Date.now()) / 3600000 : null;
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
          <div><span>倒计时</span><b>${session ? esc(formatCountdown(remainingHours)) : '—'}</b></div>
          <div><span>已进行</span><b>${session ? `${elapsedHours(session.createdAt)} 小时` : '—'}</b></div>
          ${session ? '<button type="button" class="text-btn" data-action="open-flow">查看流程详情</button>' : ''}
        </div>
      </div>
      <div class="flow-region">
        ${notice ? `<div class="notice"><span>${minutes <= 0 ? `已到${esc(nodeName)}，请填写设备检查` : `还有 ${minutes} 分钟到${esc(nodeName)}`}</span><button type="button" class="btn" data-open="node/${nodeIndex}" data-edit="1">去填写</button></div>` : ''}
        <div class="step-area">
          <section class="flow-box">
            <div class="flow-box-head"><span class="flow-box-title">换油流程</span></div>
            <div class="step-grid">
              ${steps.map((step) => stepCell(step, current, session)).join('')}
            </div>
          </section>
        </div>
        ${session ? '' : '<div class="mask"><div class="mask-title">换油流程</div><button class="btn" type="button" data-action="start">开始</button></div>'}
      </div>
      </section>
    <section class="panel home-history">
      <b>历史记录</b>
      <p class="history-intro">全部关键节点提交并到达理论结束时间后，本次换油流程自动归档到这里。每条记录保留换油计划、各节点的设备检查与阶段事件、当时算出的风险等级和处置建议，点开即可查看并导出记录表，供船员复盘和船公司核查。</p>
      <div class="history-list">
        <div class="history-list-label">已归档流程</div>
        ${state.history.length ? state.history.map((item) => {
          const saved = state.savedSheets?.[item.id];
          const upload = saved?.uploadStatus === 'uploaded' ? ' · 已上传' : saved?.uploadStatus === 'pending' ? ' · 未上传' : '';
          return `<button type="button" class="history-item" data-history="${esc(item.id)}">
            <span class="history-date">${esc(formatDateTimeShort(item.startedAt || item.completedAt))}</span>
            <span class="history-meta">理论 ${esc(formatTime(item.t))}${esc(upload)}</span>
          </button>`;
        }).join('') : '<p class="history-empty">暂无已归档流程</p>'}
      </div>
    </section>
  `;
}

function settingsView() {
  const count = state.history.length;
  const hasVessel = !!(state.vessel && Object.values(state.vessel).some((value) => String(value || '').trim()));
  const hasEquipment = (state.equipment || []).some((item) =>
    [item.spec, item.setpoint, item.temperatureSetpoint, item.pressureSetpoint, item.viscositySetpoint, item.status, item.lastService, item.remark]
      .some((value) => String(value || '').trim()));
  const hasData = count > 0 || hasVessel || hasEquipment || !!state.session;
  return `
    <h1 class="page-title">设置</h1>
    <div class="settings-grid">
      <section class="card">
        <h2>船舶资料</h2>
        <button class="list-row" data-open="vessel"><span>船舶基础信息</span><span class="chev">›</span></button>
        <button class="list-row" data-open="equipment"><span>机舱燃油+动力系统配置</span><span class="chev">›</span></button>
      </section>
      <section class="card">
        <h2>关于</h2>
        <button class="list-row" data-action="guide"><span>了解本应用</span><span class="chev">›</span></button>
        <div class="list-row"><span>应用版本</span><span>1.0.5</span></div>
      </section>
      <section class="card settings-wide">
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
  const safety = preparationSafety();
  const autoTemp = state.extraQuestions?.autoTempControl === true;
  const extraQuestionHtml = (key) => {
    const entry = EXTRA_FUEL_QUESTIONS.find(([questionKey]) => questionKey === key);
    if (!entry) return '';
    const [, label] = entry;
    const answer = state.extraQuestions?.[key];
    return `
      <div class="equipment-question">
        <div class="question-label">${esc(label)}</div>
        <div class="choice">
          ${['是', '否'].map((option) => {
            const on = answer === (option === '是');
            return `<button type="button" class="${on ? 'on' : ''}" data-extra-question="${esc(key)}" data-value="${option}" ${locked ? 'disabled' : ''}>${option}</button>`;
          }).join('')}
        </div>
      </div>`;
  };
  return `
    ${header('机舱燃油+动力系统配置')}
    <p class="lede">填写本船已有设备的正常参数和当前状态。没有的设备留空。这些资料可以留存，亦可修改完善。</p>
    <p class="lede">准备阶段安全评估：<b class="${safety === '高风险' ? 'danger' : ''}">${esc(safety)}</b>（全部正常的安全等级为“正常”，只要有一项出现异常则安全等级为“高风险”）</p>
    <form class="card" data-form="equipment">
      ${rows.map((row) => {
        const setpointLabel = row.setpointLabel
          ? `${row.setpointLabel}${row.unit ? `（${esc(row.unit)}）` : ''}`
          : '设定值';
        // 有自动化问题的设备先问「本船是否有」，选「否」就不展开填写区。
        // 三通阀：有自动燃油转换控制系统时隐藏；加热器/冷却器：有自动温控时隐藏。
        const hasQuestion = !!row.question;
        const isValveRow = row.id === 'valve';
        const isTempRow = row.id === 'heater' || row.id === 'cooler';
        const expanded = isValveRow
          ? row.installed === false
          : isTempRow
            ? !autoTemp
            : !hasQuestion || row.installed;
        const collapsedText = isValveRow
          ? '已配备自动燃油转换控制系统，无需填写三通阀。'
          : isTempRow
            ? '已配备自动温控系统，无需填写。'
            : '本船没有该设备，无需填写。';
        return `
        <div class="equipment-row${expanded ? '' : ' is-collapsed'}">
          ${row.id === 'heater' ? extraQuestionHtml('autoTempControl') : ''}
          <div class="equipment-name">${esc(row.name)}</div>
          ${hasQuestion ? `
          <div class="equipment-question">
            <div class="question-label">${esc(row.question)}</div>
            <div class="choice">
              ${['是', '否'].map((option) => {
                const on = row.installed === (option === '是');
                return `<button type="button" class="${on ? 'on' : ''}" data-equip-installed="${esc(row.id)}" data-value="${option}" ${locked ? 'disabled' : ''}>${option}</button>`;
              }).join('')}
            </div>
          </div>` : ''}
          ${expanded ? `
          <div class="grid fields">
            ${row.id === 'sensor' ? `
            <div class="sensor-setpoints">
              <label>温度设定值（℃）<input name="sensor-temp-${esc(row.id)}" value="${esc(row.temperatureSetpoint || '')}" ${locked} /></label>
              <label>压力设定值（MPa）<input name="sensor-pressure-${esc(row.id)}" value="${esc(row.pressureSetpoint || '')}" ${locked} /></label>
              <label>黏度设定值（cSt）<input name="sensor-viscosity-${esc(row.id)}" value="${esc(row.viscositySetpoint || '')}" ${locked} /></label>
            </div>
            ` : `
            <label>型号/规格<input name="spec-${esc(row.id)}" value="${esc(row.spec)}" ${locked} /></label>
            <label>${setpointLabel}${row.setpointRequired ? ' *' : ''}<input name="setpoint-${esc(row.id)}" value="${esc(row.setpoint)}" ${locked} /></label>
            `}
            <label>最近检修时间<input type="date" name="service-${esc(row.id)}" value="${esc(toDateValue(row.lastService))}" ${locked} /></label>
            <label>备注<input name="remark-${esc(row.id)}" value="${esc(row.remark)}" ${locked} /></label>
          </div>
          <div class="row-actions">
            <div class="choice">
              ${['正常', '异常'].map((status) => `<button type="button" class="${row.status === status ? 'on' : ''}" data-equip-status="${esc(row.id)}" data-value="${status}" ${locked ? 'disabled' : ''}>${status}</button>`).join('')}
            </div>
          </div>` : `<p class="equipment-skip">${collapsedText}</p>`}
        </div>
      `;
      }).join('')}
      <button class="btn" type="submit" ${locked ? 'disabled' : ''}>保存</button>
    </form>
  `;
}

function stackView(top) {
  if (top.route === 'vessel') return vesselView();
  if (top.route === 'equipment') return equipmentView();
  if (top.route === 'time') return timeView();
  if (top.route === 'nodes') return nodesView();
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
    <p class="lede">信息可保留，如需要，下一航次可修改。带 * 的项目在开始换油前必须填写。</p>
    <form class="card grid fields" data-form="vessel">
      ${VESSEL_FIELDS.map(([key, label, unit, options, control]) => {
        const required = VESSEL_REQUIRED.includes(key) ? 'required' : '';
        const value = vessel[key] || '';
        if (options) {
          return `<label>${esc(label)}<select name="${key}" ${locked}>
            <option value="">未选择</option>
            ${options.map((option) => `<option value="${esc(option)}" ${value === option ? 'selected' : ''}>${esc(option)}</option>`).join('')}
          </select></label>`;
        }
        if (control) {
          // 原生时间控件只认 ISO 写法，老存档里的自由文本要转换，转不出来就留空。
          const raw = control === 'month' ? toMonthValue(value)
            : control === 'date' ? toDateValue(value)
              : toDateTimeValue(value);
          return `<label>${esc(label)}${VESSEL_REQUIRED.includes(key) ? ' *' : ''}<input type="${control}" name="${key}" value="${esc(raw)}" ${locked} ${required} /></label>`;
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
      <label>原高硫油硫含量（%）<input name="S_hs" inputmode="decimal" value="${esc(params.S_hs)}" ${locked} required /></label>
      <label>新低硫油硫含量（%）<input name="S_ls" inputmode="decimal" value="${esc(params.S_ls)}" ${locked} required /></label>
      <div><button class="btn" type="submit" ${locked}>${ctx.edit ? '保存' : '计算并继续'}</button></div>
    </form>
    <section class="card"><h2>建议换油时间</h2><div class="stat" data-time-result>${Number.isFinite(t) ? formatTime(t) : '—'}</div><p class="note">限值固定为 0.10%。</p></section>
    </div>
  `;
}

function nodeConfig() {
  if (state.nodeDraft) return state.nodeDraft;
  if (ctx.session?.keyNodes) {
    const count = ctx.session.keyNodes.count;
    const times = displayFromStoredTimes(ctx.session.keyNodes.times || []);
    while (times.length < count) times.push(0);
    return { count, names: namesFor(count), times: times.slice(0, count) };
  }
  return { count: 6, names: namesFor(6), times: defaultDisplayTimes(6, ctx.session?.formulaParams?.T) };
}

/** 提交节点设置时的校验：所有持续时长/节点时间都必须为非负小时数。 */
function nodeTimesValid(times) {
  return times.every((time) => Number.isFinite(time) && time >= 0 && time <= NODE_TIME_MAX);
}

function nodesView() {
  if (!ctx.session?.formulaParams) return `${header('新增填报记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成换油时间设置。</p></div>`;
  const config = nodeConfig();
  const locked = ctx.readOnly;
  const valid = nodeTimesValid(config.times);
  const suggestedTime = roundHours(
    Number(config.times[0] || 0) + Number(config.times[1] || 0) + Number(config.times[2] || 0),
  );
  return `
    ${header(ctx.readOnly ? '历史关键节点设置' : '新增填报记录')}
    <p class="lede">前 3 项固定为换油前 / 换油中 / 换油后的持续时长，建议换油时间等于三项之和；进江关键节点填写从换油开始起的节点时间，默认 0。</p>
    <p class="note">建议换油时间：<b>${esc(formatTime(suggestedTime))}</b>（换油前 + 换油中 + 换油后）</p>
    <form class="card node-form" data-form="nodes">
      <div class="node-list">
        ${config.names.map((name, index) => {
          const isLast = index === config.names.length - 1;
          return `
          <div class="node-row${isLast && !locked ? ' has-add' : ''}">
            <div class="node-index">${index + 1}</div>
            <div class="node-name">${esc(name)}<small>${index < 3 ? '持续时长' : '节点时间'}</small></div>
            <input class="node-time" name="time-${index}" inputmode="decimal" value="${esc(config.times[index] ?? '')}" ${locked ? 'disabled' : ''} />
            <span class="node-unit">h</span>
            ${isLast && !locked
              ? `<button type="button" class="node-add-inline" data-node-add="1" ${config.count >= MAX_NODES ? 'disabled' : ''} title="${config.count >= MAX_NODES ? `已到上限 ${MAX_NODES} 个节点` : '添加进江节点'}" aria-label="添加进江节点">＋</button>`
              : ''}
          </div>`;
        }).join('')}
        ${locked ? '' : `<p class="node-hint">点最后一个节点右侧的＋可以再加一个进江节点，最多 ${MAX_NODES} 个。</p>`}
      </div>
      ${valid ? '' : `<p class="note danger">每个值都必须是不小于 0 且不超过 ${NODE_TIME_MAX} 的小时数。</p>`}
      <div class="node-actions">
        <button class="btn" type="submit" ${locked || !valid ? 'disabled' : ''}>${ctx.edit ? '保存' : '继续'}</button>
      </div>
    </form>
  `;
}

/**
 * 从设备配置推导自动化能力清单。
 * 合并后不再单独询问这六项，答案就是「本船是否有该设备」。
 */
function checklistFromEquipment() {
  const list = state.equipment || [];
  const checklist = {};
  // 有对应设备的问题：取「本船是否有该设备」。
  FUEL_QUESTIONS.forEach(([key]) => {
    const row = list.find((item) => item.checklistKey === key);
    if (row) checklist[key] = row.installed !== false;
  });
  // 没有对应设备的问题：取页面上单独选择的结果，未答视为「否」。
  const extra = (typeof state !== 'undefined' && state?.extraQuestions) || {};
  EXTRA_FUEL_QUESTIONS.forEach(([key]) => {
    checklist[key] = extra[key] === true;
  });
  return checklist;
}

/** 用当前设备配置覆盖会话里的燃油系统清单。 */
function syncFuelSystem(session = state.session) {
  if (!session) return session;
  const checklist = checklistFromEquipment();
  const yesCount = FUEL_QUESTIONS.filter(([key]) => checklist[key]).length;
  session.fuelSystem = { checklist, d1: 1 + yesCount * 0.05 };
  return session;
}

function inspectView() {
  const session = ctx.session;
  if (!session?.keyNodes) return `${header('设备检查记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成关键节点设置。</p></div>`;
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
  const touchedMissing = state.missingTouched?.[name] || [];
  const stageSources = Array.isArray(stage.dataSource)
    ? stage.dataSource
    : stage.dataSource
      ? [stage.dataSource]
      : [];
  const previousRisk = previousNodeRisk(session, index);
  const previousRiskAnswered = typeof stage.prevRiskResolved === 'boolean'
    ? stage.prevRiskResolved
    : undefined;
  const previousAnswerMissing = previousRiskAnswerMissing(session, index);
  const previousRiskBlock = previousRisk ? `
    <section class="card prev-risk-card" style="margin-bottom:16px">
      <h2>上一节点风险处理</h2>
      <p class="prev-risk-line">上一节点「${esc(previousRisk.name)}」：${esc(previousRisk.risk.label)}（安全评价：${esc(previousRisk.risk.safety)}）</p>
      <p class="prev-risk-detail">${previousRisk.risk.factors.length
        ? `风险因素：${esc(previousRisk.risk.factors.map((factor) => factor.title).join('；'))}`
        : '上一节点因前置风险未解决被判为高风险。'}</p>
      <div class="label-line">上一节点风险是否已解除/处理？</div>
      <div class="choice">
        <button type="button" class="${previousRiskAnswered === true ? 'on' : ''}" data-prev-risk="yes" ${locked ? 'disabled' : ''}>是，已解除/处理</button>
        <button type="button" class="${previousRiskAnswered === false ? 'on' : ''}" data-prev-risk="no" ${locked ? 'disabled' : ''}>否，未解除/处理</button>
      </div>
      <p class="note">选择“是”并提交后，上一节点在应用内显示为正常/已解除；导出记录仍保留对应阶段的原始风险警告。选择“否”则上一节点保持原风险等级。</p>
    </section>` : '';
  const items = checksFor(session);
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
  const checksComplete = inspectionComplete(inspection, !!photo, session);
  const complete = checksComplete && !previousAnswerMissing;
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
    ${previousRiskBlock}
    <section class="card" style="margin-bottom:16px">
      <h2>BDN 燃油照片</h2>
      <p>全程只留一张。拍过之后，后面的节点不用再拍。</p>
      ${photoBlock}
      ${locked ? '' : `<div class="row check-item${photo || touchedMissing.includes('b1') ? '' : ' is-missing'}" data-missing-key="b1" data-missing-node="${esc(name)}" style="margin-top:12px"><label style="margin:0">选择照片<input type="file" accept="image/*" data-file="bdn" /></label></div>`}
      ${sulfurBlock}
    </section>
    <form class="grid" data-form="inspect" data-node="${index}">
      ${groups.map((group) => `<section class="card"><h2>${esc(group.equipment)}</h2>${group.items.map((item) => {
        const missing = !locked && !touchedMissing.includes(item.key) && !checkItemFilledForUi(item, inspection);
        return `<div class="check-item${missing ? ' is-missing' : ''}" data-missing-key="${esc(item.key)}" data-missing-node="${esc(name)}">${checkControl(item, inspection, locked)}</div>`;
      }).join('')}</section>`).join('')}
      <section class="card">
        <h2>阶段记录</h2>
        <div class="label-line">数据来源</div>
        <div class="choice">${DATA_SOURCES.map((source) => `<button type="button" class="${stageSources.includes(source) ? 'on' : ''}" data-source="${esc(source)}" ${locked ? 'disabled' : ''}>${esc(source)}</button>`).join('')}</div>
        ${stageSources.includes('缺失') ? '<p class="note">缺失数据不能按正常处理，本节点低风险会升为中风险。</p>' : ''}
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
        ` : `<p class="note">${previousAnswerMissing
          ? '请先确认上一节点风险是否已解除/处理，再生成风险等级。'
          : '完成本节点检查后，系统给出风险等级。'}</p>`}
      </section>
      <div><button class="btn" type="submit" ${locked ? 'disabled' : ''}>${locked ? '已提交' : '提交'}</button></div>
    </form>
  `;
}

/**
 * 偏差项结论的一句话判定。渲染和输入时即时刷新都走这里，
 * 保证「填完立刻看到判定」和「重新渲染后的判定」是同一套逻辑。
 */
function deviationVerdictHtml(item, value, reference, locked = false) {
  const result = computeDeviation(item.key, value, reference);
  const missingRef = !reference;
  if (result) {
    return `<div class="dev-verdict ${result.deviated ? 'bad' : 'ok'}">${
      result.deviated ? '偏离' : '正常'
    } · 偏差 ${result.percent > 0 ? '+' : ''}${result.percent.toFixed(1)}%（容许 ±${result.tolerancePercent}%）</div>`;
  }
  if (missingRef) {
    const configName = '机舱燃油+动力系统配置';
    if (locked) {
      return `<div class="dev-verdict warn">正常值未配置，无法判定。请到「设置 → ${configName}」填写设定值。</div>`;
    }
    return `<button type="button" class="dev-verdict warn dev-verdict-link" data-equipment-link="1">正常值未配置，无法判定。点击前往「设置 → ${configName}」填写设定值。</button>`;
  }
  return '<div class="dev-hint">填写实测值后自动判定</div>';
}

/** 检查项当前是否已经填写（用于未填项红色提示，不替代提交校验）。 */
function checkItemFilledForUi(item, inspection) {
  if (!inspection) return false;
  if (item.deviation || item.plain) {
    return String(inspection.numericValues?.[item.key] || '').trim() !== '';
  }
  if (item.numeric) {
    return String(inspection.numericValues?.[item.key] || '').trim() !== ''
      && String(inspection.choiceValues?.[item.key] || '').trim() !== '';
  }
  return String(inspection.choiceValues?.[item.key] || '').trim() !== '';
}

function checkControl(item, inspection, locked) {
  const disabled = locked ? 'disabled' : '';
  // 偏差项：只填实测值，正常值从设备配置带入且只读，结论由公式算
  if (item.deviation) {
    const spec = DEVIATION_SPECS[item.key];
    const value = inspection.numericValues?.[item.key] || '';
    const reference = resolveReference(inspection, item.key);
    const missingRef = !reference;
    const verdict = deviationVerdictHtml(item, value, reference, locked);
    return `<div class="dev-row" data-deviation-row="${item.key}" data-reference="${esc(reference)}">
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
    </div><div data-deviation-verdict="${item.key}">${verdict}</div>`;
  }
  if (item.plain) {
    const value = inspection.numericValues?.[item.key] || '';
    if (item.referenceFrom) {
      const reference = resolveReference(inspection, item.key);
      const missingRef = !reference;
      return `<div class="dev-row" data-reference-row="${item.key}">
        <div class="dev-cell">
          <div class="dev-label">${esc(item.measuredLabel || '实测值')}</div>
          <div class="dev-input"><input name="num-${item.key}" inputmode="decimal" value="${esc(value)}" placeholder="请输入" ${disabled} /><span>${esc(item.unit || '')}</span></div>
        </div>
        <div class="dev-cell">
          <div class="dev-label">${esc(item.referenceLabel || '设定值')} <span class="dev-lock">只读</span></div>
          <div class="dev-input readonly"><span class="dev-ref">${missingRef ? '未配置' : esc(reference)}</span>${
            missingRef ? '' : `<span>${esc(item.unit || '')}</span>`
          }</div>
        </div>
      </div>`;
    }
    return `<label>${esc(item.item)}（${esc(item.unit || '')}）<input name="num-${item.key}" inputmode="decimal" value="${esc(value)}" ${disabled} /></label>`;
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
      const accessible = ctx.readOnly || (session.fuelSystem && index <= firstOpenNode(session));
      const at = session.inspectionCompletedAt?.[name];
      const scheduled = dateAfterHours(session.createdAt, times[index] || 0);
      const nodeState = done ? 'done' : accessible ? 'current' : 'pending';
      const stateLabel = done ? '已完成' : accessible ? '进行中' : '未完成';
      return `<button class="list-row node-row-${nodeState}" data-open-node="${index}" ${accessible ? '' : 'disabled'}>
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

function equipmentSetpointText(item) {
  if (item.id === 'sensor') {
    return [
      String(item.temperatureSetpoint || '').trim() ? `温度 ${String(item.temperatureSetpoint).trim()} ℃` : '',
      String(item.pressureSetpoint || '').trim() ? `压力 ${String(item.pressureSetpoint).trim()} MPa` : '',
      String(item.viscositySetpoint || '').trim() ? `黏度 ${String(item.viscositySetpoint).trim()} cSt` : '',
    ].filter(Boolean).join('；');
  }
  return String(item.setpoint || '').trim()
    ? `${item.setpoint}${item.unit ? ` ${item.unit}` : ''}`
    : '';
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
    .filter((item) => [
      item.spec,
      item.setpoint,
      item.temperatureSetpoint,
      item.pressureSetpoint,
      item.viscositySetpoint,
      item.status,
      item.lastService,
      item.remark,
    ].some((value) => String(value || '').trim()))
    .map((item) => [
      item.name,
      equipmentSetpointText(item) || '未记录',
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
          title: '机舱燃油+动力系统配置',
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
    const risk = inspection && inspectionComplete(inspection, !!session.bdnPhoto, session)
      ? riskOf(inspection, name, session)
      : null;
    const resolution = nodeRiskResolution(session, index, risk);
    const factorRows = !risk
      ? [['未记录', '未记录', '未记录', '未记录']]
      : risk.factors.length
        ? risk.factors.map((factor) => [factor.equipment, factor.title, factor.detail, factor.advice || '未记录'])
        : [['—', '未发现风险因素', '—', '继续按计划监视。']];
    blocks.push({
      title: name,
      note: `计划时间 ${formatDateTimeShort(planned)} · 提交时间 ${submittedAt ? formatDateTimeShort(submittedAt) : '未记录'}`,
      fields: [
        {
          label: '数据来源',
          value: Array.isArray(stage.dataSource)
            ? stage.dataSource.join('、') || '未记录'
            : stage.dataSource || '未记录',
        },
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
          rows: checksFor(session).map((item) => [item.equipment, item.item, inspectionText(item, inspection)]),
        },
      ],
      // 打印在阶段最末尾：保留本阶段原始风险警告，同时说明是否已被下一节点解除。
      footer: [
        { label: '本阶段风险是否已解决', value: resolution },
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
      ${current.sheet.blocks.map((block) => `<h3>${esc(block.title)}</h3>${block.note ? `<p class="record-meta">${esc(block.note)}</p>` : ''}${block.fields ? `<table class="record-table"><tbody>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</tbody></table>` : ''}${(block.tables || []).map(sheetTable).join('')}${(block.footer || []).map((field) => `<table class="record-table"><tbody><tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr></tbody></table>`).join('')}`).join('')}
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
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(sheet.title)}</title><style>p,td,th{white-space:pre-line}</style></head><body><h1>${esc(sheet.title)}</h1><p>状态 ${esc(sheet.status)} · 开始于 ${esc(sheet.startedAt)}</p>${sheet.blocks.map((block) => `<h2>${esc(block.title)}</h2>${block.note ? `<p>${esc(block.note)}</p>` : ''}${block.fields ? `<table>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</table>` : ''}${tables(block)}${(block.footer || []).map((field) => `<table><tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr></table>`).join('')}`).join('')}<p>燃油信息暂不列入。</p></body></html>`;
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
  const risk = inspection ? displayRiskOf(inspection, name, session) : null;
  const recordedAt = name ? session.inspectionCompletedAt?.[name] : null;
  return `
    ${header(ctx.readOnly ? '历史风险评估' : '当前风险因素')}
    ${ctx.readOnly ? `<div class="chips">${names.map((nodeName, nodeIndex) => `<button type="button" class="${nodeIndex === index ? 'on' : ''}" data-risk-node="${nodeIndex}">${esc(nodeName)}</button>`).join('')}</div>` : ''}
    ${risk ? `
      <section class="risk-hero ${risk.rank}">
        <h2>${esc(risk.label)}</h2>
        <p>安全评价：${esc(risk.safety)} · ${risk.resolved
          ? `风险已由「${esc(risk.resolvedBy)}」节点解除`
          : `风险${esc(risk.closed)} · R = ${risk.score.toFixed(2)}`}</p>
        <p>${risk.resolved
          ? `该节点原风险已由后续节点「${esc(risk.resolvedBy)}」确认解除。`
          : `${esc(name)} 的检查结果记录了 ${risk.factors.length} 项风险因素。`}</p>
        ${recordedAt ? `<p class="note">最近更新 ${esc(formatDateTimeShort(recordedAt))}</p>` : ''}
      </section>
      <div class="section-label">${risk.resolved ? '风险因素（已解除）' : `当前风险因素（${risk.factors.length} 项）`}</div>
      ${risk.factors.length ? `<div class="factor-list">${risk.factors.map((factor) => `
        <div class="factor">
          <div class="factor-equipment">${esc(factor.equipment)}</div>
          <div class="factor-title">${esc(factor.title)}</div>
          <div class="factor-detail">${esc(factor.detail)}</div>
          ${factor.advice ? `<div class="factor-advice">${esc(factor.advice)}</div>` : ''}
        </div>
      `).join('')}</div>` : `<div class="card"><p>${risk.resolved
        ? '该节点风险已在后续节点确认解除。'
        : '本节点各项检查结果均未触发异常条件。'}</p></div>`}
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
    // 燃油系统类型已并入设备配置页。
    openPage('equipment', { edit: true });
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
  state.missingTouched = {};
  localStorage.removeItem(KEY + ':bdn');
  save();
  openPage('time');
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
  // 流程详情页的节点行。属性名不能叫 data-node：检查页的 <form data-form="inspect" data-node="N">
  // 也带这个属性，而点击表单内部任何控件都会冒泡到表单，导致每点一次就重复入栈一层。
  app.querySelectorAll('[data-open-node]').forEach((node) => {
    node.addEventListener('click', () => {
      if (node.disabled) return;
      openPage(`node/${node.dataset.openNode}`, ctx.readOnly ? { historyId: ctx.historyId } : { edit: true });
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
  // 点到遮罩本身（不是弹窗内容）时关闭弹窗，否则这层全屏蒙层会挡住「返回」，看起来像卡死。
  app.querySelector('[data-backdrop]')?.addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeDialog();
  });
  app.querySelector('[data-action="back"]')?.addEventListener('click', leavePage);
  app.querySelector('[data-action="save-sheet"]')?.addEventListener('click', saveProcessSheet);
  app.querySelector('[data-action="start"]')?.addEventListener('click', startFlow);
  // 按钮写的是「查看船舶资料」，就只做这件事。
  // 风险因素有自己的入口（流程详情 → 风险评估），不能在这里按"有没有检查记录"偷换目的地。
  app.querySelector('[data-action="vessel-card"]')?.addEventListener('click', () => {
    openPage('vessel');
  });
  app.querySelector('[data-action="open-flow"]')?.addEventListener('click', () => {
    if (state.session) openPage('flow');
  });
  app.querySelector('[data-action="guide"]')?.addEventListener('click', () => {
    showDialog({
      title: '了解本应用',
      message: [
        '1. 记录航次、船舶静态资料和机舱燃油+动力系统配置，这些资料可以留给下一航次再改。',
        '2. 按航行计划设置关键节点：换油前、换油中、换油后，以及进江关键节点。节点不少于 6 个，可在换油后之后直接添加。',
        '3. 每个节点记录设备参数、数据来源和本阶段事件。缺失数据不能按正常处理。',
        '4. 上一节点的故障还没解决时，本节点按高风险提示，并给出处置方向。',
        '5. 每个节点提交后自动生成风险等级、可能的危险和预防措施。',
        '6. 到理论结束时间后进入历史记录，记录表按阶段保留风险因素和检查记录，供船员和船公司复盘。',
      ].join('\n'),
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
      message: '将删除船舶基础信息、机舱燃油+动力系统配置、进行中的换油流程及其照片，以及全部换油历史记录。此操作不可撤销。',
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
  app.querySelector('[data-form="vessel"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const data = Object.fromEntries(new FormData(event.target).entries());
    // 时间控件提交的是 ISO 写法（2026-12-13T14:00），存档和记录表统一用空格分隔。
    VESSEL_FIELDS.forEach(([key, , , , control]) => {
      if (control && key in data) data[key] = fromControlValue(control, data[key]);
    });
    state.vessel = data;
    save();
    back();
  });
  app.querySelector('[data-form="equipment"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const data = Object.fromEntries(new FormData(event.target).entries());
    state.equipment = mergeEquipmentFields(state.equipment || blankEquipment(), data);
    // 自动化能力清单由设备配置推导，这里顺手同步进会话，避免两处不一致。
    syncFuelSystem(state.session);
    save();
    render();
    scrollToTop();
    showToast('已保存。已填写的设定值将用于偏差判定；没有的设备请保持留空，该项不参与风险评估。');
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
        state.equipment = mergeEquipmentFields(
          state.equipment,
          Object.fromEntries(new FormData(form).entries()),
        );
      }
      save();
      render();
    });
  });
  // 「本船是否有该设备」：选「否」收起该设备的填写区，不影响其它设备已填内容。
  app.querySelectorAll('[data-equip-installed]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const id = node.dataset.equipInstalled;
      const installed = node.dataset.value === '是';
      // 先记住输入框里已填但还没保存的内容，避免重绘丢数据
      const form = app.querySelector('[data-form="equipment"]');
      const captured = form
        ? mergeEquipmentFields(state.equipment || blankEquipment(), Object.fromEntries(new FormData(form).entries()))
        : state.equipment || blankEquipment();
      state.equipment = captured.map((row) => (row.id === id ? { ...row, installed } : row));
      syncFuelSystem(state.session);
      save();
      render();
    });
  });
  // 没有对应设备的三个自动化问题：直接存在 extraQuestions 里。
  app.querySelectorAll('[data-extra-question]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const key = node.dataset.extraQuestion;
      const value = node.dataset.value;
      // 先记住输入框里已填但还没保存的内容，避免重绘丢数据
      const form = app.querySelector('[data-form="equipment"]');
      if (form) {
        state.equipment = mergeEquipmentFields(
          state.equipment || blankEquipment(),
          Object.fromEntries(new FormData(form).entries()),
        );
      }
      state.extraQuestions = state.extraQuestions || {};
      const current = state.extraQuestions[key];
      const next = value === '是';
      state.extraQuestions[key] = current === next ? undefined : next;
      syncFuelSystem(state.session);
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
    if (!(S_ls >= 0 && S_ls <= S_LIMIT)) {
      showDialog({
        title: '硫含量不符合要求',
        message: `新低硫油硫含量必须在 0 到 ${S_LIMIT}% 之间（含 ${S_LIMIT}%），当前填的是 ${data.S_ls || 0}%。`,
        buttons: [{ text: '知道了', action: 'close' }],
      });
      return;
    }
    // 换油是把高硫油换成低硫油，反过来的输入说明数据填错了。
    if (!(S_hs > S_ls)) {
      showDialog({
        title: '硫含量填反了',
        message: `原高硫油硫含量（${data.S_hs || 0}%）应高于新低硫油（${data.S_ls || 0}%）。`,
        buttons: [{ text: '知道了', action: 'close' }],
      });
      return;
    }
    const T = calculateT(V, C, S_hs, S_ls);
    // 低硫油硫含量允许 0（无硫燃油），其余参数必须大于 0。
    if (![V, C, S_hs, T].every((value) => Number.isFinite(value) && value > 0)
      || !Number.isFinite(S_ls)) {
      showDialog({ title: '无法计算', message: '请填写大于 0 的 V、C、S_hs，且高硫油硫含量应高于低硫油。', buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    if (!state.session) {
      const now = new Date().toISOString();
      state.session = { createdAt: now, updatedAt: now, inspections: {}, inspectionCompletedAt: {}, bdnPhoto: '' };
    }
    state.session.formulaParams = { V, C, S_hs, S_ls, T };
    save();
    // 保存后停在当前页，只刷新右侧的建议换油时间，不跳首页也不进下一个节点。
    const resultBox = app.querySelector('[data-time-result]');
    if (resultBox) resultBox.textContent = Number.isFinite(T) ? formatTime(T) : '—';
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
    state.nodeDraft = {
      count,
      names: namesFor(count),
      // 新的进江节点默认 0，由船员按计划填写。
      times: Array.from({ length: count }, (_, index) => (
        index < draft.count ? draft.times[index] : 0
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
    if (times.some((time) => !Number.isFinite(time) || time < 0 || time > NODE_TIME_MAX)) {
      showDialog({ title: '时间不正确', message: `每个值都必须是不小于 0 且不超过 ${NODE_TIME_MAX} 的小时数。`, buttons: [{ text: '知道了', action: 'close' }] });
      return;
    }
    const kept = {};
    names.forEach((name) => {
      if (state.session.inspections?.[name]) kept[name] = state.session.inspections[name];
    });
    const phaseTotal = roundHours(
      Number(times[0] || 0) + Number(times[1] || 0) + Number(times[2] || 0),
    );
    state.session.keyNodes = { count, names, times: storedTimesFromDisplay(times) };
    if (state.session.formulaParams) state.session.formulaParams.T = phaseTotal;
    state.session.inspections = kept;
    state.nodeDraft = null;
    // 燃油系统自动化清单已并入设备配置，这里直接按设备配置推导后进入第一个节点。
    syncFuelSystem(state.session);
    save();
    const next = firstOpenNode(state.session);
    advance(next >= names.length ? 'flow' : `node/${next}`);
  });
  app.querySelector('[data-file="bdn"]')?.addEventListener('change', (event) => {
    readFile(event.target.files[0], (url) => {
      state.session.bdnPhoto = url;
      save();
      render();
    });
  });
  /**
   * 偏差项填完立即刷新判定。
   * 只更新那一项的结论区，不重绘整页 —— 重绘会打断输入、丢失还没提交的内容。
   */
  app.querySelectorAll('[data-deviation-row]').forEach((row) => {
    const key = row.dataset.deviationRow;
    const reference = row.dataset.reference || '';
    const input = row.querySelector(`input[name="num-${key}"]`);
    const verdictBox = app.querySelector(`[data-deviation-verdict="${key}"]`);
    if (!input || !verdictBox) return;
    const item = CHECKS.find((check) => check.key === key);
    if (!item) return;
    input.addEventListener('input', () => {
      const form = app.querySelector('[data-form="inspect"]');
      const index = form ? Number(form.dataset.node) : -1;
      const nodeName = ctx.session?.keyNodes?.names?.[index];
      const locked = ctx.readOnly || !!ctx.session?.inspectionCompletedAt?.[nodeName];
      verdictBox.innerHTML = deviationVerdictHtml(item, input.value.trim(), reference, locked);
    });
  });
  // 黄色“正常值未配置”提示条整体可点击，跳到机舱燃油+动力系统配置。
  app.querySelectorAll('[data-deviation-verdict]').forEach((box) => {
    box.addEventListener('click', (event) => {
      const link = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-equipment-link]')
        : null;
      if (!link || ctx.readOnly) return;
      const form = app.querySelector('[data-form="inspect"]');
      if (!form) return;
      const index = Number(form.dataset.node);
      const nodeName = ctx.session?.keyNodes?.names?.[index];
      // 未提交的节点先保存当前录入内容，再跳转到配置页。
      if (nodeName && !ctx.session?.inspectionCompletedAt?.[nodeName]) {
        captureInspectForm(index);
      }
      openPage('equipment', { edit: true });
    });
  });
  /** 把检查表单里的数值和阶段事件写回会话。 */
  function captureInspectForm(index) {
    const form = app.querySelector('[data-form="inspect"]');
    const name = state.session.keyNodes.names[index];
    if (!form) return name;
    let inspection = state.session.inspections[name] || blankInspection();
    checksFor(state.session).filter((item) => item.numeric).forEach((item) => {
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

  /**
   * 返回上一页。检查页里已经填了但还没提交的实测值和阶段事件要先写回会话，
   * 否则一按返回，这些录入内容就随重绘丢掉了。
   *
   * 已提交的节点不能走这一步：提交后记录就冻结了，再跑一次 applyDerivedFlags
   * 会拿当前设备配置重算，等于改写了当时定下的结论。
   */
  function leavePage() {
    const top = state.stack[state.stack.length - 1];
    const route = String(top?.route || '');
    if (route.startsWith('node/') && !ctx.readOnly && state.session?.keyNodes) {
      const index = Number(route.split('/')[1]);
      const name = state.session.keyNodes.names[index];
      if (Number.isInteger(index) && index >= 0 && name
        && !state.session.inspectionCompletedAt?.[name]) {
        captureInspectForm(index);
      }
    }
    back();
  }

  app.querySelectorAll('[data-prev-risk]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const form = app.querySelector('[data-form="inspect"]');
      if (!form) return;
      const index = Number(form.dataset.node);
      const name = captureInspectForm(index);
      const value = node.dataset.prevRisk === 'yes';
      state.session.stageRecords = state.session.stageRecords || {};
      state.session.stageRecords[name] = {
        ...(state.session.stageRecords[name] || {}),
        prevRiskResolved: value,
      };
      save();
      render();
    });
  });

  app.querySelectorAll('[data-source]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      const index = Number(app.querySelector('[data-form="inspect"]').dataset.node);
      const name = captureInspectForm(index);
      state.session.stageRecords = state.session.stageRecords || {};
      const current = state.session.stageRecords[name] || {};
      const selected = Array.isArray(current.dataSource)
        ? current.dataSource
        : current.dataSource
          ? [current.dataSource]
          : [];
      const source = node.dataset.source;
      const next = selected.includes(source)
        ? selected.filter((item) => item !== source)
        : [...selected, source];
      state.session.stageRecords[name] = {
        ...current,
        dataSource: next,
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
    if (previousRiskAnswerMissing(state.session, index)) {
      showDialog({
        title: '上一节点风险未确认',
        message: '请先在页面上方选择上一节点风险是否已解除/处理。',
        buttons: [{ text: '知道了', action: 'close' }],
      });
      return;
    }
    let inspection = state.session.inspections[name] || blankInspection();
    // 偏差项缺正常值就没有判定依据，不能按正常放过去
    const unresolved = checksFor(state.session)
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
          .join('、')}。请先到「设置 → 机舱燃油+动力系统配置」填写对应设定值。`,
        buttons: [
          { text: '取消', ghost: true, action: 'close' },
          { text: '去机舱燃油+动力系统配置', action: 'open-equipment' },
        ],
      });
      return;
    }
    save();
    if (!inspectionComplete(inspection, !!state.session.bdnPhoto, state.session)) {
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
  // 未填项先标红；点进输入框后取消红色，提交时仍由完整度校验拦截。
  app.querySelectorAll('.check-item.is-missing input, .check-item.is-missing select, .check-item.is-missing textarea').forEach((input) => {
    input.addEventListener('focus', () => {
      const box = input.closest('.check-item');
      if (!box) return;
      box.classList.remove('is-missing');
      const key = box.dataset.missingKey;
      const nodeName = box.dataset.missingNode;
      if (!key || !nodeName) return;
      state.missingTouched = state.missingTouched || {};
      const touched = state.missingTouched[nodeName] || [];
      if (!touched.includes(key)) {
        state.missingTouched[nodeName] = [...touched, key];
      }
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
    resetToHome();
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
    resetToHome({ cancelSession: true });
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


boot().catch((error) => {
  console.error('[boot] failed', error);
  serverSyncReady = true;
  render();
});
