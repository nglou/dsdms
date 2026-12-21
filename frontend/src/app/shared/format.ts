const MANILA = 'Asia/Manila';
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000; // Asia/Manila is UTC+8 all year, no DST.

function grouped(v: number, decimals: number): string {
  return new Intl.NumberFormat('en-PH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(v);
}

/** `₱310,000.00`; negatives as `-₱0.50`; `—` for null. */
export function formatPeso(v: number | null): string {
  if (v === null || v === undefined) {
    return '—';
  }
  const text = grouped(Math.abs(v), 2);
  const negative = v < 0 && Number(text.replace(/,/g, '')) !== 0;
  return `${negative ? '-' : ''}₱${text}`;
}

/** Price per litre, 4 decimals, no symbol: `62.5000`; `—` for null. */
export function formatPrice(v: number | null): string {
  return v === null || v === undefined ? '—' : grouped(v, 4);
}

/** Trimmed text, or `null` when blank. */
export function blankToNull(v: string): string | null {
  return v.trim() === '' ? null : v.trim();
}

/** `35,500` */
export function formatInt(v: number): string {
  return grouped(v, 0);
}

/** `+20,000`, `-150`, `0`. */
export function formatSignedInt(v: number): string {
  return `${v > 0 ? '+' : ''}${formatInt(v)}`;
}

/** `35,500 L` */
export function formatLitres(v: number): string {
  return `${formatInt(v)} L`;
}

/** `PARTIAL` -> `Partial`, `AWAITING_APPROVAL` -> `Awaiting approval`; `null` -> a dash. */
export function humanize(value: string | null): string {
  if (value === null) {
    return '—';
  }
  const text = value.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Today's date in Manila as `yyyy-MM-dd`. */
export function manilaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** `yyyy-MM-dd` of an instant, in Manila. */
export function manilaDateOf(instant: string): string {
  return manilaToday(new Date(instant));
}

/** `HH:mm` of an instant, in Manila. */
export function manilaTimeOf(instant: string): string {
  return new Date(new Date(instant).getTime() + MANILA_OFFSET_MS).toISOString().slice(11, 16);
}

/** `12/21/2026 02:05 PM` (or `12/21/2026` without time), in Manila. */
export function formatManila(instant: string, withTime = true): string {
  const manila = new Date(new Date(instant).getTime() + MANILA_OFFSET_MS);
  const date = formatDate(manila.toISOString().slice(0, 10));
  if (!withTime) {
    return date;
  }
  const hour24 = manila.getUTCHours();
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const minute = String(manila.getUTCMinutes()).padStart(2, '0');
  return `${date} ${String(hour12).padStart(2, '0')}:${minute} ${hour24 < 12 ? 'AM' : 'PM'}`;
}

/** A Manila date (`yyyy-MM-dd`) and time (`HH:mm`) as an ISO UTC instant. */
export function manilaToInstant(date: string, time: string): string {
  return new Date(`${date}T${time}:00+08:00`).toISOString();
}

/** Adds days to a `yyyy-MM-dd` date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (`yyyy-MM-dd`), `to` later is positive. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Signed price per litre with an explicit `+` from zero up: `+0.0000`, `-0.5000`. */
export function formatSignedPrice(v: number): string {
  return `${v >= 0 ? '+' : ''}${formatPrice(v)}`;
}

/** `11/27/2026` from a `yyyy-MM-dd` date; no time zone involved. */
export function formatDate(date: string): string {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}/${date.slice(0, 4)}`;
}

/** total = HALF_UP(unit price x litres) to 2 decimals, in integer arithmetic (prices have 4 decimals). */
export function totalOf(unitPrice: number, litres: number): number {
  const tenThousandths = Math.round(unitPrice * 10_000);
  return Math.floor((tenThousandths * litres + 50) / 100) / 100;
}
