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
import { startWith } from 'rxjs';
import { Problem } from '../../core/models';
import { decimalValidator } from '../../shared/decimal.validator';
import { HintComponent } from '../../shared/hint.component';
import { StockApi } from './stock.api';

function reasonValidator(c: AbstractControl): ValidationErrors | null {
  return String(c.value ?? '').trim() === '' ? { required: true } : null;
}

/** Management only. Closes with a success message. */
@Component({
  selector: 'app-cost-reset-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    HintComponent,
  ],
  templateUrl: './cost-reset-dialog.component.html',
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
export class CostResetDialogComponent {
  private readonly api = inject(StockApi);
  private readonly ref = inject<MatDialogRef<CostResetDialogComponent, string>>(MatDialogRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    avgCost: ['', decimalValidator({ nonZero: true })],
    reason: ['', reasonValidator],
  });
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private readonly state = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly canSave = computed(() => {
    this.state();
    return this.form.valid && !this.busy();
  });
  protected readonly costError = computed(() => {
    this.state();
    const c = this.form.controls.avgCost;
    if (!c.dirty || c.valid) {
      return null;
    }
    return c.hasError('decimals')
      ? 'At most 4 decimal places.'
      : 'Enter a cost greater than zero, e.g. 58.0714.';
  });

  protected submit(): void {
    if (!this.canSave()) {
      return;
    }
    const v = this.form.getRawValue();
    this.formError.set(null);
    this.busy.set(true);
    this.api.resetCost(Number(v.avgCost.trim()), v.reason.trim()).subscribe({
      next: () => this.ref.close('Average cost set.'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.formError.set(
          (e.error as Partial<Problem> | null)?.detail ||
            'Could not set the average cost. Please try again.',
        );
      },
    });
  }
}
