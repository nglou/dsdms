import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrderRequest, OrdersApi } from './orders.api';

describe('OrdersApi', () => {
  let api: OrdersApi;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OrdersApi);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  const call = (url: string, method: string, body?: unknown) => {
    const req = ctrl.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush({});
  };

  it('list sends the filters given plus paging', () => {
    api
      .list({
        stage: 'FOR_DELIVERY',
        q: 'acme',
        from: '2026-11-01',
        to: '2026-11-30',
        page: 2,
        size: 25,
      })
      .subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/v1/orders');
    expect(req.request.urlWithParams).toBe(
      '/api/v1/orders?stage=FOR_DELIVERY&q=acme&from=2026-11-01&to=2026-11-30&page=2&size=25',
    );
    req.flush({ content: [], totalElements: 0, number: 2, size: 25 });

    api.list({}).subscribe();
    const bare = ctrl.expectOne((r) => r.url === '/api/v1/orders');
    expect(bare.request.urlWithParams).toBe('/api/v1/orders?page=0&size=50');
    bare.flush({ content: [], totalElements: 0, number: 0, size: 50 });
  });

  it('calls get, create and update', () => {
    const req: OrderRequest = {
      customerId: 1,
      deliveryAddressId: 2,
      quantityLitres: 5000,
      requestedDeliveryDate: '2026-11-27',
      paymentTerm: 'COD',
      expectedPaymentMethod: 'CASH',
      invoiceRequested: false,
    };
    api.get(5).subscribe();
    call('/api/v1/orders/5', 'GET');
    api.create(req).subscribe();
    call('/api/v1/orders', 'POST', req);
    api.update(5, { ...req, version: 3 }).subscribe();
    call('/api/v1/orders/5', 'PUT', { ...req, version: 3 });
  });

  it('calls the action endpoints with their bodies', () => {
    api.confirm(5, 62, 1).subscribe();
    call('/api/v1/orders/5/confirm', 'POST', { expectedUnitPrice: 62, version: 1 });
    api.submit(5, 1).subscribe();
    call('/api/v1/orders/5/submit', 'POST', { version: 1 });
    api.approve(5, { unitPrice: 60, reason: 'deal', version: 2 }).subscribe();
    call('/api/v1/orders/5/approve', 'POST', { unitPrice: 60, reason: 'deal', version: 2 });
    api.returnToSales(5, 'reduce', 2).subscribe();
    call('/api/v1/orders/5/return', 'POST', { reason: 'reduce', version: 2 });
    api.withdraw(5, 2).subscribe();
    call('/api/v1/orders/5/withdraw', 'POST', { version: 2 });
    api.cancel(5, 'no truck', 2).subscribe();
    call('/api/v1/orders/5/cancel', 'POST', { reason: 'no truck', version: 2 });
    api.setInvoice(5, '004512', '2026-11-27', 2).subscribe();
    call('/api/v1/orders/5/invoice', 'PUT', {
      invoiceNo: '004512',
      invoiceDate: '2026-11-27',
      version: 2,
    });
    api.deliver(5, 2).subscribe();
    call('/api/v1/orders/5/deliver', 'POST', { version: 2 });
    api.undoDelivery(5, 'wrong', 3).subscribe();
    call('/api/v1/orders/5/undo-delivery', 'POST', { reason: 'wrong', version: 3 });
    api.history(5).subscribe();
    call('/api/v1/orders/5/history', 'GET');
  });
});
