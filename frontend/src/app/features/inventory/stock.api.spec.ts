import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StockApi } from './stock.api';

describe('StockApi', () => {
  let api: StockApi;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(StockApi);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  it('currentGetsStock', () => {
    api.current().subscribe();
    expect(ctrl.expectOne('/api/v1/stock').request.method).toBe('GET');
  });

  it('movementsRepeatsTypeAndSendsFilter', () => {
    api
      .movements({
        types: ['RECEIPT', 'DELIVERY'],
        from: '2026-11-01',
        to: '2026-11-30',
        page: 2,
        size: 25,
      })
      .subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/v1/stock/movements');
    expect(req.request.params.getAll('type')).toEqual(['RECEIPT', 'DELIVERY']);
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.get('to')).toBe('2026-11-30');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('size')).toBe('25');
  });

  it('movementsWithoutFilterSendsNoParams', () => {
    api.movements().subscribe();
    expect(ctrl.expectOne('/api/v1/stock/movements').request.params.keys()).toEqual([]);
  });

  it('postsReceiptAdjustmentAndCostReset', () => {
    api.receive({ litres: 1, reference: 'r', mode: 'DELIVERED', purchasePrice: 1 }).subscribe();
    expect(ctrl.expectOne('/api/v1/stock/receipts').request.method).toBe('POST');
    api.adjust({ deltaLitres: -5, reason: 'x' }).subscribe();
    expect(ctrl.expectOne('/api/v1/stock/adjustments').request.body).toEqual({
      deltaLitres: -5,
      reason: 'x',
    });
    api.resetCost(58, 'go-live').subscribe();
    expect(ctrl.expectOne('/api/v1/stock/cost-reset').request.body).toEqual({
      avgCost: 58,
      reason: 'go-live',
    });
  });

  it('verifyGetsVerify', () => {
    api.verify().subscribe();
    expect(ctrl.expectOne('/api/v1/stock/verify').request.method).toBe('GET');
  });
});
