import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { DashboardResponse } from './dashboard.api';
import { DashboardPage } from './dashboard.page';
import { review } from '../../../testing/fixtures';

const stock = {
  onHand: 10000,
  committed: 2500,
  available: 7500,
  oversold: 0,
  recountNeeded: false,
  avgCost: null,
  stockValue: null,
  confirmableLitres: 7500,
  priceReviewOpen: false,
};

const dashboard = (over: Partial<DashboardResponse> = {}): DashboardResponse => ({
  today: '2026-11-29',
  price: {
    current: 62.5,
    since: '2026-11-28T00:00:00Z',
    nextPrice: null,
    nextFrom: null,
    avgCost: null,
    margin: null,
  },
  stock,
  priceReview: null,
  awaitingApproval: null,
  ordersToday: null,
  myOpenNewOrders: null,
  alerts: null,
  ...over,
});

describe('DashboardPage', () => {
  let fixture: ComponentFixture<DashboardPage>;
  let ctrl: HttpTestingController;

  async function setup(body: DashboardResponse, roles: string[] = ['SALES']) {
    TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            me: signal(null),
            hasRole: (...r: string[]) =>
              roles.includes('MANAGEMENT') || r.some((x) => roles.includes(x)),
          },
        },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardPage);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/dashboard').flush(body);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const link = (label: string) =>
    Array.from(el().querySelectorAll('a')).find((a) => a.textContent?.includes(label));

  afterEach(() => ctrl.verify());

  it('bannerWhenNoPrice', async () => {
    await setup(
      dashboard({ price: { current: null, since: null, nextPrice: null, nextFrom: null, avgCost: null, margin: null } }),
      ['MANAGEMENT'],
    );
    expect(text()).toContain('No base price has been set yet.');
    expect(link('Set the price')?.getAttribute('href')).toBe('/prices');
  });

  it('reviewBannerForManagement', async () => {
    await setup(
      dashboard({
        priceReview: {
          id: 1,
          openedAt: '2026-11-29T01:00:00Z',
          receiptReference: 'DN 4471',
          avgCostBefore: 58.0714,
          avgCostNow: 59.25,
          basePriceAtOpen: 62.5,
          basePriceNow: 62.5,
          marginNow: 3.25,
          oldPriceLitresStart: 5000,
          oldPriceLitresRemaining: 5000,
          uncostedLitres: 0,
          receiptCount: 1,
          latestReceiptAt: '2026-11-29T01:00:00Z',
          latestReceiptReference: 'DN 4471',
        },
        price: {
          current: 62.5,
          since: '2026-11-28T00:00:00Z',
          nextPrice: null,
          nextFrom: null,
          avgCost: 59.25,
          margin: 3.25,
        },
      }),
      ['MANAGEMENT'],
    );
    const t = text().replace(/\s+/g, ' ');
    expect(t).toContain('Fuel received (DN 4471). Average cost now ₱59.2500/L (was ₱58.0714/L). Review the base price.');
    expect(link('Review price')?.getAttribute('href')).toBe('/prices');
    expect(t).toContain("Prices don't change by themselves: review after each delivery.");
    expect(t).toContain('Average cost ₱59.2500/L');
    expect(t).toContain('Margin ₱3.2500/L');
  });

  it('reviewBannerCountsEveryReceipt', async () => {
    await setup(
      dashboard({
        priceReview: {
          id: 1,
          openedAt: '2026-11-29T01:00:00Z',
          receiptReference: 'DN 1',
          avgCostBefore: 58.0714,
          avgCostNow: 59.25,
          basePriceAtOpen: 62.5,
          basePriceNow: 62.5,
          marginNow: 3.25,
          oldPriceLitresStart: 5000,
          oldPriceLitresRemaining: 5000,
          uncostedLitres: 0,
          receiptCount: 3,
          latestReceiptAt: '2026-11-29T06:30:00Z',
          latestReceiptReference: 'DN 3',
        },
      }),
      ['MANAGEMENT'],
    );
    const t = text().replace(/\s+/g, ' ');
    expect(t).toContain(
      '3 fuel receipts since 11/29/2026 09:00 AM (DN 1); latest 11/29/2026 02:30 PM (DN 3). Average cost now ₱59.2500/L (was ₱58.0714/L). Review the base price.',
    );
  });

  it('reviewBannerWithoutReference', async () => {
    await setup(
      dashboard({ priceReview: review({ receiptReference: null, latestReceiptReference: null }) }),
      ['MANAGEMENT'],
    );
    expect(text()).not.toContain('null');
    expect(text()).not.toContain('()');
  });

  it('setPriceButtonOnlyForManagement', async () => {
    await setup(
      dashboard({ price: { current: null, since: null, nextPrice: null, nextFrom: null, avgCost: null, margin: null } }),
      ['SALES'],
    );
    expect(text()).toContain('No base price has been set yet.');
    expect(link('Set the price')).toBeUndefined();
  });

  it('oversoldShown', async () => {
    await setup(dashboard({ stock: { ...stock, oversold: 1500, recountNeeded: true } }));
    expect(text()).toContain('Oversold — 1,500 L to procure');
    expect(text()).toContain('Recount needed');
  });

  it('hidesNullTiles', async () => {
    await setup(dashboard(), ['DELIVERY']);
    expect(text()).toContain('Base price');
    expect(text()).toContain('Stock');
    expect(text()).not.toContain('awaiting approval');
    expect(text()).not.toContain('Orders today');
    expect(text()).not.toContain('Alerts');
    expect(text()).not.toContain('Fuel received');
    expect(text()).not.toContain('open order');
    expect(text()).not.toContain('Average cost');
  });

  it('linksOrderRowsToTheStageFilter', async () => {
    await setup(
      dashboard({
        awaitingApproval: 3,
        ordersToday: { newCount: 1, awaitingApproval: 2, confirmed: 4, delivered: 5, cancelled: 6 },
        alerts: { stockAdjustmentsToday: 1, recountNeeded: false, oversold: 0 },
      }),
      ['MANAGEMENT'],
    );
    expect(link('3 orders awaiting approval')?.getAttribute('href')).toBe('/orders?stage=AWAITING_APPROVAL');
    expect(link('Confirmed 4')?.getAttribute('href')).toBe('/orders?stage=FOR_DELIVERY');
    expect(link('Delivered 5')?.getAttribute('href')).toBe('/orders?stage=DELIVERED');
    expect(text()).toContain('1 stock adjustment today');
  });
});
