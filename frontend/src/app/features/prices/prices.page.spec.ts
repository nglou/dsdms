import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { PricesPage } from './prices.page';
import { PriceResponse } from './prices.api';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const price = (over: Partial<PriceResponse>): PriceResponse => ({
  id: 1,
  effectiveFrom: '2026-11-01T00:00:00Z',
  basePrice: 60,
  notes: null,
  inForce: false,
  scheduled: false,
  createdAt: '2026-10-30T00:00:00Z',
  createdByName: 'Boss',
  version: 0,
  ...over,
});

describe('PricesPage', () => {
  const open = vi.fn();
  const snack = vi.fn();
  let fixture: ComponentFixture<PricesPage>;
  let ctrl: HttpTestingController;

  let panelPending = false;

  /** The cost panel's first load (Management only). */
  function flushPanel() {
    ctrl.expectOne('/api/v1/prices/review').flush(null, { status: 204, statusText: 'No Content' });
    ctrl.expectOne('/api/v1/stock').flush({ avgCost: 58.0714, priceReviewOpen: false });
    ctrl
      .expectOne((r) => r.url === '/api/v1/stock/movements')
      .flush({ content: [], totalElements: 0, number: 0, size: 50 });
    ctrl.expectOne('/api/v1/settings/oversell-tolerance').flush({ litres: 0, version: 0 });
    panelPending = false;
  }

  async function setup(manager: boolean) {
    panelPending = manager;
    TestBed.configureTestingModule({
      imports: [PricesPage],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: { me: signal(null), hasRole: (...r: string[]) => manager && r.includes('MANAGEMENT') },
        },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: snack } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PricesPage);
    await fixture.whenStable();
  }

  function flush(opts: { current: PriceResponse | null; scheduled?: PriceResponse[]; list?: PriceResponse[] }) {
    const cur = ctrl.expectOne('/api/v1/prices/current');
    if (opts.current) {
      cur.flush(opts.current);
    } else {
      cur.flush({ code: 'PRICE_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    }
    ctrl.expectOne('/api/v1/prices/scheduled').flush(opts.scheduled ?? []);
    const list = ctrl.expectOne((r) => r.url === '/api/v1/prices');
    expect(list.request.params.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(list.request.params.get('to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    list.flush(opts.list ?? []);
    if (panelPending) {
      flushPanel();
    }
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(text));

  beforeEach(() => {
    open.mockReset();
    snack.mockReset();
    open.mockReturnValue({ afterClosed: () => of(undefined) });
  });
  afterEach(() => ctrl.verify());

  it('showsCurrentAndList', async () => {
    await setup(false);
    const current = price({ id: 2, basePrice: 62.5, effectiveFrom: '2026-11-10T00:00:00Z', inForce: true });
    flush({ current, list: [price({}), current] });
    await fixture.whenStable();
    expect(el().querySelector('.current')!.textContent).toContain('62.5000');
    const rows = el().querySelectorAll('tr.mat-mdc-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('62.5000');
    expect(rows[1].textContent).toContain('60.0000');
  });

  it('scheduledRowHasEditForManager', async () => {
    await setup(true);
    const sched = price({ id: 3, basePrice: 64, effectiveFrom: '2026-12-05T00:00:00Z', scheduled: true });
    flush({ current: price({ inForce: true }), scheduled: [sched] });
    await fixture.whenStable();
    const next = el().querySelector('.scheduled')!;
    expect(next.textContent).toContain('Next');
    expect(next.textContent).toContain('64.0000');
    expect(next.textContent).toContain('Scheduled');
    expect(next.textContent).toContain('Edit');
    expect(next.textContent).toContain('Delete');
    expect(button('Change price')).toBeTruthy();
  });

  it('salesSeesNoChangeButton', async () => {
    await setup(false);
    const sched = price({ id: 3, basePrice: 64, effectiveFrom: '2026-12-05T00:00:00Z', scheduled: true });
    flush({ current: price({ inForce: true }), scheduled: [sched] });
    await fixture.whenStable();
    expect(button('Change price')).toBeUndefined();
    expect(el().textContent).not.toContain('Edit');
    expect(el().textContent).not.toContain('Delete');
    expect(el().querySelector('.scheduled')!.textContent).toContain('64.0000');
  });

  it('noPriceShowsEmptyState', async () => {
    await setup(true);
    flush({ current: null });
    await fixture.whenStable();
    expect(el().textContent).toContain('No base price has been set yet.');
  });

  it('showsCarryOverHint', async () => {
    await setup(false);
    flush({ current: null });
    await fixture.whenStable();
    expect(el().textContent).toContain(
      'A price stays in force until you change it. Change it after fuel arrives, or schedule a change ahead.',
    );
  });

  it('refuses a range over 92 days', async () => {
    await setup(false);
    flush({ current: null });
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '01/01/2026';
    from.dispatchEvent(new Event('input'));
    const to = el().querySelector<HTMLInputElement>('input[name=to]')!;
    to.value = '06/01/2026';
    to.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(button('Apply')!.disabled).toBe(true);
    expect(el().textContent).toContain('at most 92 days');
  });

  const sched = () =>
    price({ id: 3, basePrice: 64, effectiveFrom: '2026-12-05T00:00:00Z', scheduled: true, version: 4 });

  async function setupWithScheduled() {
    await setup(true);
    flush({ current: price({ inForce: true }), scheduled: [sched()] });
    await fixture.whenStable();
  }

  it('shows only the field error while a typed date cannot be read', async () => {
    await setup(false);
    flush({ current: null });
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '13/01/2026';
    from.dispatchEvent(new Event('input'));
    from.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(el().textContent).toContain('Enter the date as MM/DD/YYYY.');
    expect(el().textContent).not.toContain('Choose both dates.');
    expect(button('Apply')!.disabled).toBe(true);
    button('Apply')!.click();
    ctrl.expectNone((r) => r.url === '/api/v1/prices');
  });

  it('deletes after confirming and reloads', async () => {
    await setupWithScheduled();
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Delete')!.click();
    const del = ctrl.expectOne((r) => r.method === 'DELETE' && r.url === '/api/v1/prices/3');
    expect(del.request.params.get('version')).toBe('4');
    del.flush(null, { status: 204, statusText: 'No Content' });
    expect(snack).toHaveBeenCalledWith('Scheduled change deleted.', 'Dismiss', expect.anything());
    flush({ current: price({ inForce: true }) });
  });

  it('does nothing when the delete is not confirmed', async () => {
    await setupWithScheduled();
    open.mockReturnValue({ afterClosed: () => of(undefined) });
    button('Delete')!.click();
    ctrl.expectNone((r) => r.method === 'DELETE');
  });

  it('tells the user and reloads when delete is refused', async () => {
    await setupWithScheduled();
    open.mockReturnValue({ afterClosed: () => of(true) });
    button('Delete')!.click();
    ctrl
      .expectOne((r) => r.method === 'DELETE')
      .flush(
        { code: 'PRICE_ALREADY_EFFECTIVE', detail: 'That change is already in force.' },
        { status: 409, statusText: 'Conflict' },
      );
    expect(snack).toHaveBeenCalledWith('That change is already in force.', 'Dismiss', expect.anything());
    flush({ current: price({ inForce: true }) });
  });

  it('managerSeesCostPanelAndSalesDoesNot', async () => {
    await setup(true);
    flush({ current: price({ basePrice: 62.5, inForce: true }) });
    await fixture.whenStable();
    expect(el().querySelector('app-cost-panel section')).toBeTruthy();
    expect(el().textContent).toContain('4.4286');
    TestBed.resetTestingModule();

    await setup(false);
    flush({ current: price({ inForce: true }) });
    await fixture.whenStable();
    expect(el().querySelector('app-cost-panel')).toBeNull();
    expect(el().querySelector('h1')!.textContent).toBe('Base price');
  });

  it('reloadsCostPanelAfterPriceChange', async () => {
    await setup(true);
    flush({ current: price({ inForce: true }) });
    await fixture.whenStable();
    open.mockReturnValue({ afterClosed: () => of('Price changed.') });
    button('Change price')!.click();
    ctrl.expectOne('/api/v1/prices/review').flush(null, { status: 204, statusText: 'No Content' });
    ctrl.expectOne('/api/v1/stock').flush({ avgCost: 58.0714, priceReviewOpen: false });
    ctrl
      .expectOne((r) => r.url === '/api/v1/stock/movements')
      .flush({ content: [], totalElements: 0, number: 0, size: 50 });
    flush({ current: price({ inForce: true }) });
  });

  it('opens the dialog with the scheduled price on Edit', async () => {
    await setupWithScheduled();
    button('Edit')!.click();
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: { price: sched() } }),
    );
  });
});
