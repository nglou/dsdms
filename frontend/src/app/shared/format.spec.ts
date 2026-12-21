import {
  formatDate,
  formatLitres,
  formatManila,
  formatPeso,
  formatPrice,
  formatSignedPrice,
  manilaToInstant,
  manilaToday,
} from './format';

describe('format', () => {
  it('formats pesos', () => {
    expect(formatPeso(310000)).toBe('₱310,000.00');
    expect(formatPeso(-0.5)).toBe('-₱0.50');
    expect(formatPeso(null)).toBe('—');
  });

  it('formats prices and litres', () => {
    expect(formatPrice(62.5)).toBe('62.5000');
    expect(formatPrice(null)).toBe('—');
    expect(formatLitres(35500)).toBe('35,500 L');
  });

  it('works in Manila time', () => {
    expect(manilaToday(new Date('2026-11-28T16:30:00Z'))).toBe('2026-11-29');
    expect(manilaToInstant('2026-11-30', '00:00')).toBe('2026-11-29T16:00:00.000Z');
    expect(formatManila('2026-11-29T01:14:00Z')).toBe('11/29/2026 09:14 AM');
    expect(formatManila('2026-11-29T01:14:00Z', false)).toBe('11/29/2026');
    expect(formatManila('2026-11-29T16:05:00Z')).toBe('11/30/2026 12:05 AM');
  });
});

describe('dates', () => {
  it('formats a plain date as MM/DD/YYYY', () => {
    expect(formatDate('2026-12-21')).toBe('12/21/2026');
    expect(formatDate('2027-01-05')).toBe('01/05/2027');
  });

  it('formats instants as MM/DD/YYYY hh:mm AM/PM in Manila', () => {
    expect(formatManila('2026-12-21T06:05:00Z')).toBe('12/21/2026 02:05 PM');
    expect(formatManila('2026-12-20T16:00:00Z')).toBe('12/21/2026 12:00 AM');
    expect(formatManila('2026-12-21T04:30:00Z')).toBe('12/21/2026 12:30 PM');
    expect(formatManila('2026-12-21T03:59:00Z')).toBe('12/21/2026 11:59 AM');
    expect(formatManila('2026-12-21T15:59:00Z')).toBe('12/21/2026 11:59 PM');
  });

  it('moves to the next Manila day when UTC is still the day before', () => {
    expect(formatManila('2026-12-31T16:30:00Z')).toBe('01/01/2027 12:30 AM');
    expect(formatManila('2026-12-31T16:30:00Z', false)).toBe('01/01/2027');
  });
});

describe('formatSignedPrice', () => {
  it('shows an explicit sign', () => {
    expect(formatSignedPrice(0)).toBe('+0.0000');
    expect(formatSignedPrice(1.25)).toBe('+1.2500');
    expect(formatSignedPrice(-0.5)).toBe('-0.5000');
  });
});
