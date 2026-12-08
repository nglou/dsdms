import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of, throwError } from 'rxjs';

const API = '/api/v1/prices';
const TOLERANCE = '/api/v1/settings/oversell-tolerance';

export interface PriceResponse {
  id: number;
  /** ISO instant, UTC. */
  effectiveFrom: string;
  basePrice: number;
  notes: string | null;
  inForce: boolean;
  scheduled: boolean;
  createdAt: string;
  createdByName: string;
  version: number;
}

/** Open review of the base price after fuel arrived (MANAGEMENT only). */
export interface PriceReviewResponse {
  id: number;
  /** ISO instant, UTC. */
  openedAt: string;
  receiptReference: string | null;
  avgCostBefore: number | null;
  avgCostNow: number | null;
  basePriceAtOpen: number | null;
  basePriceNow: number | null;
  marginNow: number | null;
  oldPriceLitresStart: number;
  oldPriceLitresRemaining: number;
  uncostedLitres: number;
  /** Receipts since the review opened, including the opening one. */
  receiptCount: number;
  /** ISO instant, UTC. */
  latestReceiptAt: string;
  latestReceiptReference: string | null;
}

export interface Tolerance {
  litres: number;
  version: number;
}

export interface CreatePriceRequest {
  basePrice: number;
  /** ISO instant; omitted means effective now. */
  effectiveFrom?: string;
  notes?: string;
}

export interface UpdatePriceRequest {
  basePrice: number;
  effectiveFrom: string;
  notes?: string;
  version: number;
}

@Injectable({ providedIn: 'root' })
export class PricesApi {
  private readonly http = inject(HttpClient);

  /** Changes for the period, oldest first; includes the one in force at the start of `from`. */
  list(from: string, to: string): Observable<PriceResponse[]> {
    const params = new HttpParams().set('from', from).set('to', to);
    return this.http.get<PriceResponse[]>(API, { params });
  }

  /** The price in force now, or null when there is none. */
  current(): Observable<PriceResponse | null> {
    return this.http
      .get<PriceResponse>(`${API}/current`)
      .pipe(
        catchError((e: HttpErrorResponse) => (e.status === 404 ? of(null) : throwError(() => e))),
      );
  }

  /** Future changes, oldest first. */
  scheduled(): Observable<PriceResponse[]> {
    return this.http.get<PriceResponse[]>(`${API}/scheduled`);
  }

  create(req: CreatePriceRequest): Observable<PriceResponse> {
    return this.http.post<PriceResponse>(API, req);
  }

  update(id: number, req: UpdatePriceRequest): Observable<PriceResponse> {
    return this.http.put<PriceResponse>(`${API}/${id}`, req);
  }

  delete(id: number, version: number): Observable<void> {
    return this.http.delete<void>(`${API}/${id}`, {
      params: new HttpParams().set('version', version),
    });
  }

  /** The open price review, or null (204) when none is open. MANAGEMENT only. */
  review(): Observable<PriceReviewResponse | null> {
    return this.http.get<PriceReviewResponse | null>(`${API}/review`);
  }

  /** Keeps the current price and closes the open review. */
  keep(): Observable<PriceReviewResponse> {
    return this.http.post<PriceReviewResponse>(`${API}/review/keep`, null);
  }

  tolerance(): Observable<Tolerance> {
    return this.http.get<Tolerance>(TOLERANCE);
  }

  setTolerance(litres: number, version: number): Observable<Tolerance> {
    return this.http.put<Tolerance>(TOLERANCE, { litres, version });
  }
}
