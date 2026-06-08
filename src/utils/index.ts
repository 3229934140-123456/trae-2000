export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

export function formatDate(date: Date | number, format: string = 'YYYY-MM-DD'): string {
  const d = typeof date === 'number' ? new Date(date) : date;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');

  return format
    .replace('YYYY', String(year))
    .replace('MM', month)
    .replace('DD', day)
    .replace('HH', hours)
    .replace('mm', minutes)
    .replace('ss', seconds);
}

export function getMonthStart(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0).getTime();
}

export function getMonthEnd(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
}

export function getWeekStart(timestamp: number): number {
  const d = new Date(timestamp);
  const day = d.getDay();
  const diff = d.getDate() - day;
  return new Date(d.getFullYear(), d.getMonth(), diff, 0, 0, 0, 0).getTime();
}

export function getWeekEnd(timestamp: number): number {
  const d = new Date(timestamp);
  const day = d.getDay();
  const diff = d.getDate() - day + 6;
  return new Date(d.getFullYear(), d.getMonth(), diff, 23, 59, 59, 999).getTime();
}

export function getYearStart(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), 0, 1, 0, 0, 0, 0).getTime();
}

export function getYearEnd(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), 11, 31, 23, 59, 59, 999).getTime();
}

export function getDayStart(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

export function getDayEnd(timestamp: number): number {
  const d = new Date(timestamp);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
}

export function addDays(timestamp: number, days: number): number {
  const d = new Date(timestamp);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function addMonths(timestamp: number, months: number): number {
  const d = new Date(timestamp);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

export function addYears(timestamp: number, years: number): number {
  const d = new Date(timestamp);
  d.setFullYear(d.getFullYear() + years);
  return d.getTime();
}

export function addWeeks(timestamp: number, weeks: number): number {
  return addDays(timestamp, weeks * 7);
}

export function daysBetween(from: number, to: number): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((getDayStart(to) - getDayStart(from)) / msPerDay);
}

export function isSameDay(a: number, b: number): boolean {
  const d1 = new Date(a);
  const d2 = new Date(b);
  return d1.getFullYear() === d2.getFullYear()
    && d1.getMonth() === d2.getMonth()
    && d1.getDate() === d2.getDate();
}

export function isSameMonth(a: number, b: number): boolean {
  const d1 = new Date(a);
  const d2 = new Date(b);
  return d1.getFullYear() === d2.getFullYear() && d1.getMonth() === d2.getMonth();
}

export function roundToTwo(num: number): number {
  return Math.round(num * 100) / 100;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function groupBy<T, K extends keyof any>(arr: T[], key: (item: T) => K): Record<K, T[]> {
  return arr.reduce((result, item) => {
    const k = key(item);
    if (!result[k]) {
      result[k] = [];
    }
    result[k].push(item);
    return result;
  }, {} as Record<K, T[]>);
}

export function sumBy<T>(arr: T[], fn: (item: T) => number): number {
  return arr.reduce((sum, item) => sum + fn(item), 0);
}

export function averageBy<T>(arr: T[], fn: (item: T) => number): number {
  if (arr.length === 0) return 0;
  return sumBy(arr, fn) / arr.length;
}

export function maxBy<T>(arr: T[], fn: (item: T) => number): T | undefined {
  if (arr.length === 0) return undefined;
  return arr.reduce((max, item) => (fn(item) > fn(max) ? item : max));
}

export function minBy<T>(arr: T[], fn: (item: T) => number): T | undefined {
  if (arr.length === 0) return undefined;
  return arr.reduce((min, item) => (fn(item) < fn(min) ? item : min));
}
