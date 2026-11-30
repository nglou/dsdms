import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PricesApi } from './prices.api';

describe('PricesApi', () => {
  let api: PricesApi;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PricesApi);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  it('list sends from and to', () => {
    api.list('2026-11-01', '2026-11-30').subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/v1/prices');
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    req.flush([]);
  });

  it('current turns 404 into null', () => {
    let result: unknown = 'unset';
    api.current().subscribe((p) => (result = p));
    ctrl
      .expectOne('/api/v1/prices/current')
      .flush({ code: 'PRICE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    expect(result).toBeNull();
  });

  it('current rethrows other errors', () => {
    let status = 0;
    api.current().subscribe({ error: (e) => (status = e.status) });
    ctrl.expectOne('/api/v1/prices/current').flush({}, { status: 500, statusText: 'Err' });
    expect(status).toBe(500);
  });

  it('scheduled, create, update and delete use the right calls', () => {
    api.scheduled().subscribe();
    ctrl.expectOne('/api/v1/prices/scheduled').flush([]);

    api.create({ basePrice: 62.5 }).subscribe();
    const c = ctrl.expectOne('/api/v1/prices');
    expect(c.request.method).toBe('POST');
    expect(c.request.body).toEqual({ basePrice: 62.5 });
    c.flush({});

    api
      .update(4, { basePrice: 63, effectiveFrom: '2026-12-01T00:00:00.000Z', version: 2 })
      .subscribe();
    const u = ctrl.expectOne('/api/v1/prices/4');
    expect(u.request.method).toBe('PUT');
    u.flush({});

    api.delete(4, 2).subscribe();
    const d = ctrl.expectOne((r) => r.url === '/api/v1/prices/4');
    expect(d.request.method).toBe('DELETE');
    expect(d.request.params.get('version')).toBe('2');
    d.flush(null, { status: 204, statusText: 'No Content' });
  });
});
