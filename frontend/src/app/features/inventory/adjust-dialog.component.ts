import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { startWith } from 'rxjs';
import { Problem } from '../../core/models';
import { litresValidator } from '../../shared/decimal.validator';
import { AdjustmentRequest, StockApi } from './stock.api';

const MAX = 10_000_000;
const counted = litresValidator({ max: MAX, allowZero: true });
const change = litresValidator({ max: MAX, signed: true });

function reasonValidator(c: AbstractControl): ValidationErrors | null {
  return String(c.value ?? '').trim() === '' ? { required: true } : null;
}

/** Closes with a success message. */
@Component({
  selector: 'app-adjust-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
  ],
  templateUrl: './adjust-dialog.component.html',
  styles: `
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 8px;
    }
    .mode {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 8px;
    }
    .error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
    }
  `,
})
export class AdjustDialogComponent {
  private readonly api = inject(StockApi);
  private readonly ref = inject<MatDialogRef<AdjustDialogComponent, string>>(MatDialogRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    kind: ['counted' as 'counted' | 'change'],
    amount: [''],
    reason: ['', reasonValidator],
  });
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private readonly state = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly isCount = computed(() => {
    this.state();
    return this.form.controls.kind.value === 'counted';
  });

  private amountErrors(): ValidationErrors | null {
    const c = this.form.controls.amount;
    return (this.form.controls.kind.value === 'counted' ? counted : change)(c);
  }

  protected readonly canSave = computed(() => {
    this.state();
    return this.amountErrors() === null && this.form.controls.reason.valid && !this.busy();
  });

  protected readonly amountError = computed(() => {
    this.state();
    const e = this.amountErrors();
    if (!this.form.controls.amount.dirty || e === null) {
      return null;
    }
    if (e['max']) {
      return 'At most 10,000,000 litres.';
    }
    return this.isCount()
      ? 'Enter the counted litres, a whole number from 0.'
      : 'Enter whole litres, e.g. -150 or 200.';
  });

  protected submit(): void {
    if (!this.canSave()) {
      return;
    }
    const v = this.form.getRawValue();
    const amount = Number(v.amount.trim());
    const reason = v.reason.trim();
    const req: AdjustmentRequest =
      v.kind === 'counted' ? { countedOnHand: amount, reason } : { deltaLitres: amount, reason };
    this.formError.set(null);
    this.busy.set(true);
    this.api.adjust(req).subscribe({
      next: () => this.ref.close('Stock adjusted.'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.formError.set(
          (e.error as Partial<Problem> | null)?.detail ||
            'Could not adjust the stock. Please try again.',
        );
      },
    });
  }
}
