export function formatTime(hours: number): string {
  if (hours <= 0) return '0分钟';
  let h = Math.floor(hours);
  let m = Math.floor((hours - h) * 60);
  if (m === 60) {
    h++;
    m = 0;
  }
  if (h === 0) return `${m}分钟`;
  if (m === 0) return `${h}小时`;
  return `${h}小时${m}分钟`;
}

/**
 * 将距计划完成时间的小时数格式化为倒计时文案。
 * 正数为剩余时间，负数为已超时间。
 */
export function formatCountdown(hours: number): string {
  if (!Number.isFinite(hours)) return '—';
  if (hours > 0) return `剩余 ${formatTime(hours)}`;
  if (hours === 0) return '已到时间';
  return `已超 ${formatTime(-hours)}`;
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * 格式化为 `YYYY-MM-DD`。
 */
export function formatDate(value: Date | string): string {
  const d = toDate(value);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * 格式化为 `HH:mm`。
 */
export function formatHourMinute(value: Date | string): string {
  const d = toDate(value);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * 格式化为 `YYYY-MM-DD HH:mm`，适用于中文界面的简短日期时间展示。
 */
export function formatDateTimeShort(value: Date | string): string {
  return `${formatDate(value)} ${formatHourMinute(value)}`;
}

/**
 * 格式化为 `YYYY-MM-DD HH:mm:ss`，适用于需要秒精度的详情展示或水印时间戳。
 */
export function formatTimestamp(value: Date | string): string {
  const d = toDate(value);
  return `${formatDate(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/**
 * 计算理论换油时间
 * @param V 系统内高硫油总量（管路容积 + 日用舱余量）
 * @param C 主机/发电机燃油消耗率
 * @param S_hs 原高硫油的硫含量
 * @param S_ls 新低硫油的硫含量
 * @param S_limit 目标限制硫含量
 * @returns 理论换油时间（小时）
 */
export function calculateT(
  V: number,
  C: number,
  S_hs: number,
  S_ls: number,
  S_limit = 0.1,
): number {
  const numerator = Math.abs(S_hs - S_ls);
  const denominator = Math.max(S_limit - S_ls, 0.001);
  if (numerator <= 0 || denominator <= 0 || C <= 0) return NaN;
  return (V / C) * Math.log(numerator / denominator);
}
