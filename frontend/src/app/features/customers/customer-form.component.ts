import { Component, OnInit, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { startWith } from 'rxjs';
import {
  CustomerRequest,
  CustomerResponse,
  PAYMENT_TERMS,
  PaymentTerm,
} from './customers.api';

/** Whole days 1-365, required only while the terms are POSTPAID. */
function daysValidator(c: AbstractControl): ValidationErrors | null {
  if (c.parent?.get('defaultPaymentTerm')?.value !== 'POSTPAID') {
    return null;
  }
  const text = String(c.value ?? '').trim();
  if (text === '') {
    return { required: true };
  }
  return /^\d{1,3}$/.test(text) && Number(text) >= 1 && Number(text) <= 365 ? null : { days: true };
}

const orNull = (v: string): string | null => (v.trim() === '' ? null : v.trim());

/**
 * The customer fields, shared by the create/edit dialog and (Task 14) the order screen.
 * The owner reads `form` and `toRequest()`; this component only renders and validates.
 * On create it includes one first-address block; on edit (a `customer` given) it does not.
 */
@Component({
  selector: 'app-customer-form',
  imports: [
    ReactiveFormsModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './customer-form.component.html',
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    h3 {
      margin: 8px 0 4px;
      font: var(--mat-sys-title-small);
    }
  `,
})
export class CustomerFormComponent implements OnInit {
  /** Present when editing; absent when creating. */
  readonly customer = input<CustomerResponse | undefined>(undefined);

  protected readonly terms = PAYMENT_TERMS;
  readonly form = this.buildForm();
  protected readonly editing = computed(() => this.customer() !== undefined);
  private readonly term = toSignal(
    this.form.controls.defaultPaymentTerm.valueChanges.pipe(
      startWith(this.form.controls.defaultPaymentTerm.value),
    ),
    { requireSync: true },
  );
  protected readonly postpaid = computed(() => this.term() === 'POSTPAID');

  private buildForm() {
    const fb = inject(FormBuilder).nonNullable;
    const form = fb.group({
      name: ['', Validators.required],
      contactPerson: [''],
      phone: [''],
      email: ['', Validators.email],
      officeAddress: [''],
      taxId: [''],
      defaultPaymentTerm: ['COD' as PaymentTerm],
      defaultPostpaidDays: ['', daysValidator],
      active: [true],
      notes: [''],
      address: fb.group({
        label: ['', Validators.required],
        address: ['', Validators.required],
        contactPerson: [''],
        phone: [''],
      }),
    });
    form.controls.defaultPaymentTerm.valueChanges.subscribe(() =>
      form.controls.defaultPostpaidDays.updateValueAndValidity(),
    );
    return form;
  }

  ngOnInit(): void {
    const c = this.customer();
    if (c) {
      this.form.controls.address.disable();
      this.form.patchValue({
        name: c.name,
        contactPerson: c.contactPerson ?? '',
        phone: c.phone ?? '',
        email: c.email ?? '',
        officeAddress: c.officeAddress ?? '',
        taxId: c.taxId ?? '',
        defaultPaymentTerm: c.defaultPaymentTerm,
        defaultPostpaidDays: c.defaultPostpaidDays === null ? '' : String(c.defaultPostpaidDays),
        active: c.active,
        notes: c.notes ?? '',
      });
    }
  }

  /** The request for the current values; call only when `form` is valid. */
  toRequest(): CustomerRequest {
    const v = this.form.getRawValue();
    const c = this.customer();
    const postpaid = v.defaultPaymentTerm === 'POSTPAID';
    const request: CustomerRequest = {
      name: v.name.trim(),
      contactPerson: orNull(v.contactPerson),
      phone: orNull(v.phone),
      email: orNull(v.email),
      officeAddress: orNull(v.officeAddress),
      taxId: orNull(v.taxId),
      defaultPaymentTerm: v.defaultPaymentTerm,
      defaultPostpaidDays: postpaid ? Number(v.defaultPostpaidDays.trim()) : null,
      notes: orNull(v.notes),
    };
    if (c) {
      request.active = v.active;
      request.version = c.version;
    } else {
      request.addresses = [
        {
          label: v.address.label.trim(),
          address: v.address.address.trim(),
          contactPerson: orNull(v.address.contactPerson),
          phone: orNull(v.address.phone),
        },
      ];
    }
    return request;
  }
}
