const KEY = 'fuel-web-showcase-v4';
const S_LIMIT = 0.1;
const MIN_NODES = 6;
const MAX_NODES = 12;

const VESSEL_FIELDS = [
  ['shipName', '船名'],
  ['imoNumber', 'IMO 号'],
  ['shipType', '船型'],
  ['draft', '吃水（m）'],
  ['deadweight', '载重吨（t）'],
  ['engineModel', '主机型号'],
  ['nominalPower', '名义功率（kW）'],
  ['minStableRpm', '最低稳定转速（r/min）'],
  ['maxContinuousPower', '最大持续功率（kW）'],
  ['asternResponseTime', '倒车响应时间（s）'],
];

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
  { key: 'a3', equipment: '日用柜', item: '出口温度', unit: '℃', numeric: true },
  { key: 'a20', equipment: '三通阀', item: '是否在合适温度下操作', options: ['是', '否'] },
  { key: 'a21', equipment: '三通阀', item: '转换速度', options: ['缓慢', '一般', '较快'] },
  { key: 'a4', equipment: '滤器', item: '是否堵塞（压差过高）', options: ['正常', '堵塞'] },
  { key: 'a10', equipment: '供应泵', item: '压力', unit: 'MPa', numeric: true },
  { key: 'a11', equipment: '循环泵', item: '压力', unit: 'MPa', numeric: true },
  { key: 'a22', equipment: '加热器', item: '是否停止加热', options: ['是', '否'] },
  { key: 'a12', equipment: '加热器', item: '温度或黏度', unit: '℃', numeric: true },
  { key: 'a5', equipment: '精滤器', item: '是否堵塞', options: ['是', '否'] },
  { key: 'a6', equipment: '高压泵', item: '是否故障', options: ['正常', '漏油', '气穴'] },
  { key: 'a7', equipment: '主机', item: '排气温度', options: ['正常', '不正常'] },
  { key: 'a8', equipment: '主机', item: '转速（偏离 ±5%）', options: ['正常', '偏离'] },
  { key: 'a9', equipment: '主机', item: '负荷（下降 10%）', options: ['正常', '下降'] },
];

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
      if (parsed.demoVersion !== 4) return demoState();
      return parsed;
    }
  } catch { /* empty store */ }
  return demoState();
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
    session: null,
    history: [],
    savedSheets: {},
    certificateFields: [],
    certificateImage: '',
    tab: 'home',
    stack: [],
    demoVersion: 4,
  };
}

