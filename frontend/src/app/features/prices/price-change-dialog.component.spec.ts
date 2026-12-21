import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { PriceChangeDialogComponent } from './price-change-dialog.component';
import { PriceResponse } from './prices.api';
import { provideIsoDates } from '../../shared/iso-date-adapter';

describe('PriceChangeDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<PriceChangeDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup(data: { price?: PriceResponse } = {}) {
    TestBed.configureTestingModule({
      imports: [PriceChangeDialogComponent],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PriceChangeDialogComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const save = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function type(name: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  async function chooseLater() {
    el().querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('effectiveNowSendsNoTime', async () => {
    await setup();
    await type('basePrice', '62.75');
    save().click();
    const req = ctrl.expectOne('/api/v1/prices');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ basePrice: 62.75, notes: '' });
    req.flush({});
    expect(close).toHaveBeenCalledWith('Price changed.');
  });

  it('scheduledSendsInstant', async () => {
    await setup();
    await type('basePrice', '63');
    await chooseLater();
    await type('date', '11/30/2026');
    await type('time', '00:00');
    save().click();
    const req = ctrl.expectOne('/api/v1/prices');
    expect(req.request.body).toEqual({
      basePrice: 63,
      effectiveFrom: '2026-11-29T16:00:00.000Z',
      notes: '',
    });
    req.flush({});
  });

  it('sendsATypedShortDateAndTimeAsAnInstant', async () => {
    await setup();
    await type('basePrice', '63');
    await chooseLater();
    await type('date', '1/5/2027');
    await type('time', '08:30');
    save().click();
    const req = ctrl.expectOne('/api/v1/prices');
    expect(req.request.body.effectiveFrom).toBe('2027-01-05T00:30:00.000Z');
    req.flush({});
  });

  it('rejectsFiveDecimals', async () => {
    await setup();
    await type('basePrice', '62.12345');
    expect(save().disabled).toBe(true);
    expect(el().textContent).toContain('At most 4 decimal places');
  });

  it('shows a taken time inline', async () => {
    await setup();
    await type('basePrice', '63');
    save().click();
    ctrl
      .expectOne('/api/v1/prices')
      .flush({ code: 'PRICE_TIME_TAKEN', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('already set for that time');
    expect(close).not.toHaveBeenCalled();
  });

  it('editing prefills, hides Effective now and sends update', async () => {
    await setup({
      price: {
        id: 9,
        effectiveFrom: '2026-12-01T01:30:00Z',
        basePrice: 64,
        notes: 'Dec',
        inForce: false,
        scheduled: true,
        createdAt: '2026-11-29T00:00:00Z',
        createdByName: 'Boss',
        version: 2,
      },
    });
    expect(el().textContent).not.toContain('Effective now');
    expect(el().querySelector<HTMLInputElement>('input[name=basePrice]')!.value).toBe('64');
    expect(el().querySelector<HTMLInputElement>('input[name=date]')!.value).toBe('12/01/2026');
    expect(el().querySelector<HTMLInputElement>('input[name=time]')!.value).toBe('09:30');
    save().click();
    const req = ctrl.expectOne('/api/v1/prices/9');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      basePrice: 64,
      effectiveFrom: '2026-12-01T01:30:00.000Z',
      notes: 'Dec',
      version: 2,
    });
    req.flush({});
  });
});
