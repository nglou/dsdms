import {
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
    expect(formatManila('2026-11-29T01:14:00Z')).toBe('29 Nov 2026 09:14');
    expect(formatManila('2026-11-29T01:14:00Z', false)).toBe('29 Nov 2026');
    expect(formatManila('2026-11-29T16:05:00Z')).toBe('30 Nov 2026 00:05');
  });
});

describe('formatSignedPrice', () => {
  it('shows an explicit sign', () => {
    expect(formatSignedPrice(0)).toBe('+0.0000');
    expect(formatSignedPrice(1.25)).toBe('+1.2500');
    expect(formatSignedPrice(-0.5)).toBe('-0.5000');
  });
});
