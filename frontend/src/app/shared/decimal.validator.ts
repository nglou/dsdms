import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Shown for the `decimals` error of a `decimalValidator` control. */
export const DECIMALS_MESSAGE = 'At most 4 decimal places.';

/** Rejects empty or whitespace-only text (`required`). */
export const notBlank: ValidatorFn = (c) => (String(c.value ?? '').trim() === '' ? { required: true } : null);

/** Whole days 1-365 (errors: `required`, `days`). */
export const daysValidator: ValidatorFn = (c) => {
  const text = String(c.value ?? '').trim();
  if (text === '') {
    return { required: true };
  }
  return /^\d{1,3}$/.test(text) && Number(text) >= 1 && Number(text) <= 365 ? null : { days: true };
};

export interface DecimalOptions {
  /** Allow a leading `+` or `-`. */
  signed?: boolean;
  /** Reject zero (and, unless `signed`, negatives are already rejected by the format). */
  nonZero?: boolean;
}

/**
 * Up to 8 integer digits and at most 4 decimals. More decimals are rejected (`decimals`),
 * never rounded. Errors: `required`, `format`, `decimals`.
 */
export function decimalValidator(opts: DecimalOptions = {}): ValidatorFn {
  const sign = opts.signed ? '[+-]?' : '';
  const shape = new RegExp(`^${sign}\\d{1,8}(\\.\\d+)?$`);
  const allowed = new RegExp(`^${sign}\\d{1,8}(\\.\\d{1,4})?$`);
  return (c: AbstractControl): ValidationErrors | null => {
    const text = String(c.value ?? '').trim();
    if (text === '') {
      return { required: true };
    }
    if (!shape.test(text)) {
      return { format: true };
    }
    if (!allowed.test(text)) {
      return { decimals: true };
    }
    return opts.nonZero && Number(text) === 0 ? { format: true } : null;
  };
}

/** Whole litres from 1 (or 0 when `allowZero`) up to `max`; `sign` allows a leading `+`/`-`. */
export function litresValidator(opts: {
  max: number;
  signed?: boolean;
  allowZero?: boolean;
}): ValidatorFn {
  const shape = new RegExp(`^${opts.signed ? '[+-]?' : ''}\\d{1,9}$`);
  return (c: AbstractControl): ValidationErrors | null => {
    const text = String(c.value ?? '').trim();
    if (text === '') {
      return { required: true };
    }
    if (!shape.test(text)) {
      return { format: true };
    }
    const n = Number(text);
    if (Math.abs(n) > opts.max) {
      return { max: true };
    }
    return n === 0 && !opts.allowZero ? { format: true } : null;
  };
}
