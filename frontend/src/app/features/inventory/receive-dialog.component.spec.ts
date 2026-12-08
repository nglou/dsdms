import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { ReceiveDialogComponent } from './receive-dialog.component';

describe('ReceiveDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<ReceiveDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup() {
    TestBed.configureTestingModule({
      imports: [ReceiveDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ReceiveDialogComponent);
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

  async function pickedUp() {
    el().querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('showsTheHint', async () => {
    await setup();
    expect(el().textContent).toContain(
      "Enter the price per litre on the supplier's document. For fuel you picked up, also enter the pickup cost per litre.",
    );
  });

  it('receiveDialogDeliveredSendsNoPickupCost', async () => {
    await setup();
    await type('litres', '20000');
    await type('reference', 'DN 55120');
    await type('purchasePrice', '58');
    expect(el().querySelector('input[name=pickupCost]')).toBeNull();
    save().click();
    const req = ctrl.expectOne('/api/v1/stock/receipts');
    expect(req.request.body).toEqual({
      litres: 20000,
      reference: 'DN 55120',
      mode: 'DELIVERED',
      purchasePrice: 58,
    });
    expect('pickupCost' in req.request.body).toBe(false);
    req.flush({}, { status: 201, statusText: 'Created' });
    expect(close).toHaveBeenCalledWith('Fuel received.');
  });

  it('receiveDialogPickedUpRequiresPickupCost', async () => {
    await setup();
    await type('litres', '20000');
    await type('reference', 'DN 55120');
    await type('purchasePrice', '58.5');
    await pickedUp();
    expect(save().disabled).toBe(true);
    await type('pickupCost', '1.5');
    expect(save().disabled).toBe(false);
    save().click();
    expect(ctrl.expectOne('/api/v1/stock/receipts').request.body).toEqual({
      litres: 20000,
      reference: 'DN 55120',
      mode: 'PICKED_UP',
      purchasePrice: 58.5,
      pickupCost: 1.5,
    });
  });

  it('receiveDialogShowsLandedCost', async () => {
    await setup();
    await type('purchasePrice', '58.5');
    await pickedUp();
    await type('pickupCost', '1.5');
    expect(el().textContent).toContain('Landed cost 60.0000 /L');
  });

  it('rejectsMoreThanFourDecimalsAndBadLitres', async () => {
    await setup();
    await type('litres', '20000');
    await type('reference', 'DN 1');
    await type('purchasePrice', '58.12345');
    expect(save().disabled).toBe(true);
    expect(el().textContent).toContain('At most 4 decimal places.');
    await type('purchasePrice', '58.1234');
    expect(save().disabled).toBe(false);
    await type('litres', '10000001');
    expect(save().disabled).toBe(true);
    await type('litres', '1.5');
    expect(save().disabled).toBe(true);
  });

  it('asksForTheLitresWhenLeftEmpty', async () => {
    await setup();
    const input = el().querySelector<HTMLInputElement>('input[name=litres]')!;
    input.dispatchEvent(new Event('focus'));
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(el().textContent).toContain('Enter the litres.');
    expect(save().disabled).toBe(true);
  });

  it('showsInvalidReceiptInline', async () => {
    await setup();
    await type('litres', '10');
    await type('reference', 'DN 1');
    await type('purchasePrice', '58');
    save().click();
    ctrl
      .expectOne('/api/v1/stock/receipts')
      .flush(
        { code: 'INVALID_RECEIPT', detail: 'Too expensive' },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();
    expect(el().textContent).toContain('Too expensive');
    expect(close).not.toHaveBeenCalled();
    expect(save().disabled).toBe(false);
  });
});
