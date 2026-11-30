import { TestBed, ComponentFixture } from '@angular/core/testing';
import { CustomerFormComponent } from './customer-form.component';
import { CustomerResponse } from './customers.api';

const existing: CustomerResponse = {
  id: 7,
  code: 'C-00007',
  name: 'Acme',
  contactPerson: 'J. Reyes',
  phone: '0917',
  defaultPaymentTerm: 'POSTPAID',
  defaultPostpaidDays: 30,
  priceAdjustment: -0.5,
  active: true,
  email: null,
  officeAddress: null,
  taxId: null,
  notes: null,
  addresses: [],
  version: 4,
};

describe('CustomerFormComponent', () => {
  let fixture: ComponentFixture<CustomerFormComponent>;
  let cmp: CustomerFormComponent;

  async function setup(customer?: CustomerResponse) {
    TestBed.configureTestingModule({ imports: [CustomerFormComponent] });
    fixture = TestBed.createComponent(CustomerFormComponent);
    if (customer) {
      fixture.componentRef.setInput('customer', customer);
    }
    cmp = fixture.componentInstance;
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;

  it('formRequiresDaysForPostpaid', async () => {
    await setup();
    cmp.form.patchValue({ name: 'A', address: { label: 'Plant', address: 'X' } });
    cmp.form.controls.defaultPaymentTerm.setValue('COD');
    await fixture.whenStable();
    expect(cmp.form.valid).toBe(true);
    expect(el().querySelector('input[name=defaultPostpaidDays]')).toBeNull();

    cmp.form.controls.defaultPaymentTerm.setValue('POSTPAID');
    await fixture.whenStable();
    expect(el().querySelector('input[name=defaultPostpaidDays]')).not.toBeNull();
    expect(cmp.form.valid).toBe(false);

    cmp.form.controls.defaultPostpaidDays.setValue('0');
    expect(cmp.form.valid).toBe(false);
    cmp.form.controls.defaultPostpaidDays.setValue('366');
    expect(cmp.form.valid).toBe(false);
    cmp.form.controls.defaultPostpaidDays.setValue('30');
    expect(cmp.form.valid).toBe(true);
    expect(cmp.toRequest()).toMatchObject({ defaultPaymentTerm: 'POSTPAID', defaultPostpaidDays: 30 });
  });

  it('formRequiresOneAddressOnCreate', async () => {
    await setup();
    cmp.form.patchValue({ name: 'A', defaultPaymentTerm: 'COD' });
    await fixture.whenStable();
    expect(el().querySelector('input[name=addressLabel]')).not.toBeNull();
    expect(cmp.form.valid).toBe(false);
    cmp.form.controls.address.patchValue({ label: 'Plant', address: '1 Main St' });
    expect(cmp.form.valid).toBe(true);
    expect(cmp.toRequest().addresses).toEqual([
      { label: 'Plant', address: '1 Main St', contactPerson: null, phone: null },
    ]);
  });

  it('editing prefills, hides the address block and sends version and active', async () => {
    await setup(existing);
    expect(el().querySelector('input[name=addressLabel]')).toBeNull();
    expect(cmp.form.valid).toBe(true);
    const req = cmp.toRequest();
    expect(req).toMatchObject({
      name: 'Acme',
      defaultPaymentTerm: 'POSTPAID',
      defaultPostpaidDays: 30,
      active: true,
      version: 4,
    });
    expect(req.addresses).toBeUndefined();
  });

  it('drops the days when terms are not postpaid', async () => {
    await setup(existing);
    cmp.form.controls.defaultPaymentTerm.setValue('PREPAID');
    expect(cmp.toRequest().defaultPostpaidDays).toBeNull();
  });
});
