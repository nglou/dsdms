import { formatDate, formatLitres, formatPrice } from '../../shared/format';
import { PaymentTerm, termsLabel } from '../customers/customers.api';
import { HistoryEntry } from './orders.api';

const REASON_WORDS: Record<string, string> = {
  OVERSELL: 'beyond stock',
  PRICE_REVIEW: 'new price not set',
};

type Fields = Record<string, unknown> | null;

const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const price = (v: unknown): string => formatPrice(typeof v === 'number' ? v : null);
const date = (v: unknown): string => (typeof v === 'string' ? formatDate(v) : '');

function changed(entry: HistoryEntry, key: string): boolean {
  return JSON.stringify(entry.before?.[key] ?? null) !== JSON.stringify(entry.after?.[key] ?? null);
}

function terms(fields: Fields): string {
  return fields && typeof fields['paymentTerm'] === 'string'
    ? termsLabel(
        fields['paymentTerm'] as PaymentTerm,
        typeof fields['postpaidDays'] === 'number' ? fields['postpaidDays'] : null,
      )
    : '';
}

function edits(entry: HistoryEntry): string {
  const { before, after } = entry;
  const parts: string[] = [];
  if (changed(entry, 'quantityLitres')) {
    const from = typeof before?.['quantityLitres'] === 'number' ? before['quantityLitres'] : null;
    const to = typeof after?.['quantityLitres'] === 'number' ? after['quantityLitres'] : null;
    parts.push(
      `quantity ${from === null ? '' : formatLitres(from).replace(/ L$/, '')} → ${to === null ? '' : formatLitres(to)}`,
    );
  }
  if (changed(entry, 'deliveryAddressId')) {
    parts.push('address');
  }
  if (changed(entry, 'requestedDeliveryDate')) {
    parts.push(
      `requested date ${date(before?.['requestedDeliveryDate'])} → ${date(after?.['requestedDeliveryDate'])}`,
    );
  }
  if (changed(entry, 'paymentTerm') || changed(entry, 'postpaidDays')) {
    parts.push(`terms ${terms(before)} → ${terms(after)}`);
  }
  if (changed(entry, 'notes')) {
    parts.push('notes');
  }
  return parts.length ? `Edited: ${parts.join('; ')}` : 'Edited';
}

/** One timeline line for an order's audit entry; the page adds the time and who did it. */
export function describeEntry(entry: HistoryEntry): string {
  const after = entry.after ?? {};
  switch (entry.action) {
    case 'CREATE':
      return 'Created (New)';
    case 'SUBMIT': {
      const reasons = Array.isArray(after['approvalReasons'])
        ? (after['approvalReasons'] as string[]).map((r) => REASON_WORDS[r] ?? r)
        : [];
      return reasons.length
        ? `Submitted for approval: ${reasons.join(', ')}`
        : 'Submitted for approval';
    }
    case 'APPROVE':
      return after['priceOverridden']
        ? `Approved @ ${price(after['unitPrice'])} (price set by Management: ${str(after['priceOverrideReason'])})`
        : `Approved @ ${price(after['unitPrice'])}`;
    case 'RETURN':
      return `Returned to Sales: ${str(after['reason'])}`;
    case 'WITHDRAW':
      return 'Withdrawn from approval';
    case 'CONFIRM':
      return `Confirmed @ ${price(after['unitPrice'])}`;
    case 'UPDATE':
      return edits(entry);
    case 'CANCEL':
      return `Cancelled: ${str(after['cancelReason'])}`;
    case 'INVOICE':
      return `Invoice ${str(after['invoiceNo'])} dated ${date(after['invoiceDate'])}`;
    case 'DELIVER':
      return 'Delivered';
    case 'UNDO_DELIVERY':
      return `Delivery undone: ${str(after['reason'])}`;
    default:
      return entry.action;
  }
}
