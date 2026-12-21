import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { StockResponse } from '../inventory/stock.api';
import { CostPanelComponent } from './cost-panel.component';
import { PriceReviewResponse } from './prices.api';
import { review, stock as fixtureStock } from '../../../testing/fixtures';

const stock = (over: Partial<StockResponse> = {}): StockResponse =>
  fixtureStock({ onHand: 35500, committed: 0, avgCost: 58.0714, stockValue: 2061535, ...over });

const NO_CONTENT = { status: 204, statusText: 'No Content' };
const EMPTY_PAGE = { content: [], totalElements: 0, number: 0, size: 50 };

describe('CostPanelComponent', () => {
  let fixture: ComponentFixture<CostPanelComponent>;
  let ctrl: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const button = (t: string) =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(t));

  function create(manager: boolean) {
    TestBed.configureTestingModule({
      imports: [CostPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { me: signal(null), hasRole: (...r: string[]) => manager && r.includes('MANAGEMENT') },
        },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CostPanelComponent);
    fixture.componentRef.setInput('basePrice', 62.5);
  }

  async function load(opts: { review?: PriceReviewResponse | null; stock?: StockResponse } = {}) {
    create(true);
    await fixture.whenStable();
    const r = ctrl.expectOne('/api/v1/prices/review');
    if (opts.review) {
      r.flush(opts.review);
    } else {
      r.flush(null, NO_CONTENT);
    }
    ctrl.expectOne('/api/v1/stock').flush(opts.stock ?? stock());
    ctrl.expectOne((q) => q.url === '/api/v1/stock/movements').flush(EMPTY_PAGE);
    ctrl.expectOne('/api/v1/settings/oversell-tolerance').flush({ litres: 200, version: 3 });
    await fixture.whenStable();
  }

  /** The panel reloads review, stock and history after Keep (tolerance is not reloaded). */
  async function flushReloadAfterKeep(closed: boolean) {
    const r = ctrl.expectOne('/api/v1/prices/review');
    if (closed) {
      r.flush(null, NO_CONTENT);
    } else {
      r.flush(review());
    }
    ctrl.expectOne('/api/v1/stock').flush(stock());
    ctrl.expectOne((q) => q.url === '/api/v1/stock/movements').flush(EMPTY_PAGE);
    await fixture.whenStable();
  }

  afterEach(() => ctrl.verify());

  it('uncostedWarningShown', async () => {
    await load({ review: review({ uncostedLitres: 5000 }) });
    expect(text()).toContain(
      "5,000 L already in stock had no cost and were valued at this receipt's cost. Use Set average cost (Inventory screen) if that is wrong.",
    );
  });

  it('singleReceiptBanner', async () => {
    await load({ review: review() });
    expect(text().replace(/\s+/g, ' ')).toContain('Fuel received 11/29/2026 09:14 AM (DR-1001). Review the base price.');
  });

  it('banner counts every receipt and uncosted litres name the first one', async () => {
    await load({
      review: review({
        receiptCount: 3,
        latestReceiptAt: '2026-11-29T06:30:00Z',
        latestReceiptReference: 'DR-1003',
        uncostedLitres: 5000,
      }),
    });
    const t = text().replace(/\s+/g, ' ');
    expect(t).toContain(
      '3 fuel receipts since 11/29/2026 09:14 AM (DR-1001); latest 11/29/2026 02:30 PM (DR-1003). Review the base price.',
    );
    expect(t).toContain("were valued at the first receipt's cost.");
  });

  it('banner leaves out a missing reference', async () => {
    await load({ review: review({ receiptReference: null, latestReceiptReference: null }) });
    expect(text()).not.toContain('null');
    expect(text()).not.toContain('()');
  });

  it('showsCostAndMargin', async () => {
    await load();
    expect(text()).toContain('58.0714');
    expect(text()).toContain('62.5000');
    expect(text()).toContain('4.4286');
    expect(text()).not.toContain('Review the base price');
  });

  it('bannerAndKeepOnlyWithOpenReview', async () => {
    await load({ review: review(), stock: stock({ priceReviewOpen: true }) });
    expect(text()).toContain('Fuel received 11/29/2026 09:14 AM (DR-1001). Review the base price.');
    expect(text()).toContain(
      'Fuel received: review the price. Until you do, Sales can sell only the litres that were in stock before at the current price.',
    );
    expect(text()).toContain('12,000 L');
    expect(button('Keep current price')).toBeTruthy();
  });

  it('noBannerOrKeepWithoutReview', async () => {
    await load();
    expect(button('Keep current price')).toBeUndefined();
    expect(text()).not.toContain('Fuel received');
  });

  it('keepPostsAndHidesBanner', async () => {
    await load({ review: review(), stock: stock({ priceReviewOpen: true }) });
    button('Keep current price')!.click();
    const k = ctrl.expectOne('/api/v1/prices/review/keep');
    expect(k.request.method).toBe('POST');
    k.flush(review());
    await flushReloadAfterKeep(true);
    expect(text()).not.toContain('Review the base price');
    expect(button('Keep current price')).toBeUndefined();
  });

  it('keepShowsInlineWhenReviewAlreadyClosed', async () => {
    await load({ review: review(), stock: stock({ priceReviewOpen: true }) });
    button('Keep current price')!.click();
    ctrl
      .expectOne('/api/v1/prices/review/keep')
      .flush({ code: 'NO_PRICE_REVIEW', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await flushReloadAfterKeep(true);
    expect(text()).toContain('no longer open');
  });

  it('toleranceSaveSendsVersion', async () => {
    await load();
    const input = el().querySelector<HTMLInputElement>('input[name="tolerance"]')!;
    expect(input.value).toBe('200');
    input.value = '500';
    input.dispatchEvent(new Event('input'));
    button('Save')!.click();
    const r = ctrl.expectOne('/api/v1/settings/oversell-tolerance');
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ litres: 500, version: 3 });
    r.flush({ litres: 500, version: 4 });
    await fixture.whenStable();
    // A second save uses the new version.
    input.value = '600';
    input.dispatchEvent(new Event('input'));
    button('Save')!.click();
    expect(ctrl.expectOne('/api/v1/settings/oversell-tolerance').request.body).toEqual({
      litres: 600,
      version: 4,
    });
  });

  it('toleranceStaleVersionShownInline', async () => {
    await load();
    button('Save')!.click();
    ctrl
      .expectOne('/api/v1/settings/oversell-tolerance')
      .flush({ code: 'STALE_VERSION' }, { status: 409, statusText: 'Conflict' });
    ctrl.expectOne('/api/v1/settings/oversell-tolerance').flush({ litres: 700, version: 9 });
    await fixture.whenStable();
    expect(text()).toContain('Someone else changed this setting');
    expect(el().querySelector<HTMLInputElement>('input[name="tolerance"]')!.value).toBe('700');
  });

  it('hiddenForSales', async () => {
    create(false);
    await fixture.whenStable();
    ctrl.expectNone((q) => q.url.includes('/prices/review') || q.url.includes('/stock'));
    ctrl.expectNone('/api/v1/settings/oversell-tolerance');
    expect(el().querySelector('section')).toBeNull();
  });

  it('costHistoryRequestsReceiptsAndResets', async () => {
    create(true);
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/prices/review').flush(null, NO_CONTENT);
    ctrl.expectOne('/api/v1/stock').flush(stock());
    ctrl.expectOne('/api/v1/settings/oversell-tolerance').flush({ litres: 0, version: 0 });
    const m = ctrl.expectOne('/api/v1/stock/movements?type=RECEIPT&type=COST_RESET&page=0&size=50');
    m.flush({
      content: [
        {
          id: 9,
          createdAt: '2026-11-29T01:14:00Z',
          type: 'RECEIPT',
          onHandDelta: 5000,
          landedCost: 58.5,
          avgCostAfter: 58.0714,
          reference: 'DR-1001',
          reason: null,
          createdByName: 'Boss',
        },
      ],
      totalElements: 1,
      number: 0,
      size: 50,
    });
    await fixture.whenStable();
    expect(text()).toContain('DR-1001');
    expect(text()).toContain('5,000 L');
    expect(text()).toContain('58.5000');
    expect(text()).toContain('Boss');
  });
});
