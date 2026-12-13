/** 船时校正。正数表示船时比手机时间快。 */
export function parseOffsetHours(value: string | undefined): number {
  const parsed = Number((value ?? '').trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

export function shiftIso(value: string, offsetHours: number): string {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time) || offsetHours === 0) return value;
  return new Date(time + offsetHours * 3600000).toISOString();
}
