import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { Role } from '../../core/models';
import { CustomerResponse, QuoteResponse } from '../customers/customers.api';
import { OrderFormPage } from './order-form.page';
import { OrderResponse } from './orders.api';
import { quote, review, stock } from '../../../testing/fixtures';
import { PriceReviewResponse } from '../prices/prices.api';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const customer = (over: Partial<CustomerResponse> = {}): CustomerResponse => ({
  id: 1,
  code: 'C-00042',
  name: 'Acme Construction',
  contactPerson: null,
  phone: null,
  defaultPaymentTerm: 'PREPAID',
  defaultPostpaidDays: null,
  priceAdjustment: -0.5,
  active: true,
  email: null,
  officeAddress: null,
  taxId: null,
  notes: null,
  addresses: [
    {
      id: 11,
      label: 'Plant 2',
      address: 'Km 14',
      contactPerson: null,
      phone: null,
      active: true,
      version: 0,
    },
  ],
  version: 0,
  ...over,
});

const confirmedOrder = (): OrderResponse =>
  ({
    id: 7,
    orderNo: 'SO-261126-0003',
    customerId: 1,
    customerName: 'Acme Construction',
    deliveryAddressId: 11,
    quantityLitres: 5000,
    requestedDeliveryDate: '2026-11-27',
    paymentTerm: 'COD',
    postpaidDays: null,
    expectedPaymentMethod: 'CHEQUE',
    invoiceRequested: true,
    orderStatus: 'CONFIRMED',
    stage: 'FOR_DELIVERY',
    basePrice: 61.5,
    priceAdjustment: 0,
    unitPrice: 61.5,
    totalAmount: 307500,
    notes: null,
    version: 4,
  }) as unknown as OrderResponse;

