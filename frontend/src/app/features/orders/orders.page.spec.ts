import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { OrdersPage } from './orders.page';
import { OrderSummary } from './orders.api';
import { provideIsoDates } from '../../shared/iso-date-adapter';

const summary = (over: Partial<OrderSummary> = {}): OrderSummary => ({
  id: 7,
  orderNo: 'SO-261126-0003',
  customerId: 1,
  customerName: 'Acme Construction',
  quantityLitres: 5000,
  requestedDeliveryDate: '2026-11-27',
  stage: 'FOR_DELIVERY',
  orderStatus: 'CONFIRMED',
  deliveryStatus: 'UNSCHEDULED',
  paymentStatus: 'UNPAID',
  totalAmount: 310000,
  balance: 310000,
  ...over,
});

describe('OrdersPage', () => {
  const navigate = vi.fn();
  let fixture: ComponentFixture<OrdersPage>;
  let ctrl: HttpTestingController;

  async function setup(roles: string[] = ['SALES'], query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      imports: [OrdersPage],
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
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OrdersPage);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const page = (content: OrderSummary[], totalElements = content.length) => ({
    content,
    totalElements,
    number: 0,
    size: 50,
  });
  const expectList = (url: string, body = page([summary()])) => {
    const req = ctrl.expectOne((r) => r.url === '/api/v1/orders');
    expect(req.request.urlWithParams).toBe(url);
    req.flush(body);
  };

  beforeEach(() => navigate.mockReset());
  afterEach(() => ctrl.verify());

  it('listsOrders', async () => {
    await setup();
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    const row = el().querySelector('tr.mat-mdc-row')!;
    expect(row.textContent).toContain('SO-261126-0003');
    expect(row.textContent).toContain('Acme Construction');
    expect(row.textContent).toContain('5,000');
    expect(row.textContent).toContain('For Delivery Schedule');
    expect(row.textContent).toContain('₱310,000.00');
  });

  it('filtersByStage', async () => {
    await setup();
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    fixture.componentInstance['stage'].setValue('FOR_DELIVERY');
    await fixture.whenStable();
    expectList('/api/v1/orders?stage=FOR_DELIVERY&page=0&size=50');
  });

  it('preselects the stage from the stage query param', async () => {
    await setup(['SALES'], { stage: 'AWAITING_APPROVAL' });
    expectList('/api/v1/orders?stage=AWAITING_APPROVAL&page=0&size=50');
    expect(fixture.componentInstance['stage'].value).toBe('AWAITING_APPROVAL');
  });

  it('ignores an unknown stage query param', async () => {
    await setup(['SALES'], { stage: 'BOGUS' });
    expectList('/api/v1/orders?page=0&size=50');
    expect(fixture.componentInstance['stage'].value).toBe('');
  });

  it('does not reload while a typed date cannot be read, and reloads once it can', async () => {
    await setup();
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '13/01/2026';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    ctrl.expectNone((r) => r.url === '/api/v1/orders');
    expect(el().querySelector('tr.mat-mdc-row')!.textContent).toContain('SO-261126-0003');
    from.value = '12/01/2026';
    from.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expectList('/api/v1/orders?from=2026-12-01&page=0&size=50');
  });

  it('shows the parse error on a mounted datepicker after blur', async () => {
    await setup();
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    const from = el().querySelector<HTMLInputElement>('input[name=from]')!;
    from.value = '13/01/2026';
    from.dispatchEvent(new Event('input'));
    from.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance['from'].hasError('matDatepickerParse')).toBe(true);
    expect(el().textContent).toContain('Enter the date as MM/DD/YYYY.');
    from.value = '';
    from.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance['from'].hasError('matDatepickerParse')).toBe(false);
    expect(el().textContent).not.toContain('Enter the date as MM/DD/YYYY.');
    // Clearing the field reloads without the date.
    const reloads = ctrl.match((r) => r.url === '/api/v1/orders');
    expect(reloads.length).toBeGreaterThan(0);
    for (const r of reloads) {
      expect(r.request.urlWithParams).toBe('/api/v1/orders?page=0&size=50');
      if (!r.cancelled) {
        r.flush(page([summary()]));
      }
    }
  });

  it('opens the order on row click', async () => {
    await setup();
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    el().querySelector<HTMLElement>('tr.mat-mdc-row')!.click();
    expect(navigate).toHaveBeenCalledWith(['/orders', 7]);
  });

  it('salesSeesNewButton', async () => {
    await setup(['SALES']);
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    expect(el().textContent).toContain('New order');
  });

  it('deliverySeesNoNewButton', async () => {
    await setup(['DELIVERY']);
    expectList('/api/v1/orders?page=0&size=50');
    await fixture.whenStable();
    expect(el().textContent).not.toContain('New order');
  });
});
