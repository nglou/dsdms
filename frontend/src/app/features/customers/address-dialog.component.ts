import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Problem } from '../../core/models';
import { AddressResponse, CustomersApi } from './customers.api';

export interface AddressDialogData {
  customerId: number;
  /** Present when editing; absent when adding. */
  address?: AddressResponse;
}

const orNull = (v: string): string | null => (v.trim() === '' ? null : v.trim());

/** Closes with the saved `AddressResponse`. */
@Component({
  selector: 'app-address-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './address-dialog.component.html',
  styles: `
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 8px;
    }
    .error {
      margin: 8px 0 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class AddressDialogComponent {
  private readonly api = inject(CustomersApi);
  private readonly ref = inject<MatDialogRef<AddressDialogComponent, AddressResponse>>(MatDialogRef);
  private readonly data = inject<AddressDialogData>(MAT_DIALOG_DATA);

  protected readonly editing = this.data.address !== undefined;
  protected readonly form = this.buildForm();
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private buildForm() {
    const fb = inject(FormBuilder).nonNullable;
    const a = this.data.address;
    return fb.group({
      label: [a?.label ?? '', Validators.required],
      address: [a?.address ?? '', Validators.required],
      contactPerson: [a?.contactPerson ?? ''],
      phone: [a?.phone ?? ''],
      active: [a?.active ?? true],
    });
  }

  protected submit(): void {
    if (this.busy()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const base = {
      label: v.label.trim(),
      address: v.address.trim(),
      contactPerson: orNull(v.contactPerson),
      phone: orNull(v.phone),
    };
    this.formError.set(null);
    this.busy.set(true);
    const existing = this.data.address;
    const request = existing
      ? this.api.updateAddress(this.data.customerId, existing.id, {
          ...base,
          active: v.active,
          version: existing.version,
        })
      : this.api.addAddress(this.data.customerId, base);
    request.subscribe({
      next: (saved) => this.ref.close(saved),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const problem = e.error as Partial<Problem> | null;
        this.formError.set(
          problem?.code === 'STALE_VERSION'
            ? 'Someone else changed this address. Reload and try again.'
            : problem?.detail || 'Could not save the address. Please try again.',
        );
      },
    });
  }
}
