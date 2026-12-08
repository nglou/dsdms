import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { CustomersPage } from './customers.page';
import { CustomerDialogComponent } from './customer-dialog.component';
import { CustomerSummary } from './customers.api';

const customer = (over: Partial<CustomerSummary>): CustomerSummary => ({
  id: 1,
  code: 'C-00042',
  name: 'Acme Construction',
  contactPerson: null,
  phone: null,
  defaultPaymentTerm: 'POSTPAID',
  defaultPostpaidDays: 30,
  priceAdjustment: -0.5,
  active: true,
  ...over,
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('CustomersPage', () => {
  const open = vi.fn();
  const snack = vi.fn();
  const navigate = vi.fn();
  let fixture: ComponentFixture<CustomersPage>;
  let ctrl: HttpTestingController;

  async function setup(canEdit: boolean) {
    TestBed.configureTestingModule({
      imports: [CustomersPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            me: signal(null),
            hasRole: (...r: string[]) =>
              canEdit && r.some((x) => x === 'SALES' || x === 'MANAGEMENT'),
          },
        },
        { provide: Router, useValue: { navigate } },
      ],
    });
    TestBed.overrideProvider(MatDialog, { useValue: { open } });
    TestBed.overrideProvider(MatSnackBar, { useValue: { open: snack } });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CustomersPage);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const page = (content: CustomerSummary[], totalElements = content.length) => ({
    content,
    totalElements,
    number: 0,
    size: 50,
  });
  const initial = (body = page([customer({})])) => {
    const req = ctrl.expectOne((r) => r.url === '/api/v1/customers');
    expect(req.request.urlWithParams).toBe('/api/v1/customers?active=true');
    req.flush(body);
  };

  beforeEach(() => {
    open.mockReset();
    snack.mockReset();
    navigate.mockReset();
    open.mockReturnValue({ afterClosed: () => of(undefined) });
  });
  afterEach(() => ctrl.verify());

  it('listsAndSearches', async () => {
    await setup(true);
    initial(
      page([
        customer({}),
        customer({
          id: 2,
          code: 'C-00051',
          name: 'Bayview',
          defaultPaymentTerm: 'COD',
          defaultPostpaidDays: null,
          priceAdjustment: 0,
        }),
      ]),
    );
    await fixture.whenStable();
    const rows = el().querySelectorAll('tr.mat-mdc-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('C-00042');
    expect(rows[0].textContent).toContain('POSTPAID 30');
    expect(rows[0].textContent).toContain('-0.5000');
    expect(rows[1].textContent).toContain('COD');
    expect(rows[1].textContent).toContain('+0.0000');

    const input = el().querySelector<HTMLInputElement>('input[name=search]')!;
    input.value = 'acme';
    input.dispatchEvent(new Event('input'));
    await sleep(400);
    const req = ctrl.expectOne((r) => r.url === '/api/v1/customers');
    expect(req.request.urlWithParams).toBe('/api/v1/customers?q=acme&active=true');
    req.flush(page([customer({})]));
  });

  it('says when only the first rows are shown', async () => {
    await setup(true);
    initial(page([customer({})], 120));
    await fixture.whenStable();
    expect(el().textContent).toContain('Showing first 1 of 120 — refine the search.');
  });

  it('deliverySeesNoNewButton', async () => {
    await setup(false);
    initial();
    await fixture.whenStable();
    expect(el().textContent).not.toContain('New customer');
  });

  it('opens the detail on row click', async () => {
    await setup(true);
    initial();
    await fixture.whenStable();
    el().querySelector<HTMLElement>('tr.mat-mdc-row')!.click();
    expect(navigate).toHaveBeenCalledWith(['/customers', 1]);
  });

  it('createPostsAndNavigatesToDetail', async () => {
    await setup(true);
    initial();
    open.mockReturnValue({ afterClosed: () => of({ id: 9, code: 'C-00009' }) });
    await fixture.whenStable();
    Array.from(el().querySelectorAll('button'))
      .find((b) => b.textContent?.includes('New customer'))!
      .click();
    expect(open).toHaveBeenCalledWith(CustomerDialogComponent, expect.objectContaining({ data: {} }));
    expect(navigate).toHaveBeenCalledWith(['/customers', 9]);
  });
});
