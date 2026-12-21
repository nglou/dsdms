import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { Role } from '../../core/models';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { ConfirmOrderDialogComponent, STALE } from './confirm-order-dialog.component';
import { OrderDetailPage } from './order-detail.page';
import { HistoryEntry, OrderResponse } from './orders.api';
import { ReasonDialogComponent } from './reason-dialog.component';
import { quote, stock } from '../../../testing/fixtures';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const order = (over: Partial<OrderResponse> = {}): OrderResponse =>
  ({
    id: 7,
    orderNo: 'SO-261126-0003',
    orderType: 'STANDARD',
    customerId: 1,
    customerCode: 'C-00042',
    customerName: 'Acme Construction',
    deliveryAddressId: 11,
    deliveryAddressLabel: 'Plant 2',
    deliveryAddress: 'Km 14 National Road',
    quantityLitres: 5000,
    requestedDeliveryDate: '2026-11-27',
    paymentTerm: 'POSTPAID',
    postpaidDays: 30,
    expectedPaymentMethod: 'CHEQUE',
    invoiceRequested: true,
    invoiceNo: null,
    invoiceDate: null,
    orderStatus: 'NEW',
    deliveryStatus: 'UNSCHEDULED',
    paymentStatus: 'UNPAID',
    stage: 'NEW',
    basePrice: null,
    priceAdjustment: null,
    unitPrice: null,
    priceOverridden: false,
    priceOverrideReason: null,
    approvalReasons: null,
    totalAmount: null,
    amountPaid: null,
    balance: null,
    paymentDueDate: null,
    cancelReason: null,
    notes: null,
    version: 4,
    ...over,
  }) as unknown as OrderResponse;

const confirmed = (over: Partial<OrderResponse> = {}): OrderResponse =>
  order({
    orderStatus: 'CONFIRMED',
    stage: 'FOR_DELIVERY',
    basePrice: 62.5,
    priceAdjustment: -0.5,
    unitPrice: 62,
    totalAmount: 310000,
    amountPaid: 100000,
    balance: 210000,
    paymentStatus: 'PARTIAL',
    paymentDueDate: '2026-12-27',
    ...over,
  });

const awaiting = (over: Partial<OrderResponse> = {}): OrderResponse =>
  order({
    orderStatus: 'AWAITING_APPROVAL',
    stage: 'AWAITING_APPROVAL',
    approvalReasons: ['OVERSELL'],
    ...over,
  });

const history: HistoryEntry[] = [
  {
    at: '2026-11-26T01:14:00Z',
    action: 'CREATE',
    byName: 'A. Lim',
    before: null,
    after: { orderStatus: 'NEW' },
  },
  {
    at: '2026-11-26T01:15:00Z',
    action: 'CONFIRM',
    byName: 'A. Lim',
    before: null,
    after: { unitPrice: 62 },
  },
];

