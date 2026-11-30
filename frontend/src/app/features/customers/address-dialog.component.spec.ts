import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';
import { AddressDialogComponent } from './address-dialog.component';
import { AddressResponse } from './customers.api';

const yard: AddressResponse = {
  id: 3,
  label: 'Yard',
  address: 'A',
  contactPerson: null,
  phone: null,
  active: true,
  version: 2,
};

describe('AddressDialogComponent', () => {
  const close = vi.fn();
  let fixture: ComponentFixture<AddressDialogComponent>;
  let ctrl: HttpTestingController;

  async function setup(data: { customerId: number; address?: AddressResponse }) {
    TestBed.configureTestingModule({
      imports: [AddressDialogComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    });
    ctrl = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AddressDialogComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const save = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;
  async function type(name: string, value: string) {
    const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  beforeEach(() => close.mockReset());
  afterEach(() => ctrl.verify());

  it('adds an address', async () => {
    await setup({ customerId: 7 });
    await type('label', 'Plant 2');
    await type('address', '2 Quarry Rd');
    save().click();
    const req = ctrl.expectOne('/api/v1/customers/7/addresses');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      label: 'Plant 2',
      address: '2 Quarry Rd',
      contactPerson: null,
      phone: null,
    });
    req.flush({ id: 5 });
    expect(close).toHaveBeenCalledWith({ id: 5 });
  });

  it('edits an address with version and active', async () => {
    await setup({ customerId: 7, address: yard });
    el().querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await fixture.whenStable();
    save().click();
    const req = ctrl.expectOne('/api/v1/customers/7/addresses/3');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toMatchObject({ label: 'Yard', active: false, version: 2 });
    req.flush({ id: 3 });
  });

  it('does not send without label and address', async () => {
    await setup({ customerId: 7 });
    save().click();
    ctrl.expectNone('/api/v1/customers/7/addresses');
  });

  it('shows a stale version inline', async () => {
    await setup({ customerId: 7, address: yard });
    save().click();
    ctrl
      .expectOne('/api/v1/customers/7/addresses/3')
      .flush({ code: 'STALE_VERSION', detail: 'x' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el().querySelector('[role=alert]')?.textContent).toContain('Someone else changed');
  });
});
