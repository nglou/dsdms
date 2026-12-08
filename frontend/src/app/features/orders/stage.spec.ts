import { STAGE_FILTER_OPTIONS, STAGE_LABELS } from './stage';

describe('stage labels', () => {
  it('uses the business names', () => {
    expect(STAGE_LABELS).toEqual({
      NEW: 'New',
      AWAITING_APPROVAL: 'Awaiting approval',
      CONFIRMED: 'Confirmed',
      FOR_DELIVERY: 'For Delivery Schedule',
      DELIVERED: 'Customer Received',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
    });
  });

  it('offers every stage but Confirmed as a filter', () => {
    expect(STAGE_FILTER_OPTIONS).toEqual([
      'NEW',
      'AWAITING_APPROVAL',
      'FOR_DELIVERY',
      'DELIVERED',
      'COMPLETED',
      'CANCELLED',
    ]);
  });
});
