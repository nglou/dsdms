import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../core/models';
import { PaymentTerm } from '../customers/customers.api';
import { Stage } from './stage';

const API = '/api/v1/orders';

export type OrderStatus = 'NEW' | 'AWAITING_APPROVAL' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export type DeliveryStatus = 'UNSCHEDULED' | 'SCHEDULED' | 'DELIVERED';
export type PaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type PaymentMethod = 'CASH' | 'CHEQUE' | 'BANK_TRANSFER' | 'OTHER';
export const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'CHEQUE', 'BANK_TRANSFER', 'OTHER'];
export type ApprovalReason = 'OVERSELL' | 'PRICE_REVIEW';

export interface OrderSummary {
  id: number;
  orderNo: string;
  customerId: number;
  customerName: string;
  quantityLitres: number;
  /** `yyyy-MM-dd`. */
  requestedDeliveryDate: string;
  stage: Stage;
  orderStatus: OrderStatus;
  deliveryStatus: DeliveryStatus | null;
  paymentStatus: PaymentStatus;
  totalAmount: number | null;
  balance: number | null;
}

/** Instants are ISO UTC, dates `yyyy-MM-dd`; prices and money are null until the order is confirmed. */
export interface OrderResponse {
  id: number;
  orderNo: string;
  orderType: 'STANDARD' | 'OPENING_BALANCE';
  customerId: number;
  customerCode: string;
  customerName: string;
  deliveryAddressId: number;
  deliveryAddressLabel: string;
  deliveryAddress: string;
  quantityLitres: number;
  requestedDeliveryDate: string;
  paymentTerm: PaymentTerm;
  postpaidDays: number | null;
  expectedPaymentMethod: PaymentMethod;
  invoiceRequested: boolean;
  invoiceNo: string | null;
  invoiceDate: string | null;
  orderStatus: OrderStatus;
  deliveryStatus: DeliveryStatus | null;
  paymentStatus: PaymentStatus;
  stage: Stage;
  basePriceId: number | null;
  basePrice: number | null;
  priceAdjustment: number | null;
  unitPrice: number | null;
  priceOverridden: boolean;
  priceOverrideReason: string | null;
  approvalReasons: ApprovalReason[] | null;
  submittedAt: string | null;
  submittedBy: number | null;
  submittedByName: string | null;
  approvedAt: string | null;
  approvedBy: number | null;
  approvedByName: string | null;
  totalAmount: number | null;
  amountPaid: number | null;
  balance: number | null;
  paymentDueDate: string | null;
  confirmedAt: string | null;
  confirmedBy: number | null;
  confirmedByName: string | null;
  deliveredAt: string | null;
  deliveredBy: number | null;
  deliveredByName: string | null;
  cancelledAt: string | null;
  cancelledBy: number | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  notes: string | null;
  createdAt: string;
  createdBy: number | null;
  createdByName: string | null;
  updatedAt: string;
  updatedBy: number | null;
  version: number;
}

/**
 * `version` is for edits only. `confirm` and `submit` are exclusive and never sent when editing a CONFIRMED
 * order; `expectedUnitPrice` goes with `confirm`.
 */
export interface OrderRequest {
  customerId: number;
  deliveryAddressId: number;
  quantityLitres: number;
  requestedDeliveryDate: string;
  paymentTerm: PaymentTerm;
  /** Only for POSTPAID. */
  postpaidDays?: number | null;
  expectedPaymentMethod: PaymentMethod;
  invoiceRequested: boolean;
  notes?: string | null;
  confirm?: boolean;
  submit?: boolean;
  expectedUnitPrice?: number;
  version?: number;
}

export interface ApproveRequest {
  /** Checked against the price in force; required unless `unitPrice` is given. */
  expectedUnitPrice?: number;
  /** Management's own price for this order; needs a `reason`. */
  unitPrice?: number;
  reason?: string;
  version: number;
}

/** Oldest first. `before` and `after` hold only the fields that changed. */
export interface HistoryEntry {
  /** ISO instant, UTC. */
  at: string;
  action: string;
  byName: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface OrderFilter {
  stage?: Stage;
  customerId?: number;
  /** `yyyy-MM-dd`. */
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  size?: number;
}

/** Shown when an order action hits STALE_VERSION; the order is reloaded alongside. */
export const ORDER_CHANGED = 'Someone else changed this order. It has been reloaded; check it and try again.';

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);

  list(filter: OrderFilter = {}): Observable<Page<OrderSummary>> {
    let params = new HttpParams();
    if (filter.stage) {
      params = params.set('stage', filter.stage);
    }
    if (filter.customerId !== undefined) {
      params = params.set('customerId', filter.customerId);
    }
    if (filter.q) {
      params = params.set('q', filter.q);
    }
    if (filter.from) {
      params = params.set('from', filter.from);
    }
    if (filter.to) {
      params = params.set('to', filter.to);
    }
    params = params.set('page', filter.page ?? 0).set('size', filter.size ?? 50);
    return this.http.get<Page<OrderSummary>>(API, { params });
  }

  get(id: number): Observable<OrderResponse> {
    return this.http.get<OrderResponse>(`${API}/${id}`);
  }

  create(req: OrderRequest): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(API, req);
  }

  update(id: number, req: OrderRequest): Observable<OrderResponse> {
    return this.http.put<OrderResponse>(`${API}/${id}`, req);
  }

  confirm(id: number, expectedUnitPrice: number, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/confirm`, { expectedUnitPrice, version });
  }

  submit(id: number, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/submit`, { version });
  }

  approve(id: number, req: ApproveRequest): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/approve`, req);
  }

  returnToSales(id: number, reason: string, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/return`, { reason, version });
  }

  withdraw(id: number, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/withdraw`, { version });
  }

  cancel(id: number, reason: string, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/cancel`, { reason, version });
  }

  setInvoice(
    id: number,
    invoiceNo: string,
    invoiceDate: string,
    version: number,
  ): Observable<OrderResponse> {
    return this.http.put<OrderResponse>(`${API}/${id}/invoice`, {
      invoiceNo,
      invoiceDate,
      version,
    });
  }

  deliver(id: number, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/deliver`, { version });
  }

  undoDelivery(id: number, reason: string, version: number): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${API}/${id}/undo-delivery`, { reason, version });
  }

  history(id: number): Observable<HistoryEntry[]> {
    return this.http.get<HistoryEntry[]>(`${API}/${id}/history`);
  }
}
