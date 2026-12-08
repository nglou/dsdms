import { HistoryEntry } from './orders.api';
import { describeEntry } from './timeline';

const entry = (
  action: string,
  after: Record<string, unknown> | null = null,
  before: Record<string, unknown> | null = null,
): HistoryEntry => ({ at: '2026-11-26T01:14:00Z', action, byName: 'A. Lim', before, after });

describe('timeline describe', () => {
  it('CREATE', () => {
    expect(describeEntry(entry('CREATE', { orderStatus: 'NEW' }))).toBe('Created (New)');
  });

  it('SUBMIT lists the reasons in words', () => {
    expect(describeEntry(entry('SUBMIT', { approvalReasons: ['OVERSELL'] }))).toBe(
      'Submitted for approval: beyond stock',
    );
    expect(describeEntry(entry('SUBMIT', { approvalReasons: ['PRICE_REVIEW'] }))).toBe(
      'Submitted for approval: new price not set',
    );
    expect(describeEntry(entry('SUBMIT', { approvalReasons: ['OVERSELL', 'PRICE_REVIEW'] }))).toBe(
      'Submitted for approval: beyond stock, new price not set',
    );
  });

  it('APPROVE at the quote or at the price Management set', () => {
    expect(describeEntry(entry('APPROVE', { unitPrice: 62, priceOverridden: false }))).toBe(
      'Approved @ 62.0000',
    );
    expect(
      describeEntry(
        entry('APPROVE', {
          unitPrice: 63.25,
          priceOverridden: true,
          priceOverrideReason: 'Loyal customer',
        }),
      ),
    ).toBe('Approved @ 63.2500 (price set by Management: Loyal customer)');
  });

  it('RETURN carries the reason', () => {
    expect(describeEntry(entry('RETURN', { reason: 'Quantity too high' }))).toBe(
      'Returned to Sales: Quantity too high',
    );
  });

  it('WITHDRAW', () => {
    expect(describeEntry(entry('WITHDRAW'))).toBe('Withdrawn from approval');
  });

  it('CONFIRM', () => {
    expect(describeEntry(entry('CONFIRM', { unitPrice: 62 }))).toBe('Confirmed @ 62.0000');
  });

  it('UPDATE lists the changed fields', () => {
    expect(
      describeEntry(
        entry('UPDATE', { quantityLitres: 6000, notes: 'x' }, { quantityLitres: 5000, notes: null }),
      ),
    ).toBe('Edited: quantity 5,000 → 6,000 L; notes');
    expect(
      describeEntry(
        entry(
          'UPDATE',
          { deliveryAddressId: 12, requestedDeliveryDate: '2026-11-28', paymentTerm: 'COD' },
          { deliveryAddressId: 11, requestedDeliveryDate: '2026-11-27', paymentTerm: 'PREPAID' },
        ),
      ),
    ).toBe('Edited: address; requested date 27 Nov 2026 → 28 Nov 2026; terms PREPAID → COD');
  });

  it('CANCEL carries the reason', () => {
    expect(describeEntry(entry('CANCEL', { cancelReason: 'Customer changed mind' }))).toBe(
      'Cancelled: Customer changed mind',
    );
  });

  it('INVOICE', () => {
    expect(
      describeEntry(entry('INVOICE', { invoiceNo: '004512', invoiceDate: '2026-11-27' })),
    ).toBe('Invoice 004512 dated 27 Nov 2026');
  });

  it('DELIVER', () => {
    expect(describeEntry(entry('DELIVER'))).toBe('Delivered');
  });

  it('UNDO_DELIVERY carries the reason', () => {
    expect(describeEntry(entry('UNDO_DELIVERY', { reason: 'Wrong order' }))).toBe(
      'Delivery undone: Wrong order',
    );
  });

  it('shows an unknown action as it is', () => {
    expect(describeEntry(entry('SOMETHING_NEW'))).toBe('SOMETHING_NEW');
  });
});
