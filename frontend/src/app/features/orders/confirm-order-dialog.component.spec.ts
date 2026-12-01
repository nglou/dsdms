import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { ConfirmOrderDialogComponent, STALE } from './confirm-order-dialog.component';
import { OrderResponse } from './orders.api';

describe('ConfirmOrderDialogComponent', () => {
  it('closes with STALE when the order changed under it', async () => {
    const close = vi.fn();
    const order = {
      id: 7,
      orderNo: 'SO-1',
      customerId: 1,
      quantityLitres: 5000,
      orderStatus: 'NEW',
      version: 3,
    } as unknown as OrderResponse;
    TestBed.configureTestingModule({
      imports: [ConfirmOrderDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { order } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const ctrl = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ConfirmOrderDialogComponent);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/stock').flush({
      onHand: 10000, committed: 0, available: 10000, oversold: 0, recountNeeded: false,
      avgCost: 58, stockValue: 1, confirmableLitres: 10000, priceReviewOpen: false,
    });
    ctrl.expectOne('/api/v1/customers/1/quote').flush({
      basePriceId: 3, priceEffectiveFrom: '2026-11-26T00:00:00Z', basePrice: 62.5,
      priceAdjustment: -0.5, unitPrice: 62,
    });
    ctrl.expectOne('/api/v1/prices/review').flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    const confirm = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.trim() === 'Confirm')!;
    confirm.click();
    ctrl
      .expectOne('/api/v1/orders/7/confirm')
      .flush({ status: 409, code: 'STALE_VERSION', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(close).toHaveBeenCalledWith(STALE);
    ctrl.verify();
  });
});