function demoSvg(title, lines) {
  const body = lines.map((line, index) => `<text x="40" y="${128 + index * 34}" font-size="22" fill="#1a4f86">${line}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="440"><rect width="100%" height="100%" fill="#f4efe4"/><rect x="18" y="18" width="684" height="404" fill="none" stroke="#1a4f86" stroke-width="3"/><text x="40" y="72" font-size="32" fill="#121212">${title}</text>${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DEMO_CERT = demoSvg('茂名石化柴油合格证', ['样品名称 0号车用柴油', '船名 远航 07', '共 22 项检测结果', '网页演示样张']);
const DEMO_BDN = demoSvg('BDN 燃油单据', ['船名 远航 07', 'IMO 9876543', '低硫柴油 8 t', '网页演示照片']);

const DEMO_VESSEL = {
  shipName: '远航 07',
  imoNumber: '9876543',
  shipType: '散货船',
  draft: '11.2',
  deadweight: '76000',
  engineModel: 'MAN B&W 6S50',
  nominalPower: '9480',
  minStableRpm: '78',
  maxContinuousPower: '8900',
  asternResponseTime: '18',
};

function demoInspection(index) {
  const numbers = {
    a3: ['46.2', '51.8', '57.4', '60.6', '63.1', '65.8'],
    a10: ['0.46', '0.44', '0.42', '0.41', '0.40', '0.39'],
    a11: ['0.40', '0.39', '0.38', '0.37', '0.36', '0.35'],
    a12: ['91', '86', '79', '73', '68', '64'],
  };
  const choices = {
    b2: '无', a2: '正常', a3: '正常', a20: '是', a21: '一般', a4: '正常',
    a10: '正常', a11: '正常', a22: '是', a12: '正常', a5: '否', a6: '正常',
    a7: '正常', a8: '正常', a9: '正常',
  };
  let inspection = blankInspection();
  CHECKS.forEach((item) => {
    inspection = applyChoice(inspection, item, choices[item.key]);
    if (item.numeric) inspection.numericValues[item.key] = numbers[item.key][index] || numbers[item.key][0];
  });
  return inspection;
}

function demoSession(startedAt, bdnPhoto) {
  const V = 8;
  const C = 1.2;
  const S_hs = 0.5;
  const S_ls = 0.01;
  const T = calculateT(V, C, S_hs, S_ls);
  const names = namesFor(6);
  const times = defaultTimes(6, T);
  const inspections = {};
  const inspectionCompletedAt = {};
  const start = new Date(startedAt).getTime();
  names.forEach((name, index) => {
    inspections[name] = demoInspection(index);
    inspectionCompletedAt[name] = new Date(start + times[index] * 3600000 + 8 * 60000).toISOString();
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
    bdnPhoto,
  };
}

function demoClock(hour) {
  const date = new Date();
  date.setHours(hour, 0, 0, 0);
  if (date.getTime() > Date.now()) date.setDate(date.getDate() - 1);
  return date;
}

function demoState() {
  const current = demoSession(demoClock(8).toISOString(), DEMO_BDN);
  const archivedStart = new Date(demoClock(8).getTime() - 2 * 86400000);
  const archived = demoSession(archivedStart.toISOString(), 'saved');
  const completedAt = new Date(archivedStart.getTime() + 12 * 3600000).toISOString();
  const lastName = archived.keyNodes.names[archived.keyNodes.names.length - 1];
  const risk = riskOf(archived.inspections[lastName], lastName, archived);
  return {
    vessel: { ...DEMO_VESSEL },
    session: current,
    history: [{
      id: archived.createdAt,
      shipName: DEMO_VESSEL.shipName,
      startedAt: archived.createdAt,
      completedAt,
      t: archived.formulaParams.T,
      risk: `当前风险等级：${risk.label.replace('风险', '')}`,
      session: archived,
    }],
    savedSheets: {
      [archived.createdAt]: {
        fileName: '换油记录-远航 07-演示.html',
        savedAt: completedAt,
        uploadStatus: 'uploaded',
      },
    },
    certificateFields: [],
    certificateImage: DEMO_CERT,
    tab: 'home',
    stack: [],
    demoVersion: 4,
    demoFresh: true,
  };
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
  return !!state.vessel && VESSEL_FIELDS.every(([key]) => String(state.vessel[key] || '').trim());
}

function blankInspection() {
  return { choiceValues: {}, numericValues: {}, flags: {} };
}

function applyChoice(inspection, item, option) {
  const next = {
    choiceValues: { ...inspection.choiceValues, [item.key]: option },
    numericValues: { ...inspection.numericValues },
    flags: { ...inspection.flags },
  };
  if (item.key === 'b2') next.flags.b2 = option === '无';
  else if (item.key === 'a20') next.flags.a20 = option === '是';
  else if (item.key === 'a21') next.flags.a21 = option === '较快';
  else if (item.key === 'a22') next.flags.a22 = option === '是';
  else if (item.key === 'a6') next.flags.a6 = option !== '正常';
  else if (!item.numeric) {
    const normal = (option === '正常' && item.options.includes('正常')) || (option === '否' && item.options.includes('否'));
    next.flags[item.key] = !normal;
  }
  return next;
}

function inspectionComplete(inspection, bdnFilled) {
  if (!inspection || !bdnFilled) return false;
  return CHECKS.every((item) => {
    if (item.numeric) {
      return (inspection.choiceValues[item.key] || '').trim() && (inspection.numericValues[item.key] || '').trim();
    }
    return (inspection.choiceValues[item.key] || '').trim();
  });
}

function nodeDone(index, session = state.session) {
  if (!session?.keyNodes) return false;
  const name = session.keyNodes.names[index];
  return !!session.inspectionCompletedAt?.[name] && inspectionComplete(session.inspections?.[name], !!session.bdnPhoto);
}

function firstOpenNode(session = state.session) {
  const names = session?.keyNodes?.names ?? [];
  const index = names.findIndex((_, i) => !nodeDone(i, session));
  return index === -1 ? names.length : index;
}

function riskOf(inspection, nodeName, session = state.session) {
  if (!inspection) return null;
  const flags = inspection.flags || {};
  const triggered = [];
  if (flags.b2 === false) triggered.push('沉淀柜有大量沉淀');
  if (!session?.bdnPhoto) triggered.push('缺少 BDN 燃油照片');
  for (const item of CHECKS) {
    if (item.key === 'b2') continue;
    if (item.numeric) {
      if (inspection.choiceValues[item.key] === '偏离') triggered.push(`${item.equipment}${item.item}偏离`);
    } else if (itemHit(inspection, item.key)) {
      triggered.push(`${item.equipment}：${item.item}`);
    }
  }
  const d1 = session?.fuelSystem?.d1 ?? 1;
  const c1 = nodeName.startsWith('进江安全节点') ? 0.8 : 1;
  const penalties = {
    a2: -0.1, a3: -0.1, a4: -0.1, a5: -0.1, a6: -0.5, a7: -0.3, a8: -0.3, a9: -0.3,
    a10: -0.1, a11: -0.1, a12: -0.1, a20: -0.1, a21: -0.1, a22: -0.1,
  };
  let sumA = 1;
  for (const [key, value] of Object.entries(penalties)) {
    const hit = itemHit(inspection, key);
    if (hit) sumA += value;
  }
  const prodB = (session?.bdnPhoto ? 1 : 0) * (flags.b2 === false ? 0 : 1);
  const score = sumA * prodB * c1 * d1;
  if (triggered.length === 0) return { rank: 'low', label: '低风险', factors: [] };
  const rank = score >= 1.3 ? 'low' : score >= 0.8 ? 'medium' : 'high';
  const label = rank === 'low' ? '低风险' : rank === 'medium' ? '中风险' : '高风险';
  return { rank, label, factors: triggered };
}

function itemHit(inspection, key) {
  const flags = inspection.flags || {};
  if (key === 'a3' || key === 'a10' || key === 'a11' || key === 'a12') {
    return inspection.choiceValues[key] === '偏离';
  }
  if (key === 'a20' || key === 'a22' || key === 'b2') return flags[key] === false;
  return !!flags[key];
}

function currentRisk(session = state.session) {
  const names = session?.keyNodes?.names ?? [];
  let latest = null;
  names.forEach((name) => {
    if (session.inspections?.[name]) latest = { name, inspection: session.inspections[name] };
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

function stepCell(step, current, session) {
  const open = stepOpen(step, session);
  const hint = !open ? '未开放' : step.done ? '查看' : '进入';
  const cls = `pill-step ${step.done ? 'done' : ''} ${!step.done && step === current ? 'current' : ''} ${open ? 'can' : 'locked'}`;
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
        <b>拍照扫描</b>
        <span>选出照片后展示茂名合格证样张的分析项目和检测结果</span>
        <button type="button" class="btn" data-open="certificate">打开</button>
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
  const hasData = count > 0 || vesselReady() || !!state.session || !!(state.vessel && Object.values(state.vessel).some((value) => String(value || '').trim()));
  return `
    <h1 class="page-title">设置</h1>
    <div class="settings-grid">
      <section class="card">
        <h2>船舶资料</h2>
        <button class="list-row" data-open="vessel"><span>船舶基础信息</span></button>
      </section>
      <section class="card">
        <h2>拍照扫描</h2>
        <button class="list-row" data-open="certificate"><span>拍照扫描</span></button>
      </section>
      <section class="card">
        <h2>关于</h2>
        <div class="list-row"><span>应用版本</span><span>1.0.2</span></div>
        <button class="list-row" data-action="about"><span>关于本应用</span></button>
      </section>
      <section class="card">
        <h2>数据管理</h2>
        <button class="list-row" data-action="clear-history" ${count ? '' : 'disabled'}><span class="${count ? 'danger' : ''}">清除全部历史记录</span><span>${count ? `${count} 条` : '暂无'}</span></button>
        <button class="list-row" data-action="clear-all" ${hasData ? '' : 'disabled'}><span class="${hasData ? 'danger' : ''}">清除所有数据</span><span>${hasData ? '' : '暂无'}</span></button>
      </section>
    </div>
  `;
}

function stackView(top) {
  if (top.route === 'vessel') return vesselView();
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
  return `
    ${header('船舶基础信息')}
    <form class="card grid fields" data-form="vessel">
      ${VESSEL_FIELDS.map(([key, label]) => `<label>${label}<input name="${key}" value="${esc(vessel[key] || '')}" required /></label>`).join('')}
      <div><button class="btn" type="submit">保存</button></div>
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

function nodesView() {
  if (!ctx.session?.formulaParams) return `${header('新增填报记录')}<div class="card"><h2>暂时无法进入</h2><p>请先完成换油时间设置。</p></div>`;
  const config = nodeConfig();
  const locked = ctx.readOnly ? 'disabled' : '';
  return `
    ${header(ctx.readOnly ? '历史关键节点设置' : '新增填报记录')}
    <form class="card" data-form="nodes">
      <label>节点数量（6–12）<input name="count" type="number" min="6" max="12" step="1" value="${config.count}" ${locked} /></label>
      <div class="grid fields">
        ${config.names.map((name, index) => `<label>${esc(name)}（小时）<input name="time-${index}" inputmode="decimal" value="${config.times[index] ?? ''}" ${locked} /></label>`).join('')}
      </div>
      <button class="btn" type="submit" ${locked}>${ctx.edit ? '保存' : '继续'}</button>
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
  const groups = [];
  CHECKS.forEach((item) => {
    const last = groups[groups.length - 1];
    if (!last || last.equipment !== item.equipment) groups.push({ equipment: item.equipment, items: [item] });
    else last.items.push(item);
  });
  const photo = session.bdnPhoto || '';
  const photoBlock = photo.startsWith('data:')
    ? `<img class="preview" alt="BDN" src="${photo}" />`
    : photo ? '<div class="drop">已保存 BDN 燃油照片</div>' : '<div class="drop">还没有照片</div>';
  return `
    ${header(ctx.readOnly ? '历史设备检查记录' : '设备检查记录')}
    <p class="lede">${esc(name)} · 第 ${index + 1} / ${names.length} 个节点</p>
    <section class="card" style="margin-bottom:16px">
      <h2>BDN 燃油照片</h2>
      <p>全程只留一张。拍过之后，后面的节点不用再拍。</p>
      ${photoBlock}
      ${locked ? '' : '<div class="row" style="margin-top:12px"><label style="margin:0">选择照片<input type="file" accept="image/*" data-file="bdn" /></label></div>'}
    </section>
    <form class="grid" data-form="inspect" data-node="${index}">
      ${groups.map((group) => `<section class="card"><h2>${esc(group.equipment)}</h2>${group.items.map((item) => checkControl(item, inspection, locked)).join('')}</section>`).join('')}
      <div><button class="btn" type="submit" ${locked ? 'disabled' : ''}>${locked ? '已提交' : '提交'}</button></div>
    </form>
  `;
}

function checkControl(item, inspection, locked) {
  const disabled = locked ? 'disabled' : '';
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

function certificateView() {
  const fields = state.certificateImage ? DEMO_FIELDS : [];
  const status = state.scanning
    ? '正在展示样张结果…'
    : (fields.length ? '这是茂名合格证样张，共 22 项。没有识别这张照片，结果也不写入换油公式。' : '还没有演示结果。选出照片后，这里显示固定样张。');
  return `
    ${header('拍照扫描')}
    <p class="lede">拍摄或从相册选择照片。网页这里只做演示，选出照片后展示茂名合格证样张的分析项目和检测结果，不进行实际识别，也不写入换油公式。</p>
    <div class="split">
    <section class="card">
      ${state.certificateImage ? `<img class="preview" alt="已选择的合格证照片" src="${state.certificateImage}" />` : '<div class="drop">选择一张铺平的合格证，四角进入画面，避开反光和遮挡。</div>'}
      <div class="row" style="margin-top:12px">
        <button class="btn" type="button" data-pick="camera" ${state.scanning ? 'disabled' : ''}>拍摄</button>
        <button class="btn ghost" type="button" data-pick="album" ${state.scanning ? 'disabled' : ''}>相册</button>
        <input id="pick-camera" type="file" accept="image/*" capture="environment" hidden />
        <input id="pick-album" type="file" accept="image/*" hidden />
      </div>
      <p class="note" id="scan-status">${esc(status)}</p>
    </section>
    <section class="paper">
      <h2>检测结果</h2>
      <div class="note">不包含质量指标和试验方法</div>
      ${fields.length ? `<table class="sheet"><tbody>${fields.map((field) => `<tr><td>${esc(field.name)}</td><td>${esc(field.value)}</td></tr>`).join('')}</tbody></table>` : '<p>选择照片后，样张字段会列在这里。</p>'}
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
      const accessible = ctx.readOnly || (session.fuelSystem && index <= firstOpenNode(session));
      const at = session.inspectionCompletedAt?.[name];
      const scheduled = dateAfterHours(session.createdAt, times[index] || 0);
      return `<button class="list-row" data-node="${index}" ${accessible ? '' : 'disabled'}><span class="row-main">${esc(name)}　+${esc(formatTime(times[index] || 0))}<small>计划时间 ${esc(formatDateTimeShort(scheduled))}</small><small>${at ? `填写时间 ${esc(formatDateTimeShort(at))}` : accessible ? '等待填写' : '完成前一节点后开放'}</small></span><span>${done ? '已完成' : accessible ? '填写' : '未开放'}</span></button>`;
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
  const checks = CHECKS.filter((item) => item.key !== 'b1' && !String(item.item).includes('燃油信息') && !String(item.item).includes('BDN'));
  const nodeRows = names.length ? names.map((name, index) => {
    const submittedAt = session.inspectionCompletedAt?.[name];
    const planned = dateAfterHours(session.createdAt, times[index] || 0);
    return [name, `${formatDateTimeShort(planned)}（+${formatTime(times[index] || 0)}）`, submittedAt ? formatDateTimeShort(submittedAt) : '未记录'];
  }) : [['未记录', '未记录', '未记录']];
  const blocks = [
    {
      title: '船舶资料',
      fields: VESSEL_FIELDS.map(([key, label]) => ({ label: label.replace(/（.*）/, ''), value: String(vessel?.[key] || '').trim() || '未记录' })),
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
      table: { columns: ['节点', '计划时间', '提交时间'], rows: nodeRows },
    },
    {
      title: '燃油系统',
      table: {
        columns: ['项目', '记录'],
        rows: FUEL_QUESTIONS.map(([key, label]) => {
          const answer = session.fuelSystem?.checklist?.[key];
          return [label, answer === true ? '是' : answer === false ? '否' : '未记录'];
        }),
      },
    },
  ];
  names.forEach((name, index) => {
    const planned = dateAfterHours(session.createdAt, times[index] || 0);
    const submittedAt = session.inspectionCompletedAt?.[name];
    blocks.push({
      title: name,
      note: `计划时间 ${formatDateTimeShort(planned)} · 提交时间 ${submittedAt ? formatDateTimeShort(submittedAt) : '未记录'}`,
      table: {
        columns: ['设备', '检查项目', '记录'],
        rows: checks.map((item) => [item.equipment, item.item, inspectionText(item, session.inspections?.[name])]),
      },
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
  return `<table class="record-table"><thead><tr>${table.columns.map((column) => `<th>${esc(column)}</th>`).join('')}</tr></thead><tbody>${table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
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
      ${current.sheet.blocks.map((block) => `<h3>${esc(block.title)}</h3>${block.note ? `<p class="record-meta">${esc(block.note)}</p>` : ''}${block.fields ? `<table class="record-table"><tbody>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</tbody></table>` : ''}${sheetTable(block.table)}`).join('')}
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
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${esc(sheet.title)}</title></head><body><h1>${esc(sheet.title)}</h1><p>状态 ${esc(sheet.status)} · 开始于 ${esc(sheet.startedAt)}</p>${sheet.blocks.map((block) => `<h2>${esc(block.title)}</h2>${block.note ? `<p>${esc(block.note)}</p>` : ''}${block.fields ? `<table>${block.fields.map((field) => `<tr><th>${esc(field.label)}</th><td>${esc(field.value)}</td></tr>`).join('')}</table>` : ''}${block.table ? `<table><tr>${block.table.columns.map((column) => `<th>${esc(column)}</th>`).join('')}</tr>${block.table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</table>` : ''}`).join('')}<p>燃油信息暂不列入。</p></body></html>`;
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
  const latestIndex = names.reduce((found, nodeName, nodeIndex) => (session.inspections?.[nodeName] ? nodeIndex : found), -1);
  const index = ctx.readOnly ? (Number.isInteger(state.riskNode) ? state.riskNode : names.length - 1) : latestIndex;
  const name = names[index] || '';
  const inspection = name ? session.inspections?.[name] : null;
  const risk = inspection ? riskOf(inspection, name, session) : null;
  return `
    ${header(ctx.readOnly ? '历史风险评估' : '当前风险因素')}
    ${ctx.readOnly ? `<div class="chips">${names.map((nodeName, nodeIndex) => `<button type="button" class="${nodeIndex === index ? 'on' : ''}" data-risk-node="${nodeIndex}">${esc(nodeName)}</button>`).join('')}</div>` : ''}
    <section class="card">
      <h2>${risk ? esc(risk.label) : '等待节点填写'}</h2>
      <p>${inspection ? `${esc(name)} 的检查结果记录了 ${risk.factors.length} 项风险因素。` : '填写检查结果后显示。'}</p>
      ${risk?.factors.length ? `<ul>${risk.factors.map((factor) => `<li>${esc(factor)}</li>`).join('')}</ul>` : ''}
    </section>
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


function showCertificateDemo(file) {
  if (state.scanning) return;
  readFile(file, (image) => {
    state.scanning = false;
    state.certificateImage = image;
    state.certificateFields = DEMO_FIELDS;
    state.scanMessage = '这是茂名合格证样张，共 22 项。没有识别这张照片，结果也不写入换油公式。';
    save();
    render();
  });
}

function captureNumerics() {
  const form = app.querySelector('[data-form="inspect"]');
  if (!form || !state.session?.keyNodes) return;
  const name = state.session.keyNodes.names[Number(form.dataset.node)];
  const current = state.session.inspections[name] || blankInspection();
  CHECKS.filter((item) => item.numeric).forEach((item) => {
    const input = form.querySelector(`[name="num-${item.key}"]`);
    if (input) current.numericValues[item.key] = input.value;
  });
  state.session.inspections[name] = current;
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
      message: '将删除船舶基础信息、进行中的换油流程及其照片，以及全部换油历史记录。此操作不可撤销。',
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
  app.querySelector('[data-pick="camera"]')?.addEventListener('click', () => app.querySelector('#pick-camera')?.click());
  app.querySelector('[data-pick="album"]')?.addEventListener('click', () => app.querySelector('#pick-album')?.click());
  app.querySelectorAll('#pick-camera, #pick-album').forEach((input) => {
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.value = '';
      if (file) showCertificateDemo(file);
    });
  });
  app.querySelector('[data-form="vessel"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    state.vessel = Object.fromEntries(new FormData(event.target).entries());
    save();
    back();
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
  app.querySelector('[data-form="nodes"] [name="count"]')?.addEventListener('change', (event) => {
    if (ctx.readOnly) return;
    const count = Math.min(MAX_NODES, Math.max(MIN_NODES, Number(event.target.value) || MIN_NODES));
    const fallback = defaultTimes(count, ctx.session.formulaParams.T);
    const previous = nodeConfig().times || [];
    state.nodeDraft = {
      count,
      names: namesFor(count),
      times: Array.from({ length: count }, (_, index) => previous[index] ?? fallback[index]),
    };
    render();
  });
  app.querySelector('[data-form="nodes"]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (ctx.readOnly) return;
    const count = Math.min(MAX_NODES, Math.max(MIN_NODES, Number(new FormData(event.target).get('count')) || MIN_NODES));
    const names = namesFor(count);
    const fallback = defaultTimes(count, state.session.formulaParams.T);
    const times = names.map((_, index) => {
      const field = event.target.querySelector(`[name="time-${index}"]`);
      return field ? Number(field.value || 0) : fallback[index];
    });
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
  app.querySelectorAll('[data-choice]').forEach((node) => {
    node.addEventListener('click', () => {
      if (ctx.readOnly || node.disabled) return;
      captureNumerics();
      const index = Number(app.querySelector('[data-form="inspect"]').dataset.node);
      const name = state.session.keyNodes.names[index];
      if (state.session.inspectionCompletedAt?.[name]) return;
      const item = CHECKS.find((check) => check.key === node.dataset.choice);
      const current = state.session.inspections[name] || blankInspection();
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
    const inspection = state.session.inspections[name] || blankInspection();
    CHECKS.filter((item) => item.numeric).forEach((item) => {
      inspection.numericValues[item.key] = event.target.querySelector(`[name="num-${item.key}"]`).value.trim();
    });
    state.session.inspections[name] = inspection;
    save();
    if (!inspectionComplete(inspection, !!state.session.bdnPhoto)) {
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
