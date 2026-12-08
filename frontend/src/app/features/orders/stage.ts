/** The enum names the API returns; `CONFIRMED` is in the backend enum but never returned as a stage. */
export type Stage =
  | 'NEW'
  | 'AWAITING_APPROVAL'
  | 'CONFIRMED'
  | 'FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

/** Business names from 01-workflow section 1. */
export const STAGE_LABELS: Record<Stage, string> = {
  NEW: 'New',
  AWAITING_APPROVAL: 'Awaiting approval',
  CONFIRMED: 'Confirmed',
  FOR_DELIVERY: 'For Delivery Schedule',
  DELIVERED: 'Customer Received',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

/** What the S7 stage filter offers (a confirmed order shows as For Delivery Schedule or later). */
export const STAGE_FILTER_OPTIONS: Stage[] = [
  'NEW',
  'AWAITING_APPROVAL',
  'FOR_DELIVERY',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];
