import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { PriceReviewResponse } from '../prices/prices.api';
import { StockResponse } from '../inventory/stock.api';

/** `avgCost` and `margin` are null unless the caller is MANAGEMENT. */
export interface PriceTile {
  current: number | null;
  /** ISO instant, UTC. */
  since: string | null;
  nextPrice: number | null;
  nextFrom: string | null;
  avgCost: number | null;
  margin: number | null;
}

/** Orders created today (Manila), by their current state. */
export interface OrdersToday {
  newCount: number;
  awaitingApproval: number;
  confirmed: number;
  delivered: number;
  cancelled: number;
}

export interface Alerts {
  stockAdjustmentsToday: number;
  recountNeeded: boolean;
  oversold: number;
}

/** A tile the caller's roles do not allow is null; the page does not render it. */
export interface DashboardResponse {
  today: string;
  price: PriceTile | null;
  stock: StockResponse | null;
  priceReview: PriceReviewResponse | null;
  awaitingApproval: number | null;
  ordersToday: OrdersToday | null;
  myOpenNewOrders: number | null;
  alerts: Alerts | null;
}

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);

  get(): Observable<DashboardResponse> {
    return this.http.get<DashboardResponse>('/api/v1/dashboard');
  }
}
