import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { CustomerDialogComponent } from './customer-dialog.component';
import { CustomerFormComponent } from './customer-form.component';
import { CustomerResponse } from './customers.api';

describe('CustomerDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<CustomerDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup(data: { customer?: CustomerResponse } = {}) {
    TestBed.configureTestingModule({
      imports: [CustomerDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CustomerDialogComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const save = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;
  const form = () =>
    fixture.debugElement.query((d) => d.componentInstance instanceof CustomerFormComponent)
      .componentInstance as CustomerFormComponent;

  async function fill() {
    form().form.patchValue({
      name: 'Acme',
      defaultPaymentTerm: 'POSTPAID',
      defaultPostpaidDays: '30',
      address: { label: 'Plant 1', address: '12 Main St' },
    });
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('posts the customer with its first address and closes with the response', async () => {
    await setup();
    await fill();
    save().click();
    const req = ctrl.expectOne('/api/v1/customers');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.addresses).toEqual([
      { label: 'Plant 1', address: '12 Main St', contactPerson: null, phone: null },
    ]);
    const saved = { id: 9, code: 'C-00009' };
    req.flush(saved);
    expect(close).toHaveBeenCalledWith(saved);
  });

  it('does not post an invalid form', async () => {
    await setup();
    save().click();
    ctrl.expectNone('/api/v1/customers');
    expect(close).not.toHaveBeenCalled();
  });

  it('shows POSTPAID_DAYS_REQUIRED inline', async () => {
    await setup();
    await fill();
    save().click();
    ctrl
      .expectOne('/api/v1/customers')
      .flush({ code: 'POSTPAID_DAYS_REQUIRED', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('1 to 365');
    expect(close).not.toHaveBeenCalled();
  });

  it('shows a stale version inline on edit', async () => {
    await setup({
      customer: {
        id: 7,
        code: 'C-7',
        name: 'Acme',
        contactPerson: null,
        phone: null,
        defaultPaymentTerm: 'COD',
        defaultPostpaidDays: null,
        priceAdjustment: 0,
        active: true,
        email: null,
        officeAddress: null,
        taxId: null,
        notes: null,
        addresses: [],
        version: 2,
      },
    });
    save().click();
    const req = ctrl.expectOne('/api/v1/customers/7');
    expect(req.request.method).toBe('PUT');
    req.flush({ code: 'STALE_VERSION', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('Someone else changed');
  });
});