describe('OrderDetailPage', () => {
  const open = vi.fn();
  let fixture: ComponentFixture<OrderDetailPage>;
  let ctrl: HttpTestingController;

  async function setup(
    roles: Role[],
    body: OrderResponse,
    stockBody = stock(),
    managementPanelOk = true,
  ) {
    TestBed.configureTestingModule({
      imports: [OrderDetailPage],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            me: signal({ id: 1, username: 'u', fullName: 'U', roles, mustChangePassword: false }),
            hasRole: (...r: Role[]) =>
              roles.includes('MANAGEMENT') || r.some((x) => roles.includes(x)),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }) } },
        },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrderDetailPage);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/orders/7').flush(body);
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stockBody);
    await fixture.whenStable();
    if (roles.includes('MANAGEMENT') && body.orderStatus === 'AWAITING_APPROVAL' && managementPanelOk) {
      // the approval panel loads its own figures
      ctrl.expectOne('/api/v1/stock').flush(stockBody);
      ctrl.expectOne(`/api/v1/customers/${body.customerId}/quote`).flush(quote());
      ctrl.expectOne('/api/v1/prices/review').flush(null, { status: 204, statusText: 'No Content' });
      await fixture.whenStable();
    }
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const actions = () =>
    Array.from(el().querySelectorAll<HTMLElement>('.actions button, .actions a')).map((b) =>
      b.textContent!.trim(),
    );
  const button = (t: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent?.trim() === t,
    );

  beforeEach(() => open.mockReset());
  afterEach(() => ctrl.verify());

  it('showsTheOrder', async () => {
    await setup(['SALES'], confirmed());
    const t = text();
    expect(t).toContain('SO-261126-0003');
    expect(t).toContain('Acme Construction');
    expect(t).toContain('Confirmed');
    expect(t).toContain('Unscheduled');
    expect(t).toContain('Partial');
    expect(t).toContain('5,000 L');
    expect(t).toContain('62.0000');
    expect(t).toContain('₱310,000.00');
    expect(t).toContain('₱100,000.00');
    expect(t).toContain('₱210,000.00');
    expect(t).toContain('POSTPAID 30');
    expect(t).toContain('12/27/2026');
    expect(t).toContain('Plant 2');
    expect(t).toContain('Created (New)');
    expect(t).toContain('Confirmed @ 62.0000');
    expect(t).not.toContain('Price set by Management');
  });

  it('showsThatManagementSetThePrice', async () => {
    await setup(['SALES'], confirmed({ priceOverridden: true, priceOverrideReason: 'Loyal' }));
    expect(text()).toContain('Price set by Management');
  });

  it('buttonsForDeliveryUserOnConfirmedOrder', async () => {
    await setup(['DELIVERY'], confirmed());
    expect(actions()).toEqual(['Mark delivered']);
    expect(el().querySelector('form[name=invoice]')).toBeNull();
  });

  it('buttonsForSalesOnNewOrder', async () => {
    await setup(['SALES'], order());
    expect(actions()).toEqual(['Edit', 'Confirm', 'Cancel order']);
  });

  it('salesOnAwaitingSeesWithdrawAndReasonNoCost', async () => {
    await setup(['SALES'], awaiting({ approvalReasons: ['OVERSELL', 'PRICE_REVIEW'] }));
    expect(actions()).toEqual(['Withdraw', 'Cancel order']);
    const t = text();
    expect(t).toContain('Management will approve or return this order.');
    expect(t).toContain('beyond the stock');
    expect(t).toContain('new price is not set');
    expect(t).not.toContain('Average cost');
    expect(t).not.toContain('Margin');
    expect(el().querySelector('app-approval-panel')).toBeNull();
  });

  it('managementOnAwaitingSeesThePanelAndWithdraw', async () => {
    await setup(['MANAGEMENT'], awaiting());
    expect(el().querySelector('app-approval-panel')).not.toBeNull();
    expect(text()).toContain('Average cost');
    expect(actions()).toEqual(['Withdraw', 'Cancel order']);
  });

  it('undoOnlyForManagement', async () => {
    const delivered = confirmed({ deliveryStatus: 'DELIVERED' });
    await setup(['SALES'], delivered);
    expect(actions()).not.toContain('Undo delivered');
    expect(actions()).not.toContain('Mark delivered');
    expect(actions()).not.toContain('Edit');
    expect(actions()).not.toContain('Cancel order');
    TestBed.resetTestingModule();
    await setup(['MANAGEMENT'], delivered);
    expect(actions()).toEqual(['Undo delivered']);
  });

  it('cancelSendsReason', async () => {
    await setup(['SALES'], order());
    open.mockReturnValue({ afterClosed: () => of('Customer changed mind') });
    button('Cancel order')!.click();
    expect(open).toHaveBeenCalledWith(ReasonDialogComponent, expect.anything());
    const req = ctrl.expectOne('/api/v1/orders/7/cancel');
    expect(req.request.body).toEqual({ reason: 'Customer changed mind', version: 4 });
    req.flush(order({ orderStatus: 'CANCELLED', stage: 'CANCELLED', cancelReason: 'x', version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
    await fixture.whenStable();
    expect(text()).toContain('Cancelled');
  });

  it('invoiceFormHiddenWhenCancelled', async () => {
    await setup(
      ['SALES'],
      order({ orderStatus: 'CANCELLED', stage: 'CANCELLED', cancelReason: 'Gone' }),
    );
    expect(el().querySelector('form[name=invoice]')).toBeNull();
    expect(actions()).toEqual([]);
    expect(text()).toContain('Gone');
  });

  it('savesTheInvoice', async () => {
    await setup(['PAYMENTS'], confirmed());
    const no = el().querySelector<HTMLInputElement>('input[name=invoiceNo]')!;
    no.value = '004512';
    no.dispatchEvent(new Event('input'));
    const date = el().querySelector<HTMLInputElement>('input[name=invoiceDate]')!;
    date.value = '11/27/2026';
    date.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Save')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/invoice');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      invoiceNo: '004512',
      invoiceDate: '2026-11-27',
      version: 4,
    });
    req.flush(confirmed({ invoiceNo: '004512', invoiceDate: '2026-11-27', version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('sendsATypedInvoiceDateAsIso', async () => {
    await setup(['PAYMENTS'], confirmed());
    const no = el().querySelector<HTMLInputElement>('input[name=invoiceNo]')!;
    no.value = '77';
    no.dispatchEvent(new Event('input'));
    const date = el().querySelector<HTMLInputElement>('input[name=invoiceDate]')!;
    date.value = '1/5/2027';
    date.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button('Save')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/invoice');
    expect(req.request.body).toEqual({ invoiceNo: '77', invoiceDate: '2027-01-05', version: 4 });
    req.flush(confirmed({ invoiceNo: '77', invoiceDate: '2027-01-05', version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('showsOneInvoiceDateMessageForEachCause', async () => {
    await setup(['PAYMENTS'], confirmed());
    const date = el().querySelector<HTMLInputElement>('input[name=invoiceDate]')!;
    date.value = '13/01/2026';
    date.dispatchEvent(new Event('input'));
    date.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text()).toContain('Enter the date as MM/DD/YYYY.');
    expect(text()).not.toContain('Enter the invoice date.');
    date.value = '';
    date.dispatchEvent(new Event('input'));
    date.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text()).toContain('Enter the invoice date.');
    expect(text()).not.toContain('Enter the date as MM/DD/YYYY.');
  });

  it('deliverWarnsWhenStockShort', async () => {
    await setup(['DELIVERY'], confirmed(), stock({ onHand: 3000 }));
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Mark delivered')!.click();
    expect(open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({
          message: expect.stringContaining('Only 3,000 L is on hand'),
        }),
      }),
    );
    const req = ctrl.expectOne('/api/v1/orders/7/deliver');
    expect(req.request.body).toEqual({ version: 4 });
    req.flush(confirmed({ deliveryStatus: 'DELIVERED', version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('deliverDoesNotWarnWhenStockCovers', async () => {
    await setup(['DELIVERY'], confirmed());
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    button('Mark delivered')!.click();
    const data = open.mock.calls[0][1].data;
    expect(data.message).not.toContain('on hand');
  });

  it('salesConfirmsAtAFreshQuote', async () => {
    await setup(['SALES'], order());
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Confirm')!.click();
    ctrl.expectOne('/api/v1/customers/1/quote').flush(quote());
    await fixture.whenStable();
    expect(open).toHaveBeenCalledWith(
      ConfirmDialogComponent,
      expect.objectContaining({
        data: expect.objectContaining({ message: expect.stringContaining('62.0000') }),
      }),
    );
    const req = ctrl.expectOne('/api/v1/orders/7/confirm');
    expect(req.request.body).toEqual({ expectedUnitPrice: 62, version: 4 });
    req.flush(confirmed({ version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('salesBeyondTheLimitsSubmitsForApproval', async () => {
    await setup(['SALES'], order(), stock({ confirmableLitres: 1000 }));
    expect(actions()).toEqual(['Edit', 'Submit for approval', 'Cancel order']);
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Submit for approval')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/submit');
    expect(req.request.body).toEqual({ version: 4 });
    req.flush(awaiting({ version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('showsApprovalRequiredInlineAndOffersSubmit', async () => {
    await setup(['SALES'], order());
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Confirm')!.click();
    ctrl.expectOne('/api/v1/customers/1/quote').flush(quote());
    await fixture.whenStable();
    ctrl
      .expectOne('/api/v1/orders/7/confirm')
      .flush(
        { status: 409, code: 'APPROVAL_REQUIRED', detail: 'More than the fuel in stock.' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(text()).toContain('More than the fuel in stock.');
    ctrl.expectOne('/api/v1/stock').flush(stock());
    await fixture.whenStable();
    expect(actions()).toContain('Submit for approval');
    expect(actions()).not.toContain('Confirm');
  });

  it('managementConfirmsFromTheDialogWithThePanel', async () => {
    await setup(['MANAGEMENT'], order());
    const result = confirmed({ version: 5 });
    open.mockReturnValue({ afterClosed: () => of(result) });
    button('Confirm')!.click();
    expect(open).toHaveBeenCalledWith(ConfirmOrderDialogComponent, expect.anything());
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
    await fixture.whenStable();
    expect(text()).toContain('₱310,000.00');
  });

  it('customerNameIsALinkOnlyForRolesThatCanOpenCustomers', async () => {
    await setup(['SALES'], order());
    expect(el().querySelector('h1 a')?.getAttribute('href')).toBe('/customers/1');
    TestBed.resetTestingModule();
    await setup(['INVENTORY'], order());
    expect(el().querySelector('h1 a')).toBeNull();
    expect(el().querySelector('h1')?.textContent).toContain('Acme Construction');
  });

  it('undoSendsReason', async () => {
    await setup(['MANAGEMENT'], confirmed({ deliveryStatus: 'DELIVERED' }));
    open.mockReturnValue({ afterClosed: () => of('Wrong order') });
    button('Undo delivered')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/undo-delivery');
    expect(req.request.body).toEqual({ reason: 'Wrong order', version: 4 });
    req.flush(confirmed({ version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('withdrawSendsVersion', async () => {
    await setup(['SALES'], awaiting());
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Withdraw')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/withdraw');
    expect(req.request.body).toEqual({ version: 4 });
    req.flush(order({ version: 5 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('showsAnActionErrorInline', async () => {
    await setup(['SALES'], order());
    open.mockReturnValue({ afterClosed: () => of('Gone') });
    button('Cancel order')!.click();
    ctrl
      .expectOne('/api/v1/orders/7/cancel')
      .flush(
        { status: 409, code: 'INVALID_ORDER_STATE', detail: 'This order can no longer be cancelled.' },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain(
      'This order can no longer be cancelled.',
    );
  });

  const STALE_PROBLEM = { status: 409, code: 'STALE_VERSION', detail: 'stale' };

  it('panelStaleVersionReloadsTheOrderAndNextApproveUsesTheNewVersion', async () => {
    await setup(['MANAGEMENT'], awaiting());
    button('Approve')!.click();
    ctrl
      .expectOne('/api/v1/orders/7/approve')
      .flush(STALE_PROBLEM, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/orders/7').flush(awaiting({ version: 9 }));
    await fixture.whenStable();
    expect(text()).toContain('Someone else changed this order');
    button('Approve')!.click();
    const req = ctrl.expectOne('/api/v1/orders/7/approve');
    expect(req.request.body).toEqual({ expectedUnitPrice: 62, version: 9 });
    req.flush(confirmed({ version: 10 }));
    ctrl.expectOne('/api/v1/orders/7/history').flush(history);
    ctrl.expectOne('/api/v1/stock').flush(stock());
  });

  it('confirmDialogStaleVersionReloadsTheOrderAndShowsTheMessage', async () => {
    await setup(['MANAGEMENT'], order());
    open.mockReturnValue({ afterClosed: () => of(STALE) });
    button('Confirm')!.click();
    ctrl.expectOne('/api/v1/orders/7').flush(order({ version: 9 }));
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain(
      'Someone else changed this order',
    );
  });

  // The API sends deliveryStatus null until an order is confirmed.
  it('rendersANewOrderWithNoDeliveryStatus', async () => {
    await setup(['SALES'], order({ deliveryStatus: null }));
    expect(el().querySelector('.statuses')?.textContent).toContain('New · — · Unpaid');
    expect(text()).toContain('Acme Construction');
    expect(el().querySelectorAll('.timeline li').length).toBe(history.length);
  });

  it('rendersAnAwaitingOrderWithNoDeliveryStatusAndThePanel', async () => {
    await setup(['MANAGEMENT'], awaiting({ deliveryStatus: null }));
    expect(el().querySelector('.statuses')?.textContent).toContain('Awaiting approval · — · Unpaid');
    expect(el().querySelector('app-approval-panel')).not.toBeNull();
    expect(el().querySelectorAll('.timeline li').length).toBe(history.length);
  });
});
