import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatCalendar } from '@angular/material/datepicker';
import { IsoDateAdapter, MAX_DATE, MIN_DATE, provideIsoDates } from './iso-date-adapter';

@Component({
  imports: [MatCalendar],
  template: `<mat-calendar
    startView="multi-year"
    [startAt]="startAt()"
    [minDate]="bounded() ? min : null"
    [maxDate]="bounded() ? max : null"
  />`,
})
class CalendarHost {
  readonly startAt = input('1900-01-15');
  readonly bounded = input(true);
  protected readonly min = MIN_DATE;
  protected readonly max = MAX_DATE;
}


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

  it('works for any real date in years 1 to 9999 so the calendar can page freely', () => {
    expect(adapter.createDate(1896, 0, 1)).toBe('1896-01-01');
    expect(adapter.createDate(1, 0, 1)).toBe('0001-01-01');
    expect(adapter.addCalendarMonths('1900-01-15', -1)).toBe('1899-12-15');
    expect(adapter.format('1899-12-15', 'MMM YYYY')).toBe('Dec 1899');
    expect(adapter.isValid('1899-12-15')).toBe(true);
    expect(adapter.addCalendarYears('1900-06-01', -24)).toBe('1876-06-01');
    expect(adapter.addCalendarMonths('9999-12-15', 1)).toBe('9999-01-15');
  });

  it('counts days correctly in years 1 to 99', () => {
    expect(adapter.getNumDaysInMonth('0004-02-10')).toBe(29);
    expect(adapter.getNumDaysInMonth('0001-02-10')).toBe(28);
    expect(adapter.getNumDaysInMonth('0100-02-10')).toBe(28);
    expect(adapter.createDate(4, 1, 29)).toBe('0004-02-29');
    expect(() => adapter.createDate(5, 1, 29)).toThrow();
  });

  it('handles the 9984-10007 page without throwing', () => {
    // With no [max], Material asks for a whole 24-year page that runs past 9999.
    for (let year = 9984; year <= 10007; year++) {
      expect(() => adapter.createDate(year, 0, 1)).not.toThrow();
    }
    expect(adapter.createDate(10007, 0, 1)).toBe('9999-01-01');
  });

  it('still rejects typed or loaded years outside 1900-9999', () => {
    expect(adapter.isValid(adapter.parse('12/21/0026')!)).toBe(false);
    expect(adapter.isValid(adapter.parse('01/01/1899')!)).toBe(false);
    expect(adapter.isValid(adapter.deserialize('0026-12-21')!)).toBe(false);
    expect(adapter.isValid(adapter.deserialize('1899-12-31')!)).toBe(false);
  });

  describe('mounted multi-year view', () => {
    function mount(startAt: string, bounded: boolean) {
      TestBed.configureTestingModule({ providers: [provideIsoDates()] });
      const fixture = TestBed.createComponent(CalendarHost);
      fixture.componentRef.setInput('startAt', startAt);
      fixture.componentRef.setInput('bounded', bounded);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    }
    const years = (el: HTMLElement) =>
      Array.from(el.querySelectorAll('.mat-calendar-body-cell-content')).map((c) =>
        c.textContent!.trim(),
      );

    it('opens near 1900 with the limits set', () => {
      const cells = years(mount('1900-01-15', true));
      expect(cells.length).toBe(24);
      expect(cells).toContain('1900');
    });

    it('opens near 1900 with no limits', () => {
      expect(years(mount('1900-01-15', false))).toContain('1900');
    });

    it('opens near 9999 with the limits set', () => {
      expect(years(mount('9999-06-01', true))).toContain('9999');
    });

    it('opens near 9999 with no limits', () => {
      expect(years(mount('9990-06-01', false)).length).toBe(24);
    });
  });
});
