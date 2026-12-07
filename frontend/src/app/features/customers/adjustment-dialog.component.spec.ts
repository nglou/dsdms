import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { AdjustmentDialogComponent } from './adjustment-dialog.component';

describe('AdjustmentDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<AdjustmentDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup() {
    TestBed.configureTestingModule({
      imports: [AdjustmentDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { customer: { id: 7, priceAdjustment: -0.5, version: 3 } },
        },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdjustmentDialogComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const save = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;
  async function type(value: string) {
    const input = el().querySelector<HTMLInputElement>('input[name=priceAdjustment]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('prefills and sends a signed value with the version', async () => {
    await setup();
    expect(el().querySelector<HTMLInputElement>('input[name=priceAdjustment]')!.value).toBe('-0.5');
    await type('-0.75');
    save().click();
    const req = ctrl.expectOne('/api/v1/customers/7/price-adjustment');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ priceAdjustment: -0.75, version: 3 });
    req.flush({ id: 7 });
    expect(close).toHaveBeenCalledWith({ id: 7 });
  });

  it('rejects five decimals and non-numbers', async () => {
    await setup();
    await type('0.12345');
    expect(save().disabled).toBe(true);
    expect(el().textContent).toContain('At most 4 decimal places');
    await type('abc');
    expect(save().disabled).toBe(true);
    await type('0');
    expect(save().disabled).toBe(false);
  });

  it('shows a stale version inline', async () => {
    await setup();
    save().click();
    ctrl
      .expectOne('/api/v1/customers/7/price-adjustment')
      .flush({ code: 'STALE_VERSION', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('Someone else changed');
  });

  it('uses a dynamic subscript so a wrapped hint cannot overlap the error line', async () => {
    await setup();
    expect(
      el()
        .querySelector('mat-form-field:has(input[name=priceAdjustment])')!
        .querySelector('.mat-mdc-form-field-subscript-dynamic-size'),
    ).not.toBeNull();
  });
});
