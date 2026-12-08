import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../core/models';

const API = '/api/v1/customers';

export type PaymentTerm = 'PREPAID' | 'COD' | 'POSTPAID';
export const PAYMENT_TERMS: PaymentTerm[] = ['PREPAID', 'COD', 'POSTPAID'];

export interface CustomerSummary {
  id: number;
  code: string;
  name: string;
  contactPerson: string | null;
  phone: string | null;
  defaultPaymentTerm: PaymentTerm;
  defaultPostpaidDays: number | null;
  priceAdjustment: number;
  active: boolean;
}

export interface AddressResponse {
  id: number;
  label: string;
  address: string;
  contactPerson: string | null;
  phone: string | null;
  active: boolean;
  version: number;
}

export interface CustomerResponse extends CustomerSummary {
  email: string | null;
  officeAddress: string | null;
  taxId: string | null;
  notes: string | null;
  /** Active addresses first. */
  addresses: AddressResponse[];
  version: number;
}

/** `active` and `version` apply to updates only; a new address is always active. */
export interface AddressRequest {
  label: string;
  address: string;
  contactPerson?: string | null;
  phone?: string | null;
  active?: boolean;
  version?: number;
}

/** `addresses` (at least one) is for create only; `active` and `version` for update only. */
export interface CustomerRequest {
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  officeAddress?: string | null;
  taxId?: string | null;
  defaultPaymentTerm: PaymentTerm;
  /** 1 to 365; required when the terms are POSTPAID. */
  defaultPostpaidDays?: number | null;
  active?: boolean;
  notes?: string | null;
  addresses?: AddressRequest[];
  version?: number;
}

export interface QuoteResponse {
  basePriceId: number;
  /** ISO instant, UTC. */
  priceEffectiveFrom: string;
  basePrice: number;
  priceAdjustment: number;
  unitPrice: number;
}

/** `POSTPAID 30`, `COD`, `PREPAID`. */
export function termsLabel(term: PaymentTerm, days: number | null): string {
  return term === 'POSTPAID' && days !== null ? `POSTPAID ${days}` : term;
}

@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly http = inject(HttpClient);

  list(q?: string, active?: boolean, term?: PaymentTerm): Observable<Page<CustomerSummary>> {
    let params = new HttpParams();
    if (q) {
      params = params.set('q', q);
    }
    if (active !== undefined) {
      params = params.set('active', active);
    }
    if (term) {
      params = params.set('term', term);
    }
    return this.http.get<Page<CustomerSummary>>(API, { params });
  }

  get(id: number): Observable<CustomerResponse> {
    return this.http.get<CustomerResponse>(`${API}/${id}`);
  }

  quote(id: number): Observable<QuoteResponse> {
    return this.http.get<QuoteResponse>(`${API}/${id}/quote`);
  }

  create(req: CustomerRequest): Observable<CustomerResponse> {
    return this.http.post<CustomerResponse>(API, req);
  }

  update(id: number, req: CustomerRequest): Observable<CustomerResponse> {
    return this.http.put<CustomerResponse>(`${API}/${id}`, req);
  }

  setAdjustment(id: number, priceAdjustment: number, version: number): Observable<CustomerResponse> {
    return this.http.put<CustomerResponse>(`${API}/${id}/price-adjustment`, {
      priceAdjustment,
      version,
    });
  }

  addAddress(id: number, req: AddressRequest): Observable<AddressResponse> {
    return this.http.post<AddressResponse>(`${API}/${id}/addresses`, req);
  }

  updateAddress(id: number, addressId: number, req: AddressRequest): Observable<AddressResponse> {
    return this.http.put<AddressResponse>(`${API}/${id}/addresses/${addressId}`, req);
  }
}
