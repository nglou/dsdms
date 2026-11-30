import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { AdjustDialogComponent } from './adjust-dialog.component';

describe('AdjustDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<AdjustDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup() {
    TestBed.configureTestingModule({
      imports: [AdjustDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdjustDialogComponent);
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

  async function chooseChange() {
    el().querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('adjustDialogSendsCountedValue', async () => {
    await setup();
    await type('amount', '19850');
    await type('reason', 'Dip check');
    save().click();
    const req = ctrl.expectOne('/api/v1/stock/adjustments');
    expect(req.request.body).toEqual({ countedOnHand: 19850, reason: 'Dip check' });
    expect('deltaLitres' in req.request.body).toBe(false);
    req.flush({}, { status: 201, statusText: 'Created' });
    expect(close).toHaveBeenCalledWith('Stock adjusted.');
  });

  it('sendsSignedChange', async () => {
    await setup();
    await chooseChange();
    await type('amount', '-150');
    await type('reason', 'Spillage');
    save().click();
    expect(ctrl.expectOne('/api/v1/stock/adjustments').request.body).toEqual({
      deltaLitres: -150,
      reason: 'Spillage',
    });
  });

  it('adjustDialogRequiresReason', async () => {
    await setup();
    await type('amount', '19850');
    expect(save().disabled).toBe(true);
    await type('reason', '   ');
    expect(save().disabled).toBe(true);
    await type('reason', 'Dip check');
    expect(save().disabled).toBe(false);
  });

  it('rejectsNegativeCountAndFractions', async () => {
    await setup();
    await type('reason', 'x');
    await type('amount', '-5');
    expect(save().disabled).toBe(true);
    await type('amount', '10.5');
    expect(save().disabled).toBe(true);
  });

  it('showsNegativeStockInline', async () => {
    await setup();
    await chooseChange();
    await type('amount', '-999');
    await type('reason', 'x');
    save().click();
    ctrl
      .expectOne('/api/v1/stock/adjustments')
      .flush(
        { code: 'NEGATIVE_STOCK', detail: 'Would go negative' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(el().textContent).toContain('Would go negative');
    expect(close).not.toHaveBeenCalled();
  });
});
