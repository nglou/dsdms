import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { InventoryPage } from './inventory.page';
import { MovementResponse, StockResponse } from './stock.api';
import { ReceiveDialogComponent } from './receive-dialog.component';
import { CostResetDialogComponent } from './cost-reset-dialog.component';
import { stock } from '../../../testing/fixtures';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const movement = (over: Partial<MovementResponse> = {}): MovementResponse => ({
  id: 1,
  createdAt: '2026-11-26T07:30:00Z',
  type: 'RECEIPT',
  onHandDelta: 20000,
  committedDelta: 0,
  onHandAfter: 50000,
  committedAfter: 0,
  orderId: null,
  orderNo: null,
  reference: 'DN 55120',
  reason: null,
  notes: null,
  receiptMode: 'DELIVERED',
  purchasePrice: null,
  pickupCost: null,
  landedCost: null,
  avgCostAfter: null,
  createdByName: 'K.Go',
  ...over,
});

describe('InventoryPage', () => {
  const open = vi.fn();
  const snack = vi.fn();
  let fixture: ComponentFixture<InventoryPage>;
  let ctrl: HttpTestingController;

  async function setup(roles: string[]) {
    TestBed.configureTestingModule({
      imports: [InventoryPage],
      providers: [
        provideIsoDates(),
        provideHttpClient(),
        provideHttpClientTesting(),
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
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: snack } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InventoryPage);
    await fixture.whenStable();
  }

  function flush(s: StockResponse, rows: MovementResponse[] = []) {
    ctrl.expectOne('/api/v1/stock').flush(s);
    ctrl
      .expectOne((r) => r.url === '/api/v1/stock/movements')
      .flush({ content: rows, totalElements: rows.length, number: 0, size: 50 });
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';
  const button = (t: string) =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(t));

  beforeEach(() => {
    open.mockReset();
    snack.mockReset();
    open.mockReturnValue({ afterClosed: () => of(undefined) });
  });
  afterEach(() => ctrl.verify());

  it('showsTotalsAndLog', async () => {
    await setup(['INVENTORY']);
    flush(stock(), [movement({ purchasePrice: 58, pickupCost: 0, landedCost: 58 })]);
    await fixture.whenStable();
    expect(text()).toContain('48,000 L');
    expect(text()).toContain('12,500 L');
    expect(text()).toContain('35,500 L');
    expect(text()).toContain('DN 55120');
    expect(text()).toContain('K.Go');
    expect(text()).toContain('11/26/2026 03:30 PM');
    expect(text()).toContain('Landed');
    expect(text()).toContain('58.0000');
    expect(text()).not.toContain('Average cost after');
    expect(text()).not.toContain('Oversold');
  });

  it('showsManagementFigures', async () => {
    await setup(['MANAGEMENT']);
    flush(stock({ avgCost: 58.0714, stockValue: 2787427.2 }), [
      movement({ purchasePrice: 58, landedCost: 58, avgCostAfter: 58.0714 }),
    ]);
    await fixture.whenStable();
    expect(text()).toContain('58.0714');
    expect(text()).toContain('₱2,787,427.20');
    expect(text()).toContain('Average cost after');
    expect(button('Check against log')).toBeTruthy();
  });

  it('oversoldChipWhenOversold', async () => {
    await setup(['INVENTORY']);
    flush(stock({ oversold: 4000, available: 0 }));
    await fixture.whenStable();
    expect(text()).toContain('Oversold 4,000 L');
  });

  it('recountChipOnlyWhenNegative', async () => {
    await setup(['INVENTORY']);
    flush(stock({ recountNeeded: true }));
    await fixture.whenStable();
    expect(text()).toContain('Recount needed');
  });

  it('noRecountChipNormally', async () => {
    await setup(['INVENTORY']);
    flush(stock());
    await fixture.whenStable();
    expect(text()).not.toContain('Recount needed');
  });

  it('salesSeesNoButtonsAndNoCost', async () => {
    await setup(['SALES']);
    flush(stock(), [movement()]);
    await fixture.whenStable();
    expect(button('Receive')).toBeUndefined();
    expect(button('Adjust')).toBeUndefined();
    expect(button('Set average cost')).toBeUndefined();
    expect(button('Check against log')).toBeUndefined();
    expect(text()).not.toContain('Landed');
    expect(text()).not.toContain('Average cost');
  });

  it('inventoryHasReceiveAdjustButNotCostReset', async () => {
    await setup(['INVENTORY']);
    flush(stock());
    await fixture.whenStable();
    expect(button('Receive')).toBeTruthy();
    expect(button('Adjust')).toBeTruthy();
    expect(button('Set average cost')).toBeUndefined();
  });

  it('costResetOnlyForManagement', async () => {
    await setup(['MANAGEMENT']);
    flush(stock({ avgCost: 58, stockValue: 1 }));
    await fixture.whenStable();
    button('Set average cost')!.click();
    expect(open.mock.calls[0][0]).toBe(CostResetDialogComponent);
  });

  it('receiveOpensDialogAndReloadsWithMessage', async () => {
    await setup(['INVENTORY']);
    flush(stock());
    await fixture.whenStable();
    open.mockReturnValue({ afterClosed: () => of('Fuel received.') });
    button('Receive')!.click();
    expect(open.mock.calls[0][0]).toBe(ReceiveDialogComponent);
    expect(snack).toHaveBeenCalledWith('Fuel received.', 'Dismiss', { duration: 4000 });
    flush(stock({ onHand: 68000 }));
  });

  it('typeFilterReloadsLog', async () => {
    await setup(['INVENTORY']);
    flush(stock());
    await fixture.whenStable();
    (
      fixture.componentInstance as unknown as { typeFilter: { setValue(v: string): void } }
    ).typeFilter.setValue('RECEIPT');
    const r = ctrl.expectOne((q) => q.url === '/api/v1/stock/movements');
    expect(r.request.params.getAll('type')).toEqual(['RECEIPT']);
    r.flush({ content: [], totalElements: 0, number: 0, size: 50 });
  });

  it('checkAgainstLogReportsResult', async () => {
    await setup(['MANAGEMENT']);
    flush(stock({ avgCost: 58, stockValue: 1 }));
    await fixture.whenStable();
    button('Check against log')!.click();
    ctrl
      .expectOne('/api/v1/stock/verify')
      .flush({ onHand: 1, committed: 0, logOnHand: 1, logCommitted: 0, matches: true });
    await fixture.whenStable();
    expect(text()).toContain('matches the movement log');
  });

  it('nextPageRequestsPageOne', async () => {
    await setup(['INVENTORY']);
    ctrl.expectOne('/api/v1/stock').flush(stock());
    ctrl
      .expectOne((r) => r.url === '/api/v1/stock/movements')
      .flush({ content: [movement()], totalElements: 120, number: 0, size: 50 });
    await fixture.whenStable();
    expect(text()).toContain('Page 1 of 3');
    button('Next')!.click();
    const r = ctrl.expectOne((q) => q.url === '/api/v1/stock/movements');
    expect(r.request.params.get('page')).toBe('1');
    r.flush({ content: [], totalElements: 120, number: 1, size: 50 });
  });

  it('inventoryKeepsCostColumnsOnPageWithoutReceipts', async () => {
    await setup(['INVENTORY']);
    flush(stock(), [
      movement({ id: 2, type: 'COMMIT', reference: null, orderNo: 'SO-1' }),
      movement({ id: 3, type: 'DELIVERY', reference: null, orderNo: 'SO-1' }),
    ]);
    await fixture.whenStable();
    const headers = Array.from(el().querySelectorAll('th')).map((h) => h.textContent?.trim());
    expect(headers).toEqual(expect.arrayContaining(['Purchase', 'Pickup', 'Landed']));
    expect(headers).not.toContain('Average cost after');
  });

  it('salesNeverSeesCostColumnHeaders', async () => {
    await setup(['SALES']);
    flush(stock(), [movement({ purchasePrice: 58, pickupCost: 0, landedCost: 58 })]);
    await fixture.whenStable();
    const headers = Array.from(el().querySelectorAll('th')).map((h) => h.textContent?.trim());
    expect(headers).not.toContain('Purchase');
    expect(headers).not.toContain('Pickup');
    expect(headers).not.toContain('Landed');
  });

  it('does not reload the log while a typed date cannot be read', async () => {
    await setup(['INVENTORY']);
    flush(stock(), [movement({ reference: 'DN 55120' })]);
    await fixture.whenStable();
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '13/01/2026';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    ctrl.expectNone((r) => r.url === '/api/v1/stock/movements');
    expect(text()).toContain('DN 55120');
  });
});
