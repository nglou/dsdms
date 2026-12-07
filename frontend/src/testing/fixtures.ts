import { HttpErrorResponse } from '@angular/common/http';
import { throwError } from 'rxjs';
import { QuoteResponse } from '../app/features/customers/customers.api';
import { StockResponse } from '../app/features/inventory/stock.api';
import { PriceReviewResponse } from '../app/features/prices/prices.api';

export const stock = (over: Partial<StockResponse> = {}): StockResponse => ({
  onHand: 48000,
  committed: 12500,
  available: 35500,
  oversold: 0,
  recountNeeded: false,
  avgCost: null,
  stockValue: null,
  confirmableLitres: 35500,
  priceReviewOpen: false,
  ...over,
});

export const quote = (over: Partial<QuoteResponse> = {}): QuoteResponse => ({
  basePriceId: 3,
  priceEffectiveFrom: '2026-11-26T00:00:00Z',
  basePrice: 62.5,
  priceAdjustment: -0.5,
  unitPrice: 62,
  ...over,
});

export const review = (over: Partial<PriceReviewResponse> = {}): PriceReviewResponse => ({
  id: 1,
  openedAt: '2026-11-29T01:14:00Z',
  receiptReference: 'DR-1001',
  avgCostBefore: 57,
  avgCostNow: 58.0714,
  basePriceAtOpen: 62.5,
  basePriceNow: 62.5,
  marginNow: 4.4286,
  oldPriceLitresStart: 30000,
  oldPriceLitresRemaining: 12000,
  uncostedLitres: 0,
  receiptCount: 1,
  latestReceiptAt: '2026-11-29T01:14:00Z',
  latestReceiptReference: 'DR-1001',
  ...over,
});

/** A failed API call with the server's Problem body, for mocks that return observables. */
export const problem = (status: number, code: string, detail = 'x') =>
  throwError(() => new HttpErrorResponse({ status, error: { status, code, detail } }));
