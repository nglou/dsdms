import { IsoDateAdapter } from './iso-date-adapter';

describe('IsoDateAdapter', () => {
  const adapter = new IsoDateAdapter();

  it('parses MM/DD/YYYY and M/D/YYYY to yyyy-MM-dd', () => {
    expect(adapter.parse('12/21/2026')).toBe('2026-12-21');
    expect(adapter.parse('1/5/2027')).toBe('2027-01-05');
    expect(adapter.parse(' 02/28/2026 ')).toBe('2026-02-28');
    expect(adapter.parse('02/29/2028')).toBe('2028-02-29');
  });

  it('accepts only years 1900 to 9999', () => {
    expect(adapter.isValid(adapter.parse('12/21/0026')!)).toBe(false);
    expect(adapter.isValid(adapter.parse('01/01/1899')!)).toBe(false);
    expect(adapter.isValid(adapter.parse('01/01/1900')!)).toBe(true);
    expect(adapter.parse('02/29/2028')).toBe('2028-02-29');
    expect(adapter.isValid(adapter.deserialize('0026-12-21')!)).toBe(false);
    expect(adapter.isValid(adapter.deserialize('1899-01-01')!)).toBe(false);
  });

  it('returns null for empty text', () => {
    expect(adapter.parse('')).toBeNull();
    expect(adapter.parse('   ')).toBeNull();
    expect(adapter.parse(null)).toBeNull();
  });

  it('flags impossible dates and other text as invalid', () => {
    for (const text of ['02/30/2026', '02/29/2026', '13/01/2026', '00/10/2026', '12/32/2026']) {
      expect(adapter.isValid(adapter.parse(text)!)).toBe(false);
    }
    for (const text of ['2026-12-21', '21/12', 'abc', '12-21-2026', '12/21/26']) {
      expect(adapter.isValid(adapter.parse(text)!)).toBe(false);
    }
  });

  it('formats as MM/DD/YYYY', () => {
    expect(adapter.format('2026-12-21', 'MM/DD/YYYY')).toBe('12/21/2026');
    expect(adapter.format('2027-01-05', 'MM/DD/YYYY')).toBe('01/05/2027');
    expect(adapter.format('2026-12-21', 'MMM YYYY')).toBe('Dec 2026');
    expect(adapter.format('2026-12-21', 'MMMM D, YYYY')).toBe('December 21, 2026');
    expect(adapter.format('2026-12-21', 'MMMM YYYY')).toBe('December 2026');
  });

  it('deserializes yyyy-MM-dd strings, empty and null', () => {
    expect(adapter.deserialize('2026-12-21')).toBe('2026-12-21');
    expect(adapter.deserialize('')).toBeNull();
    expect(adapter.deserialize(null)).toBeNull();
    expect(adapter.isValid(adapter.deserialize('2026-02-30')!)).toBe(false);
    expect(adapter.isValid(adapter.deserialize('nonsense')!)).toBe(false);
  });

  it('knows today in Manila', () => {
    const manila = new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 10);
    expect(adapter.today()).toBe(manila);
  });

  it('adds months and years across the year end and clamps the day', () => {
    expect(adapter.addCalendarMonths('2026-12-21', 1)).toBe('2027-01-21');
    expect(adapter.addCalendarMonths('2026-01-21', -1)).toBe('2025-12-21');
    expect(adapter.addCalendarMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(adapter.addCalendarYears('2028-02-29', 1)).toBe('2029-02-28');
    expect(adapter.addCalendarMonths('2026-12-21', 25)).toBe('2029-01-21');
  });

  it('adds days across month and year ends', () => {
    expect(adapter.addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(adapter.addCalendarDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('counts days in a month and gives the day of week', () => {
    expect(adapter.getNumDaysInMonth('2028-02-10')).toBe(29);
    expect(adapter.getNumDaysInMonth('2026-02-10')).toBe(28);
    expect(adapter.getNumDaysInMonth('2026-12-01')).toBe(31);
    expect(adapter.getDayOfWeek('2026-12-21')).toBe(1); // Monday
  });

  it('reads parts and creates dates', () => {
    expect(adapter.getYear('2026-12-21')).toBe(2026);
    expect(adapter.getMonth('2026-12-21')).toBe(11);
    expect(adapter.getDate('2026-12-21')).toBe(21);
    expect(adapter.createDate(2027, 0, 5)).toBe('2027-01-05');
    expect(() => adapter.createDate(2026, 1, 30)).toThrow();
  });

  it('names months and days in English', () => {
    expect(adapter.getMonthNames('short')[11]).toBe('Dec');
    expect(adapter.getMonthNames('long')[0]).toBe('January');
    expect(adapter.getDayOfWeekNames('narrow')).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S']);
    expect(adapter.getDateNames()).toHaveLength(31);
  });
});
