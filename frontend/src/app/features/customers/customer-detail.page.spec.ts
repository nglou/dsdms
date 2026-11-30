import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../core/auth.service';
import { CustomerDetailPage } from './customer-detail.page';
import { AdjustmentDialogComponent } from './adjustment-dialog.component';
import { AddressDialogComponent } from './address-dialog.component';
import { CustomerResponse } from './customers.api';

const customer: CustomerResponse = {
  id: 7,
  code: 'C-00007',
  name: 'Acme Construction',
  contactPerson: 'J. Reyes',
  phone: '0917',
  defaultPaymentTerm: 'POSTPAID',
  defaultPostpaidDays: 30,
  priceAdjustment: -0.5,
  active: true,
  email: 'j@acme.ph',
  officeAddress: '12 Main St',
  taxId: '123-456',
  notes: null,
  addresses: [
    {
      id: 1,
      label: 'Plant 1',
      address: '1 Quarry Rd',
      contactPerson: 'Ben',
      phone: '0918',
      active: true,
      version: 0,
    },
    {
      id: 2,
      label: 'Old yard',
      address: '9 Old Rd',
      contactPerson: null,
      phone: null,
      active: false,
      version: 1,
    },
  ],
  version: 3,
};

describe('CustomerDetailPage', () => {
  const open = vi.fn();
  const snack = vi.fn();
  let fixture: ComponentFixture<CustomerDetailPage>;
  let ctrl: HttpTestingController;

  function configure(roles: string[], id: string) {
    TestBed.configureTestingModule({
      imports: [CustomerDetailPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id })) } },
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
    fixture = TestBed.createComponent(CustomerDetailPage);
  }

  async function setup(roles: string[]) {
    configure(roles, '7');
    await fixture.whenStable();
    ctrl.expectOne('/api/v1/customers/7').flush(customer);
    await fixture.whenStable();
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

  it('shows the customer, addresses and orders placeholder', async () => {
    await setup(['SALES']);
    const text = el().textContent!;
    expect(text).toContain('C-00007');
    expect(text).toContain('Acme Construction');
    expect(text).toContain('POSTPAID 30');
    expect(text).toContain('-0.5000');
    expect(text).toContain('Plant 1');
    expect(text).toContain('Old yard');
    expect(text).toContain('Orders for this customer appear here.');
  });

  it('adjustmentButtonOnlyForManagement', async () => {
    await setup(['SALES']);
    expect(button('Change adjustment')).toBeUndefined();
    expect(button('Edit')).toBeDefined();
  });

  it('shows the adjustment button to MANAGEMENT', async () => {
    await setup(['MANAGEMENT']);
    expect(button('Change adjustment')).toBeDefined();
  });

  it('delivery has no edit buttons', async () => {
    await setup(['DELIVERY']);
    expect(button('Edit')).toBeUndefined();
    expect(button('Add address')).toBeUndefined();
    expect(button('Change adjustment')).toBeUndefined();
  });

  it('opens the adjustment dialog and reloads after it saves', async () => {
    await setup(['MANAGEMENT']);
    open.mockReturnValue({ afterClosed: () => of({ ...customer, version: 4 }) });
    button('Change adjustment')!.click();
    expect(open).toHaveBeenCalledWith(
      AdjustmentDialogComponent,
      expect.objectContaining({ data: { customer } }),
    );
    await fixture.whenStable();
    expect(snack).toHaveBeenCalled();
    ctrl.expectOne('/api/v1/customers/7').flush(customer);
  });

  it('opens the address dialog to add', async () => {
    await setup(['SALES']);
    button('Add address')!.click();
    expect(open).toHaveBeenCalledWith(
      AddressDialogComponent,
      expect.objectContaining({ data: { customerId: 7 } }),
    );
  });

  it('shows not found when the customer is missing', async () => {
    configure(['SALES'], '99');
    await fixture.whenStable();
    ctrl
      .expectOne('/api/v1/customers/99')
      .flush({ code: 'CUSTOMER_NOT_FOUND' }, { status: 404, statusText: 'x' });
    await fixture.whenStable();
    expect(el().textContent).toContain('Customer not found');
  });
});
