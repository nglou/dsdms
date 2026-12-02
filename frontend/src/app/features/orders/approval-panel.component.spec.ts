import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { StockResponse } from '../inventory/stock.api';
import { PriceReviewResponse } from '../prices/prices.api';
import { ApprovalPanelComponent } from './approval-panel.component';
import { OrderResponse } from './orders.api';
import { quote, review as fixtureReview, stock as fixtureStock } from '../../../testing/fixtures';

const stock = (over: Partial<StockResponse> = {}): StockResponse =>
  fixtureStock({
    onHand: 10000,
    committed: 8000,
    available: 2000,
    avgCost: 58,
    stockValue: 580000,
    confirmableLitres: 2000,
    ...over,
  });

const review = fixtureReview({ avgCostNow: 58, marginNow: 4.5, oldPriceLitresRemaining: 1500 });

const order = (over: Partial<OrderResponse> = {}): OrderResponse =>
  ({
    id: 7,
    orderNo: 'SO-261126-0003',
    customerId: 1,
    customerName: 'Acme Construction',
    quantityLitres: 5000,
    orderStatus: 'AWAITING_APPROVAL',
    stage: 'AWAITING_APPROVAL',
    version: 3,
    ...over,
  }) as unknown as OrderResponse;

describe('ApprovalPanelComponent', () => {
  const open = vi.fn();
  let fixture: ComponentFixture<ApprovalPanelComponent>;
  let ctrl: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const button = (t: string) =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === t);
  const done = vi.fn();

  async function create(
    o = order(),
    mode: 'approval' | 'confirm' = 'approval',
    reviewBody: PriceReviewResponse | null = null,
    stockBody = stock(),
  ) {
    TestBed.configureTestingModule({
      imports: [ApprovalPanelComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApprovalPanelComponent);
    fixture.componentRef.setInput('order', o);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentInstance.done.subscribe(done);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/stock').flush(stockBody);
    ctrl.expectOne('/api/v1/customers/1/quote').flush(quote());
    const req = ctrl.expectOne('/api/v1/prices/review');
    if (reviewBody) {
      req.flush(reviewBody);
    } else {
      req.flush(null, { status: 204, statusText: 'No Content' });
    }
    await fixture.whenStable();
  }

  async function type(name: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => {
    open.mockReset();
    done.mockReset();
  });
  afterEach(() => ctrl.verify());

  it('showsShortfallCostAndMargin', async () => {
    await create(order(), 'approval', review);
    const t = text();
    // shortfall = max(0, 8000 + 5000 - 10000) = 3000
    expect(t).toContain('Quantity');
    expect(t).toContain('5,000 L');
    expect(t).toContain('Available');
    expect(t).toContain('2,000 L');
    expect(t).toContain('Shortfall');
    expect(t).toContain('3,000 L');
    expect(t).toContain('Old-price litres left');
    expect(t).toContain('1,500 L');
    expect(t).toContain('Average cost');
    expect(t).toContain('58.0000');
    expect(t).toContain('62.5000');
    expect(t).toContain('-0.5000');
    expect(t).toContain('62.0000');
    // margin = 62 - 58
    expect(t).toContain('4.0000');
  });

  it('shows no shortfall and no old-price line without a review', async () => {
    await create(order({ quantityLitres: 1000 }));
    expect(text()).toContain('Shortfall');
    expect(text()).not.toContain('Old-price litres left');
    expect(text()).toContain('0 L');
  });

  it('approveAtQuoteSendsExpectedPrice', async () => {
    await create();
    button('Approve')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/approve');
    expect(req.request.body).toEqual({ expectedUnitPrice: 62, version: 3 });
    const approved = order({ orderStatus: 'CONFIRMED' });
    req.flush(approved);
    await fixture.whenStable();
    expect(done).toHaveBeenCalledWith(approved);
  });

  it('ownPriceRequiresReason', async () => {
    await create();
    await type('unitPrice', '63.25');
    expect(button('Approve')!.disabled).toBe(true);
    await type('reason', 'Loyal customer');
    expect(button('Approve')!.disabled).toBe(false);
    button('Approve')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/approve');
    expect(req.request.body).toEqual({
      unitPrice: 63.25,
      reason: 'Loyal customer',
      version: 3,
    });
    req.flush(order({ orderStatus: 'CONFIRMED' }));
  });

  it('leavingTheOptionalPriceEmptyShowsNoErrorState', async () => {
    await create();
    const input = el().querySelector<HTMLInputElement>('[name=unitPrice]')!;
    input.dispatchEvent(new Event('focus'));
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(input.classList.contains('ng-invalid')).toBe(false);
    expect(el().querySelector('.mat-form-field-invalid')).toBeNull();
    expect(el().querySelector('.error')).toBeNull();
  });

  it('fiveDecimalsShowTheErrorAndDisableApprove', async () => {
    await create();
    await type('unitPrice', '63.25001');
    await type('reason', 'Loyal customer');
    expect(text()).toContain('Enter a price above 0 with at most 4 decimals');
    expect(button('Approve')!.disabled).toBe(true);
  });

  it('ownPriceChangesTheMargin', async () => {
    await create();
    await type('unitPrice', '63.25');
    expect(text()).toContain('5.2500');
  });

  it('returnSendsReason', async () => {
    await create();
    open.mockReturnValue({ afterClosed: () => of('Quantity too high') });
    button('Return to Sales')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/return');
    expect(req.request.body).toEqual({ reason: 'Quantity too high', version: 3 });
    req.flush(order({ orderStatus: 'NEW' }));
    await fixture.whenStable();
    expect(done).toHaveBeenCalled();
  });

  it('showsAnApprovalErrorInline', async () => {
    await create();
    button('Approve')!.click();
    ctrl
      .expectOne('/api/v1/orders/7/approve')
      .flush(
        { status: 409, code: 'PRICE_CHANGED', detail: 'The price is now 63.0000 per litre.' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(text()).toContain('The price is now 63.0000 per litre.');
    // the quote is fetched again
    ctrl.expectOne('/api/v1/customers/1/quote').flush(quote({ unitPrice: 63 }));
    await fixture.whenStable();
    expect(text()).toContain('63.0000');
    expect(done).not.toHaveBeenCalled();
  });

  it('confirmModeConfirmsAtTheQuote', async () => {
    await create(order({ orderStatus: 'NEW' }), 'confirm');
    expect(button('Return to Sales')).toBeUndefined();
    expect(button('Approve')).toBeUndefined();
    button('Confirm')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/confirm');
    expect(req.request.body).toEqual({ expectedUnitPrice: 62, version: 3 });
    req.flush(order({ orderStatus: 'CONFIRMED' }));
  });

  it('confirmModeWithOwnPriceApproves', async () => {
    await create(order({ orderStatus: 'NEW' }), 'confirm');
    await type('unitPrice', '63.25');
    await type('reason', 'Loyal customer');
    button('Confirm')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/approve');
    expect(req.request.body).toEqual({
      unitPrice: 63.25,
      reason: 'Loyal customer',
      version: 3,
    });
    req.flush(order({ orderStatus: 'CONFIRMED' }));
  });
});
