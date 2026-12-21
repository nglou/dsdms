import { Injectable, Provider } from '@angular/core';
import {
  DateAdapter,
  MAT_DATE_FORMATS,
  MAT_DATE_LOCALE,
  MatDateFormats,
} from '@angular/material/core';
import { manilaToday } from './format';

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const TYPED = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const INVALID = 'Invalid date';

const MONTHS_LONG = [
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
];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number, width = 2): string => String(n).padStart(width, '0');

/** Earliest and latest dates the app accepts; use as `[min]` and `[max]` so the calendar cannot leave them. */
export const MIN_DATE = '1900-01-01';
export const MAX_DATE = '9999-12-31';

function daysIn(year: number, month: number): number {
  // Date.UTC maps years 0-99 to 1900-1999, so set the year explicitly.
  const d = new Date(0);
  d.setUTCFullYear(year, month + 1, 0);
  return d.getUTCDate();
}

const clampYear = (year: number): number => Math.min(9999, Math.max(1, year));

/** True for a year the app accepts when typed or loaded (1900-9999; anything else is a typo). */
function inAppRange(year: number): boolean {
  return year >= 1900 && year <= 9999;
}

/** True when y/m(0-11)/d is a real calendar date in years 1-9999 (the calendar may page outside 1900-9999). */
function real(year: number, month: number, day: number): boolean {
  return (
    year >= 1 &&
    year <= 9999 &&
    month >= 0 &&
    month <= 11 &&
    day >= 1 &&
    day <= daysIn(year, month)
  );
}

function iso(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month + 1)}-${pad(day)}`;
}

/** Display formats for `MAT_DATE_FORMATS`: the strings are tokens understood by `IsoDateAdapter.format`. */
export const ISO_DATE_FORMATS: MatDateFormats = {
  parse: { dateInput: 'MM/DD/YYYY' },
  display: {
    dateInput: 'MM/DD/YYYY',
    monthYearLabel: 'MMM YYYY',
    dateA11yLabel: 'MMMM D, YYYY',
    monthYearA11yLabel: 'MMMM YYYY',
  },
};

/**
 * A Material date adapter whose date type is the `yyyy-MM-dd` string itself, so form controls, filters and
 * API code keep using the same strings. It shows and parses `MM/DD/YYYY` whatever the PC's locale is, and
 * does all date math in UTC so the browser's time zone never matters.
 */
@Injectable()
export class IsoDateAdapter extends DateAdapter<string> {
  override getYear(date: string): number {
    return Number(date.slice(0, 4));
  }

  override getMonth(date: string): number {
    return Number(date.slice(5, 7)) - 1;
  }

  override getDate(date: string): number {
    return Number(date.slice(8, 10));
  }

  override getDayOfWeek(date: string): number {
    return new Date(`${date}T00:00:00Z`).getUTCDay();
  }

  override getMonthNames(style: 'long' | 'short' | 'narrow'): string[] {
    return MONTHS_LONG.map((m) =>
      style === 'long' ? m : style === 'short' ? m.slice(0, 3) : m[0],
    );
  }

  override getDateNames(): string[] {
    return Array.from({ length: 31 }, (_, i) => String(i + 1));
  }

  override getDayOfWeekNames(style: 'long' | 'short' | 'narrow'): string[] {
    return DAYS_LONG.map((d) => (style === 'long' ? d : style === 'short' ? d.slice(0, 3) : d[0]));
  }

  override getYearName(date: string): string {
    return String(this.getYear(date));
  }

  override getFirstDayOfWeek(): number {
    return 0;
  }

  override getNumDaysInMonth(date: string): number {
    return daysIn(this.getYear(date), this.getMonth(date));
  }

  override clone(date: string): string {
    return date;
  }

  override createDate(year: number, month: number, date: number): string {
    if (month < 0 || month > 11) {
      throw Error(`Invalid month index "${month}". Month index has to be between 0 and 11.`);
    }
    if (date < 1) {
      throw Error(`Invalid date "${date}". Date has to be greater than 0.`);
    }
    // Material's multi-year view asks for whole 24-year pages, which can run past year 1 or 9999
    // when no [min]/[max] is set; clamp instead of throwing.
    const y = clampYear(year);
    if (!real(y, month, date)) {
      throw Error(`Invalid date "${date}" for month with index "${month}".`);
    }
    return iso(y, month, date);
  }

  override today(): string {
    return manilaToday();
  }

  override parse(value: unknown): string | null {
    if (value === null || value === undefined) {
      return null;
    }
    if (typeof value !== 'string') {
      return this.invalid();
    }
    const text = value.trim();
    if (text === '') {
      return null;
    }
    const m = TYPED.exec(text);
    if (!m) {
      return this.invalid();
    }
    const [month, day, year] = [Number(m[1]) - 1, Number(m[2]), Number(m[3])];
    return inAppRange(year) && real(year, month, day) ? iso(year, month, day) : this.invalid();
  }

  override format(date: string, displayFormat: unknown): string {
    if (!this.isValid(date)) {
      throw Error('IsoDateAdapter: Cannot format invalid date.');
    }
    const y = this.getYear(date);
    const mo = this.getMonth(date);
    const d = this.getDate(date);
    switch (displayFormat) {
      case 'MMM YYYY':
        return `${MONTHS_LONG[mo].slice(0, 3)} ${y}`;
      case 'MMMM YYYY':
        return `${MONTHS_LONG[mo]} ${y}`;
      case 'MMMM D, YYYY':
        return `${MONTHS_LONG[mo]} ${d}, ${y}`;
      default:
        return `${pad(mo + 1)}/${pad(d)}/${pad(y, 4)}`;
    }
  }

  override addCalendarYears(date: string, years: number): string {
    return this.addCalendarMonths(date, years * 12);
  }

  override addCalendarMonths(date: string, months: number): string {
    const total = this.getYear(date) * 12 + this.getMonth(date) + months;
    const year = clampYear(Math.floor(total / 12));
    const month = total - Math.floor(total / 12) * 12;
    return iso(year, month, Math.min(this.getDate(date), daysIn(year, month)));
  }

  override addCalendarDays(date: string, days: number): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  }

  override toIso8601(date: string): string {
    return date;
  }

  override deserialize(value: unknown): string | null {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    return typeof value === 'string' &&
      this.isDateInstance(value) &&
      this.isValid(value) &&
      inAppRange(this.getYear(value))
      ? value
      : this.invalid();
  }

  override isDateInstance(obj: unknown): boolean {
    return typeof obj === 'string' && ISO.test(obj);
  }

  override isValid(date: string): boolean {
    const m = ISO.exec(date);
    return !!m && real(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  override invalid(): string {
    return INVALID;
  }
}

/** App-wide providers: the string date adapter, `MM/DD/YYYY` formats and en-US names. */
export function provideIsoDates(): Provider[] {
  return [
    { provide: MAT_DATE_LOCALE, useValue: 'en-US' },
    { provide: DateAdapter, useClass: IsoDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: ISO_DATE_FORMATS },
  ];
}