describe('OrderFormPage', () => {
  const open = vi.fn();
  const navigate = vi.fn();
  let fixture: ComponentFixture<OrderFormPage>;
  let ctrl: HttpTestingController;

  async function setup(
    roles: Role[] = ['SALES'],
    id: string | null = null,
    stockBody = stock(),
    reviewBody: PriceReviewResponse | null = null,
  ) {
    TestBed.configureTestingModule({
      imports: [OrderFormPage],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            me: signal({ id: 1, username: 'u', fullName: 'U', roles, mustChangePassword: false }),
          },
        },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } },
        },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: vi.fn() } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrderFormPage);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/stock').flush(stockBody);
    if (roles.includes('MANAGEMENT') && stockBody.priceReviewOpen) {
      ctrl.expectOne('/api/v1/prices/review').flush(reviewBody);
    }
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === text);

  async function pickCustomer(
    c = customer(),
    q: QuoteResponse | { code: string; detail: string } = quote(),
  ) {
    fixture.componentInstance['selectCustomer'](c);
    ctrl.expectOne(`/api/v1/customers/${c.id}`).flush(c);
    const req = ctrl.expectOne(`/api/v1/customers/${c.id}/quote`);
    if ('code' in q) {
      req.flush({ status: 409, ...q }, { status: 409, statusText: 'Conflict' });
    } else {
      req.flush(q);
    }
    await fixture.whenStable();
  }

  async function typeQuantity(value: string) {
    const input = el().querySelector<HTMLInputElement>('input[name=quantity]')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => {
    open.mockReset();
    navigate.mockReset();
  });
  afterEach(() => ctrl.verify());

  it('quoteAndTotal', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    const text = el().textContent!;
    expect(text).toContain('62.5000');
    expect(text).toContain('-0.5000');
    expect(text).toContain('62.0000');
    expect(text).toContain('₱310,000.00');
    expect(text).toContain('Available now: 35,500 L');
  });

  it('showsTheHint', async () => {
    await setup();
    expect(el().textContent).toContain(
      'If an order is beyond what you may sell alone, submit it for approval; Management decides.',
    );
  });

  it('confirmDisabledWithoutPrice', async () => {
    await setup();
    await pickCustomer(customer(), { code: 'NO_BASE_PRICE', detail: 'No base price is in force.' });
    await typeQuantity('5000');
    expect(button('Save and Confirm')!.disabled).toBe(true);
    expect(button('Save as New')!.disabled).toBe(false);
    expect(el().textContent).toContain('No base price has been set yet');
  });

  it('salesBeyondConfirmableSeesSubmit', async () => {
    await setup(['SALES'], null, stock({ available: 3000, confirmableLitres: 3000 }));
    await pickCustomer();
    await typeQuantity('4000');
    expect(button('Save and Confirm')).toBeUndefined();
    expect(el().textContent).toContain('Beyond what can be sold without approval');
    button('Submit for approval')!.click();
    const req = ctrl.expectOne('/api/v1/orders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.submit).toBe(true);
    expect(req.request.body.confirm).toBeUndefined();
    req.flush({ id: 9 });
    expect(navigate).toHaveBeenCalledWith(['/orders', 9]);
  });

  it('priceReviewReasonShown', async () => {
    await setup(['SALES'], null, stock({ confirmableLitres: 3000, priceReviewOpen: true }));
    await pickCustomer();
    await typeQuantity('4000');
    expect(el().textContent).toContain('Fuel was received and the new price is not set yet');
    expect(button('Submit for approval')).toBeDefined();
  });

  it('managementAlwaysConfirmsWithNote', async () => {
    await setup(['MANAGEMENT'], null, stock({ available: 3000, confirmableLitres: 3000 }));
    await pickCustomer();
    await typeQuantity('4000');
    expect(button('Save and Confirm')).toBeDefined();
    expect(button('Submit for approval')).toBeUndefined();
    expect(el().textContent).toContain('1,000 L beyond stock');
  });

  it('saveAndConfirmSendsExpectedPrice', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    button('Save and Confirm')!.click();
    const req = ctrl.expectOne('/api/v1/orders');
    expect(req.request.body).toEqual(
      expect.objectContaining({
        customerId: 1,
        deliveryAddressId: 11,
        quantityLitres: 5000,
        paymentTerm: 'PREPAID',
        expectedPaymentMethod: 'CASH',
        invoiceRequested: false,
        confirm: true,
        expectedUnitPrice: 62,
      }),
    );
    expect(req.request.body.submit).toBeUndefined();
    req.flush({ id: 9 });
    expect(navigate).toHaveBeenCalledWith(['/orders', 9]);
  });

  it('saveAsNewSendsNoFlags', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    button('Save as New')!.click();
    const req = ctrl.expectOne('/api/v1/orders');
    expect(req.request.body.confirm).toBeUndefined();
    expect(req.request.body.submit).toBeUndefined();
    expect(req.request.body.expectedUnitPrice).toBeUndefined();
    req.flush({ id: 9 });
  });

  it('sendsTheTypedDeliveryDateAsIso', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    const date = el().querySelector<HTMLInputElement>('input[name=date]')!;
    date.value = '1/5/2027';
    date.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Save as New')!.click();
    const req = ctrl.expectOne('/api/v1/orders');
    expect(req.request.body.requestedDeliveryDate).toBe('2027-01-05');
    req.flush({ id: 9 });
  });

  it('refusesADeliveryDateThatCannotBeRead', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    const date = el().querySelector<HTMLInputElement>('input[name=date]')!;
    date.value = '02/30/2026';
    date.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Save as New')!.click();
    await fixture.whenStable();
    ctrl.expectNone('/api/v1/orders');
    expect(el().textContent).toContain('Enter the date as MM/DD/YYYY.');
  });

  it('priceChangedRefreshesQuote', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    button('Save and Confirm')!.click();
    ctrl
      .expectOne('/api/v1/orders')
      .flush(
        { status: 409, code: 'PRICE_CHANGED', detail: 'The price changed to 63.0000.' },
        { status: 409, statusText: 'Conflict' },
      );
    ctrl.expectOne('/api/v1/customers/1/quote').flush(quote({ basePrice: 63.5, unitPrice: 63 }));
    await fixture.whenStable();
    expect(el().textContent).toContain('The price changed to 63.0000.');
    expect(el().textContent).toContain('₱315,000.00');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('approvalRequiredSwitchesToSubmit', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(
      {
        status: 409,
        code: 'APPROVAL_REQUIRED',
        detail: 'Stock moved; this order needs approval.',
        reasons: ['OVERSELL'],
      },
      { status: 409, statusText: 'Conflict' },
    );
    ctrl.expectOne('/api/v1/stock').flush(stock({ confirmableLitres: 100 }));
    await fixture.whenStable();
    expect(el().textContent).toContain('Stock moved; this order needs approval.');
    expect(button('Save and Confirm')).toBeUndefined();
    expect(button('Submit for approval')).toBeDefined();
  });

  it('quoteErrorShownInline', async () => {
    await setup();
    await pickCustomer(customer(), {
      code: 'CUSTOMER_INACTIVE',
      detail: 'This customer is inactive.',
    });
    expect(el().textContent).toContain('This customer is inactive.');
    expect(button('Save and Confirm')!.disabled).toBe(true);
    expect(el().textContent).not.toContain('No base price has been set yet');
    await typeQuantity('5000');
    expect(el().textContent).toContain('This customer is inactive.');
  });

  it('lowerQuantityAfterApprovalRequiredOffersConfirm', async () => {
    await setup();
    await pickCustomer();
    await typeQuantity('5000');
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(
      {
        status: 409,
        code: 'APPROVAL_REQUIRED',
        detail: 'Stock moved; this order needs approval.',
        reasons: ['OVERSELL'],
      },
      { status: 409, statusText: 'Conflict' },
    );
    ctrl.expectOne('/api/v1/stock').flush(stock({ confirmableLitres: 3000 }));
    await fixture.whenStable();
    expect(button('Submit for approval')).toBeDefined();
    await typeQuantity('2000');
    expect(button('Submit for approval')).toBeUndefined();
    expect(button('Save and Confirm')).toBeDefined();
    expect(el().textContent).not.toContain('Stock moved; this order needs approval.');
  });

  it('termsDefaultFromCustomer', async () => {
    await setup();
    await pickCustomer(customer({ defaultPaymentTerm: 'POSTPAID', defaultPostpaidDays: 30 }));
    expect(fixture.componentInstance['form'].controls.term.value).toBe('POSTPAID');
    expect(fixture.componentInstance['form'].controls.days.value).toBe('30');
    expect(el().querySelector('input[name=days]')).not.toBeNull();

    await pickCustomer(customer({ id: 2, defaultPaymentTerm: 'COD' }));
    expect(fixture.componentInstance['form'].controls.term.value).toBe('COD');
    expect(el().querySelector('input[name=days]')).toBeNull();
  });

  it('newCustomerButtonSelectsTheSavedCustomer', async () => {
    await setup();
    open.mockReturnValue({ afterClosed: () => of(customer({ id: 5 })) });
    button('+ New customer')!.click();
    ctrl.expectOne('/api/v1/customers/5/quote').flush(quote());
    await fixture.whenStable();
    expect(fixture.componentInstance['selected']()?.id).toBe(5);
    expect(el().textContent).toContain('Plant 2');
  });

  it('confirmedOrderEditShowsLockedPrice', async () => {
    await setupEdit();
    const text = el().textContent!;
    expect(text).toContain('61.5000');
    expect(text).toContain('locked');
    expect(button('Save and Confirm')).toBeUndefined();
    expect(button('Submit for approval')).toBeUndefined();
    expect(button('Save as New')).toBeUndefined();
    button('Save')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body.version).toBe(4);
    expect(req.request.body.confirm).toBeUndefined();
    expect(req.request.body.submit).toBeUndefined();
    expect(req.request.body.customerId).toBe(1);
    req.flush(confirmedOrder());
    expect(navigate).toHaveBeenCalledWith(['/orders', 7]);
  });

  const limitLine = () => el().querySelector('p.limit');

  it('limitLineWithoutReview', async () => {
    await setup(['SALES'], null, stock({ confirmableLitres: 3000 }));
    await pickCustomer();
    await typeQuantity('2000');
    const line = limitLine()!;
    expect(line.textContent).toContain('Confirm without approval: up to 3,000 L');
    expect(line.textContent).not.toContain('new price not set yet');
    expect(line.textContent).toContain('\u2713');
    expect(line.classList).not.toContain('amber');
  });

  it('limitLineWithReviewSuffix', async () => {
    await setup(['SALES'], null, stock({ confirmableLitres: 3000, priceReviewOpen: true }));
    await pickCustomer();
    expect(limitLine()!.textContent!.replace(/\s+/g, ' ')).toContain(
      'Confirm without approval: up to 3,000 L \u2014 fuel received, new price not set yet',
    );
  });

  it('limitLineOverIsAmberAndMatchesButton', async () => {
    await setup(['SALES'], null, stock({ available: 3000, confirmableLitres: 3000 }));
    await pickCustomer();
    await typeQuantity('4500');
    const line = limitLine()!;
    expect(line.classList).toContain('amber');
    expect(line.textContent).toContain(
      'This order is 1,500 L over, so it goes to Management for approval.',
    );
    expect(line.textContent).not.toContain('\u2713');
    expect(button('Submit for approval')).toBeDefined();
  });

  it('limitLineZeroConfirmable', async () => {
    await setup(['SALES'], null, stock({ confirmableLitres: 0 }));
    await pickCustomer();
    await typeQuantity('10');
    expect(limitLine()!.textContent).toContain('up to 0 L');
    expect(limitLine()!.textContent).toContain('This order is 10 L over');
    expect(button('Submit for approval')).toBeDefined();
  });

  it('managementSeesNoSalesLimitLine', async () => {
    await setup(['MANAGEMENT'], null, stock({ confirmableLitres: 3000, priceReviewOpen: true }));
    await pickCustomer();
    await typeQuantity('4000');
    expect(limitLine()).toBeNull();
    expect(el().textContent).not.toContain('Confirm without approval');
  });

  it('confirmedEditCountsOnlyTheIncrease', async () => {
    await setupEdit(stock({ confirmableLitres: 1000 }));
    await typeQuantity('5800'); // order holds 5,000: increase 800 fits
    expect(limitLine()!.textContent).toContain('\u2713');
    expect(limitLine()!.classList).not.toContain('amber');
    await typeQuantity('6500'); // increase 1,500: 500 over
    expect(limitLine()!.classList).toContain('amber');
    expect(limitLine()!.textContent).toContain('This change is 500 L over');
    expect(button('Save')).toBeDefined();
  });

  it('managementSeesOldPriceLitresLeft', async () => {
    await setup(
      ['MANAGEMENT'],
      null,
      stock({ confirmableLitres: 3000, priceReviewOpen: true }),
      review({ oldPriceLitresRemaining: 2500 }),
    );
    const text = el().textContent!;
    expect(text).toContain('Old-price litres left: 2,500 L');
    const note = Array.from(el().querySelectorAll('p.note')).find((p) =>
      p.textContent!.includes('Old-price litres left'),
    )!;
    expect(note.classList).not.toContain('amber');
  });

  it('managementWithNoReviewSeesNoOldPriceLine', async () => {
    await setup(['MANAGEMENT'], null, stock({ priceReviewOpen: true }), null);
    expect(el().textContent).not.toContain('Old-price litres left');
  });

  it('managementWithoutOpenReviewMakesNoReviewCall', async () => {
    await setup(['MANAGEMENT'], null, stock({ priceReviewOpen: false }));
    ctrl.expectNone('/api/v1/prices/review');
    expect(el().textContent).not.toContain('Old-price litres left');
  });

  it('salesNeverCallsTheReviewEndpoint', async () => {
    await setup(['SALES'], null, stock({ priceReviewOpen: true }));
    ctrl.expectNone('/api/v1/prices/review');
    expect(el().textContent).not.toContain('Old-price litres left');
  });

  const approvalRequired = {
    status: 409,
    code: 'APPROVAL_REQUIRED',
    detail: 'Stock moved; this order needs approval.',
    reasons: ['OVERSELL'],
  };

  it('olderReviewResponseAfterTheReviewClosedIsIgnored', async () => {
    await setup(
      ['MANAGEMENT'],
      null,
      stock({ priceReviewOpen: true }),
      review({ oldPriceLitresRemaining: 2500 }),
    );
    await pickCustomer();
    await typeQuantity('100');
    // First reload: review still open, its answer stays pending.
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(approvalRequired, { status: 409, statusText: 'x' });
    ctrl.expectOne('/api/v1/stock').flush(stock({ priceReviewOpen: true }));
    const older = ctrl.expectOne('/api/v1/prices/review');
    await fixture.whenStable();
    expect(el().textContent).toContain('Old-price litres left: 2,500 L'); // no flicker
    // Second reload: the review has closed.
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(approvalRequired, { status: 409, statusText: 'x' });
    ctrl.expectOne('/api/v1/stock').flush(stock({ priceReviewOpen: false }));
    await fixture.whenStable();
    expect(older.cancelled).toBe(true);
    expect(el().textContent).not.toContain('Old-price litres left');
  });

  it('limitLineHiddenWhileTheStockReloadHasFailed', async () => {
    await setup(['SALES'], null, stock({ confirmableLitres: 3000 }));
    await pickCustomer();
    await typeQuantity('2000');
    expect(limitLine()).not.toBeNull();
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(approvalRequired, { status: 409, statusText: 'x' });
    ctrl
      .expectOne('/api/v1/stock')
      .flush({ status: 500, code: 'INTERNAL', detail: 'Boom' }, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(limitLine()).toBeNull();
    expect(button('Submit for approval')).toBeDefined();
  });

  it('oldPriceLineHiddenWhileTheStockReloadHasFailed', async () => {
    await setup(
      ['MANAGEMENT'],
      null,
      stock({ priceReviewOpen: true }),
      review({ oldPriceLitresRemaining: 2500 }),
    );
    await pickCustomer();
    await typeQuantity('100');
    button('Save and Confirm')!.click();
    ctrl.expectOne('/api/v1/orders').flush(approvalRequired, { status: 409, statusText: 'x' });
    ctrl
      .expectOne('/api/v1/stock')
      .flush({ status: 500, code: 'INTERNAL', detail: 'Boom' }, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(el().textContent).not.toContain('Old-price litres left');
  });

  it('confirmedEditAtOrBelowTheConfirmedQuantityShowsTick', async () => {
    await setupEdit(stock({ confirmableLitres: 0 }));
    await typeQuantity('4000');
    expect(limitLine()!.textContent).toContain('\u2713');
    expect(limitLine()!.classList).not.toContain('amber');
    await typeQuantity('5000');
    expect(limitLine()!.textContent).toContain('\u2713');
  });

  async function setupEdit(stockBody = stock()) {
    TestBed.configureTestingModule({
      imports: [OrderFormPage],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            me: signal({
              id: 1,
              username: 'u',
              fullName: 'U',
              roles: ['SALES'],
              mustChangePassword: false,
            }),
          },
        },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } },
        },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: vi.fn() } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrderFormPage);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/stock').flush(stockBody);
    ctrl.expectOne('/api/v1/orders/7').flush(confirmedOrder());
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/customers/1').flush(customer());
    await fixture.whenStable();
  }
});
