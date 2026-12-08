import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CustomersApi, termsLabel } from './customers.api';

describe('CustomersApi', () => {
  let api: CustomersApi;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CustomersApi);
    ctrl = TestBed.inject(HttpTestingController);
  });
  afterEach(() => ctrl.verify());

  it('list sends only the filters given', () => {
    api.list('acme', true, 'COD').subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/v1/customers');
    expect(req.request.params.get('q')).toBe('acme');
    expect(req.request.params.get('active')).toBe('true');
    expect(req.request.params.get('term')).toBe('COD');
    req.flush({ content: [], totalElements: 0, number: 0, size: 50 });

    api.list().subscribe();
    const bare = ctrl.expectOne((r) => r.url === '/api/v1/customers');
    expect(bare.request.params.keys()).toEqual([]);
    bare.flush({ content: [], totalElements: 0, number: 0, size: 50 });
  });

  it('calls the detail, quote and write endpoints', () => {
    api.get(7).subscribe();
    expect(ctrl.expectOne('/api/v1/customers/7').request.method).toBe('GET');

    api.quote(7).subscribe();
    expect(ctrl.expectOne('/api/v1/customers/7/quote').request.method).toBe('GET');

    api.setAdjustment(7, -0.5, 2).subscribe();
    const adj = ctrl.expectOne('/api/v1/customers/7/price-adjustment');
    expect(adj.request.method).toBe('PUT');
    expect(adj.request.body).toEqual({ priceAdjustment: -0.5, version: 2 });

    api.addAddress(7, { label: 'Plant', address: 'X' }).subscribe();
    expect(ctrl.expectOne('/api/v1/customers/7/addresses').request.method).toBe('POST');

    api.updateAddress(7, 3, { label: 'Plant', address: 'X', active: false, version: 1 }).subscribe();
    expect(ctrl.expectOne('/api/v1/customers/7/addresses/3').request.method).toBe('PUT');

    api.create({ name: 'A', defaultPaymentTerm: 'COD' }).subscribe();
    expect(ctrl.expectOne('/api/v1/customers').request.method).toBe('POST');

    api.update(7, { name: 'A', defaultPaymentTerm: 'COD', version: 1 }).subscribe();
    expect(ctrl.expectOne('/api/v1/customers/7').request.method).toBe('PUT');
  });

  it('termsLabel shows days only for postpaid', () => {
    expect(termsLabel('POSTPAID', 30)).toBe('POSTPAID 30');
    expect(termsLabel('COD', null)).toBe('COD');
    expect(termsLabel('PREPAID', null)).toBe('PREPAID');
  });
});
