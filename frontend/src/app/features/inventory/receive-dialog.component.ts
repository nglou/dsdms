import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { startWith } from 'rxjs';
import { Problem } from '../../core/models';
import { decimalValidator, litresValidator } from '../../shared/decimal.validator';
import { formatPrice } from '../../shared/format';
import { HintComponent } from '../../shared/hint.component';
import { ReceiptMode, ReceiptRequest, StockApi } from './stock.api';

/** Closes with a success message. */
@Component({
  selector: 'app-receive-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    HintComponent,
  ],
  templateUrl: './receive-dialog.component.html',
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
    .landed {
      margin: 0 0 8px;
      font-weight: 500;
    }
    .error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
    }
  `,
})
export class ReceiveDialogComponent {
  private readonly api = inject(StockApi);
  private readonly ref = inject<MatDialogRef<ReceiveDialogComponent, string>>(MatDialogRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    litres: ['', litresValidator({ max: 10_000_000 })],
    reference: ['', [Validators.required, Validators.maxLength(100), notBlank]],
    notes: ['', Validators.maxLength(500)],
    mode: ['DELIVERED' as ReceiptMode],
    purchasePrice: ['', decimalValidator({ nonZero: true })],
    pickupCost: [''],
  });
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private readonly state = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly pickedUp = computed(() => {
    this.state();
    return this.form.controls.mode.value === 'PICKED_UP';
  });

  /** The pickup cost is required, and checked, only when the fuel was picked up. */
  private readonly pickupValidator = decimalValidator();
  private pickupError(): Record<string, boolean> | null {
    return this.pickedUp() ? this.pickupValidator(this.form.controls.pickupCost) : null;
  }

  protected readonly canSave = computed(() => {
    this.state();
    const c = this.form.controls;
    return (
      c.litres.valid &&
      c.reference.valid &&
      c.notes.valid &&
      c.purchasePrice.valid &&
      this.pickupError() === null &&
      !this.busy()
    );
  });

  protected readonly landed = computed(() => {
    this.state();
    const c = this.form.controls;
    if (c.purchasePrice.invalid || this.pickupError() !== null) {
      return null;
    }
    const pickup = this.pickedUp() ? this.num(c.pickupCost.value) : 0;
    return formatPrice(Number((this.num(c.purchasePrice.value) + pickup).toFixed(4)));
  });

  protected readonly litresError = computed(() =>
    this.message('litres', 'litres', 'Enter whole litres, e.g. 20000.'),
  );
  protected readonly purchaseError = computed(() =>
    this.message('purchasePrice', 'price', 'Enter a price greater than zero.'),
  );
  protected readonly pickupMessage = computed(() => {
    this.state();
    const c = this.form.controls.pickupCost;
    const e = this.pickupError();
    if (!this.pickedUp() || !c.dirty || e === null) {
      return null;
    }
    return e['decimals'] ? 'At most 4 decimal places.' : 'Enter the pickup cost per litre, or 0.';
  });

  private num(text: string): number {
    return Number(text.trim());
  }

  private message(
    name: 'litres' | 'purchasePrice',
    kind: 'litres' | 'price',
    fallback: string,
  ): string | null {
    this.state();
    const c = this.form.controls[name];
    if (!c.dirty || c.valid) {
      return null;
    }
    if (c.hasError('decimals')) {
      return 'At most 4 decimal places.';
    }
    if (c.hasError('max') && kind === 'litres') {
      return 'At most 10,000,000 litres.';
    }
    return fallback;
  }

  protected submit(): void {
    if (!this.canSave()) {
      return;
    }
    const v = this.form.getRawValue();
    const req: ReceiptRequest = {
      litres: Number(v.litres.trim()),
      reference: v.reference.trim(),
      mode: v.mode,
      purchasePrice: this.num(v.purchasePrice),
    };
    if (v.notes.trim()) {
      req.notes = v.notes.trim();
    }
    if (v.mode === 'PICKED_UP') {
      req.pickupCost = this.num(v.pickupCost);
    }
    this.formError.set(null);
    this.busy.set(true);
    this.api.receive(req).subscribe({
      next: () => this.ref.close('Fuel received.'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.formError.set(
          (e.error as Partial<Problem> | null)?.detail ||
            'Could not record the receipt. Please try again.',
        );
      },
    });
  }
}

function notBlank(c: { value: unknown }): { required: true } | null {
  return String(c.value ?? '').trim() === '' ? { required: true } : null;
}
