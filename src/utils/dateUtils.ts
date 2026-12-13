import { ExpiryBucket } from '../types/fleet';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const NON_DATE_TOKENS = new Set([
  '',
  '*',
  'AV',
  'N/A',
  'NA',
  'NIL',
  '-',
  'NONE',
  'NOT APPLICABLE',
]);

/**
 * Checks if a cell string represents a valid ISO date (YYYY-MM-DD) or parseable date.
 */
export function parseFleetDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return toISODate(raw);
  }

  if (typeof raw === 'number' && raw > 20000 && raw < 90000) {
    // Excel serial date (epoch 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      return toISODateUTC(d);
    }
  }

  const str = String(raw).trim();
  if (!str || NON_DATE_TOKENS.has(str.toUpperCase())) {
    return null;
  }

  // Exact YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYMD(y, m, d)) {
      return `${y}-${pad2(m)}-${pad2(d)}`;
    }
  }

  // DD-MMM-YY or DD-MMM-YYYY or DD/MMM/YY
  const dmyTextMatch = /^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/.exec(str);
  if (dmyTextMatch) {
    const day = Number(dmyTextMatch[1]);
    const monIdx = SHORT_MONTHS.findIndex(
      (m) => m.toLowerCase() === dmyTextMatch[2].toLowerCase()
    );
    let year = Number(dmyTextMatch[3]);
    if (year < 100) year += 2000;
    if (monIdx >= 0 && isValidYMD(year, monIdx + 1, day)) {
      return `${year}-${pad2(monIdx + 1)}-${pad2(day)}`;
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyNumMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/.exec(str);
  if (dmyNumMatch) {
    const day = Number(dmyNumMatch[1]);
    const month = Number(dmyNumMatch[2]);
    let year = Number(dmyNumMatch[3]);
    if (year < 100) year += 2000;
    if (isValidYMD(year, month, day)) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Native fallback
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 2000 && parsed.getFullYear() <= 2100) {
    return toISODate(parsed);
  }

  return null;
}

function isValidYMD(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toISODateUTC(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

export function formatDisplayDate(raw: string | undefined | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*' || trimmed.toUpperCase() === 'AV') {
    return trimmed || '—';
  }
  const iso = parseFleetDate(trimmed);
  if (!iso) return trimmed;
  const [y, m, d] = iso.split('-').map(Number);
  return `${pad2(d)}-${SHORT_MONTHS[m - 1]}-${y}`;
}

export function formatCompactDate(raw: string | undefined | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*' || trimmed.toUpperCase() === 'AV') {
    return trimmed || '—';
  }
  const iso = parseFleetDate(trimmed);
  if (!iso) return trimmed;
  const [y, m, d] = iso.split('-').map(Number);
  return `${pad2(d)}-${SHORT_MONTHS[m - 1]}-${String(y).slice(-2)}`;
}

export function getMonthBoundaries(month: number, year: number): {
  monthStart: string;
  monthEnd: string;
  nextMonthEnd: string;
  nextMonthLabel: string;
} {
  const monthStart = `${year}-${pad2(month + 1)}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const monthEnd = `${year}-${pad2(month + 1)}-${pad2(lastDay)}`;

  const nextMonthDate = new Date(year, month + 2, 0);
  const nextY = nextMonthDate.getFullYear();
  const nextM = nextMonthDate.getMonth() + 1;
  const nextLastDay = nextMonthDate.getDate();
  const nextMonthEnd = `${nextY}-${pad2(nextM)}-${pad2(nextLastDay)}`;
  const nextMonthLabel = `${SHORT_MONTHS[nextM - 1]} ${nextY}`;

  return { monthStart, monthEnd, nextMonthEnd, nextMonthLabel };
}

export function classifyExpiryDate(
  rawDate: string | undefined | null,
  month: number,
  year: number
): ExpiryBucket | null {
  const iso = parseFleetDate(rawDate);
  if (!iso) return null;

  const { monthStart, monthEnd, nextMonthEnd } = getMonthBoundaries(month, year);

  if (iso < monthStart) return 'Expired before month';
  if (iso >= monthStart && iso <= monthEnd) return 'Expiring in month';
  if (iso > monthEnd && iso <= nextMonthEnd) return 'Expiring next month';
  return 'Valid later';
}

export function calculateDaysInclusive(startISO: string, endISO: string): number {
  const s = parseFleetDate(startISO);
  const e = parseFleetDate(endISO);
  if (!s || !e) return 0;
  const startMs = Date.parse(`${s}T00:00:00Z`);
  const endMs = Date.parse(`${e}T00:00:00Z`);
  if (isNaN(startMs) || isNaN(endMs) || endMs < startMs) return 0;
  return Math.floor((endMs - startMs) / 86400000) + 1;
}

export function computeBreakdownDays(
  dateBD: string | undefined | null,
  closedDate: string | undefined | null,
  fallbackDays = 0,
  todayISO = toISODate(new Date())
): number {
  const startIso = parseFleetDate(dateBD);
  if (!startIso) return fallbackDays || 0;
  const endIso = parseFleetDate(closedDate);
  if (endIso) {
    return calculateDaysInclusive(startIso, endIso);
  }
  return calculateDaysInclusive(startIso, todayISO);
}

export function addMonthsISODate(
  rawDate: string | undefined | null,
  months = 4
): string {
  const iso = parseFleetDate(rawDate);
  if (!iso) return '';
  const [year, month, day] = iso.split('-').map(Number);
  const totalMonths = year * 12 + (month - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthZero = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(
    Date.UTC(targetYear, targetMonthZero + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${pad2(targetMonthZero + 1)}-${pad2(clampedDay)}`;
}
