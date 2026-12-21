import { StockResponse } from '../inventory/stock.api';

/** Sales may not confirm `litres` alone: they exceed what can be sold without approval (D32, D33). */
export function beyondLimits(stock: StockResponse | null, litres: number): boolean {
  return stock !== null && litres > stock.confirmableLitres;
}

/** Why an order beyond the limits needs approval, in words with no cost figure. */
export function limitReason(stock: StockResponse | null, litres: number): string {
  // Over stock is the clearer reason; otherwise only an open price review can be limiting.
  return stock !== null && litres <= stock.available && stock.priceReviewOpen
    ? 'Fuel was received and the new price is not set yet'
    : 'Beyond what can be sold without approval';
}

/** Litres by which `litres` exceed what Sales may confirm alone; 0 when it fits or stock is unknown. */
export function litresOver(stock: StockResponse | null, litres: number): number {
  return stock === null ? 0 : Math.max(0, litres - stock.confirmableLitres);
}
