import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { startWith } from 'rxjs';
import { errorDetail } from '../../core/problem';
import { DECIMALS_MESSAGE, decimalValidator } from '../../shared/decimal.validator';
import { CustomerResponse, CustomersApi } from './customers.api';

export interface AdjustmentDialogData {
  customer: Pick<CustomerResponse, 'id' | 'priceAdjustment' | 'version'>;
}

/** Closes with the updated `CustomerResponse`. */
@Component({
  selector: 'app-adjustment-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './adjustment-dialog.component.html',
  styles: `
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 8px;
    }
    .error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
    }
  `,
})
export class AdjustmentDialogComponent {
  private readonly api = inject(CustomersApi);
  private readonly ref =
    inject<MatDialogRef<AdjustmentDialogComponent, CustomerResponse>>(MatDialogRef);
  private readonly customer = inject<AdjustmentDialogData>(MAT_DIALOG_DATA).customer;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    priceAdjustment: [String(this.customer.priceAdjustment), decimalValidator({ signed: true })],
  });
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private readonly state = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly adjustmentError = computed(() => {
    this.state();
    const c = this.form.controls.priceAdjustment;
    if (!c.dirty || c.valid) {
      return null;
    }
    if (c.hasError('decimals')) {
      return DECIMALS_MESSAGE;
    }
    return c.hasError('required')
      ? 'Enter an adjustment, or 0 for none.'
      : 'Enter a number, e.g. -0.5.';
  });

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.formError.set(null);
    this.busy.set(true);
    this.api
      .setAdjustment(
        this.customer.id,
        Number(this.form.getRawValue().priceAdjustment.trim()),
        this.customer.version,
      )
      .subscribe({
        next: (saved) => this.ref.close(saved),
        error: (e: HttpErrorResponse) => {
          this.busy.set(false);
          this.formError.set(errorDetail(e, 'Could not save the adjustment. Please try again.', 'Someone else changed this customer. Reload and try again.'));
        },
      });
  }
}
