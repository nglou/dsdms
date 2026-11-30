import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../core/models';

const API = '/api/v1/stock';

export type MovementType =
  'RECEIPT' | 'ADJUSTMENT' | 'COMMIT' | 'RELEASE' | 'DELIVERY' | 'DELIVERY_REVERSAL' | 'COST_RESET';
export const MOVEMENT_TYPES: MovementType[] = [
  'RECEIPT',
  'ADJUSTMENT',
  'COMMIT',
  'RELEASE',
  'DELIVERY',
  'DELIVERY_REVERSAL',
  'COST_RESET',
];

export type ReceiptMode = 'DELIVERED' | 'PICKED_UP';

/** `avgCost` and `stockValue` are null unless the caller is MANAGEMENT. */
export interface StockResponse {
  onHand: number;
  committed: number;
  available: number;
  oversold: number;
  recountNeeded: boolean;
  avgCost: number | null;
  stockValue: number | null;
  confirmableLitres: number;
  priceReviewOpen: boolean;
}

/** Cost fields are null/absent for roles that may not see them; `avgCostAfter` is MANAGEMENT only. */
export interface MovementResponse {
  id: number;
  /** ISO instant, UTC. */
  createdAt: string;
  type: MovementType;
  onHandDelta: number;
  committedDelta: number;
  onHandAfter: number;
  committedAfter: number;
  orderId: number | null;
  orderNo: string | null;
  reference: string | null;
  reason: string | null;
  notes: string | null;
  receiptMode: ReceiptMode | null;
  purchasePrice: number | null;
  pickupCost: number | null;
  landedCost: number | null;
  avgCostAfter: number | null;
  createdByName: string;
}

export interface MovementFilter {
  types?: MovementType[];
  /** `yyyy-MM-dd`, Manila. */
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

export interface ReceiptRequest {
  litres: number;
  reference: string;
  notes?: string;
  mode: ReceiptMode;
  purchasePrice: number;
  /** Only for PICKED_UP. */
  pickupCost?: number;
}

/** Exactly one of `deltaLitres` and `countedOnHand`. */
export interface AdjustmentRequest {
  deltaLitres?: number;
  countedOnHand?: number;
  reason: string;
}

export interface VerifyResponse {
  onHand: number;
  committed: number;
  logOnHand: number;
  logCommitted: number;
  matches: boolean;
}

@Injectable({ providedIn: 'root' })
export class StockApi {
  private readonly http = inject(HttpClient);

  current(): Observable<StockResponse> {
    return this.http.get<StockResponse>(API);
  }

  /** Newest first. */
  movements(filter: MovementFilter = {}): Observable<Page<MovementResponse>> {
    let params = new HttpParams();
    for (const t of filter.types ?? []) {
      params = params.append('type', t);
    }
    if (filter.from) {
      params = params.set('from', filter.from);
    }
    if (filter.to) {
      params = params.set('to', filter.to);
    }
    if (filter.page !== undefined) {
      params = params.set('page', filter.page);
    }
    if (filter.size !== undefined) {
      params = params.set('size', filter.size);
    }
    return this.http.get<Page<MovementResponse>>(`${API}/movements`, { params });
  }

  receive(req: ReceiptRequest): Observable<MovementResponse> {
    return this.http.post<MovementResponse>(`${API}/receipts`, req);
  }

  adjust(req: AdjustmentRequest): Observable<MovementResponse> {
    return this.http.post<MovementResponse>(`${API}/adjustments`, req);
  }

  resetCost(avgCost: number, reason: string): Observable<MovementResponse> {
    return this.http.post<MovementResponse>(`${API}/cost-reset`, { avgCost, reason });
  }

  verify(): Observable<VerifyResponse> {
    return this.http.get<VerifyResponse>(`${API}/verify`);
  }
}
