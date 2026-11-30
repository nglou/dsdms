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
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { startWith } from 'rxjs';
import { Problem } from '../../core/models';
import { manilaDateOf, manilaTimeOf, manilaToInstant } from '../../shared/format';
import { PriceResponse, PricesApi } from './prices.api';

export interface PriceChangeDialogData {
  /** Present when editing a scheduled change; absent when creating. */
  price?: PriceResponse;
}

function priceValidator(c: AbstractControl): ValidationErrors | null {
  const text = String(c.value ?? '').trim();
  if (text === '') {
    return { required: true };
  }
  if (!/^\d{1,8}(\.\d+)?$/.test(text)) {
    return { format: true };
  }
  if (!/^\d{1,8}(\.\d{1,4})?$/.test(text)) {
    return { decimals: true };
  }
  return Number(text) > 0 ? null : { format: true };
}

@Component({
  selector: 'app-price-change-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
  ],
  templateUrl: './price-change-dialog.component.html',
  styles: `
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 8px;
    }
    .when {
      display: flex;
      gap: 12px;
      margin-bottom: 8px;
    }
    .error {
      margin: 0 0 8px;
      color: var(--mat-sys-error);
    }
  `,
})
export class PriceChangeDialogComponent {
  private readonly api = inject(PricesApi);
  private readonly ref = inject<MatDialogRef<PriceChangeDialogComponent, string>>(MatDialogRef);
  private readonly price = inject<PriceChangeDialogData>(MAT_DIALOG_DATA).price;

  protected readonly editing = this.price !== undefined;
  protected readonly form = this.buildForm();
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private readonly state = toSignal(this.form.valueChanges.pipe(startWith(null)));
  protected readonly later = computed(() => {
    this.state();
    return this.form.controls.when.value === 'later';
  });
  protected readonly canSave = computed(() => {
    this.state();
    const v = this.form.getRawValue();
    return (
      this.form.controls.basePrice.valid && (!this.later() || (!!v.date && !!v.time)) && !this.busy()
    );
  });
  protected readonly priceError = computed(() => {
    this.state();
    const c = this.form.controls.basePrice;
    if (!c.dirty || c.valid) {
      return null;
    }
    if (c.hasError('decimals')) {
      return 'At most 4 decimal places.';
    }
    return c.hasError('required') ? 'Enter a price.' : 'Enter a price greater than zero, e.g. 62.5.';
  });

  private buildForm() {
    const fb = inject(FormBuilder).nonNullable;
    const p = this.price;
    return fb.group({
      basePrice: [p ? String(p.basePrice) : '', priceValidator],
      when: [(p ? 'later' : 'now') as 'now' | 'later'],
      date: [p ? manilaDateOf(p.effectiveFrom) : ''],
      time: [p ? manilaTimeOf(p.effectiveFrom) : ''],
      notes: [p?.notes ?? ''],
    });
  }

  protected submit(): void {
    if (!this.canSave()) {
      return;
    }
    const v = this.form.getRawValue();
    const basePrice = Number(v.basePrice.trim());
    const notes = v.notes;
    const effectiveFrom = this.later() ? manilaToInstant(v.date, v.time) : undefined;
    this.formError.set(null);
    this.busy.set(true);
    const request = this.price
      ? this.api.update(this.price.id, {
          basePrice,
          effectiveFrom: effectiveFrom!,
          notes,
          version: this.price.version,
        })
      : this.api.create(effectiveFrom ? { basePrice, effectiveFrom, notes } : { basePrice, notes });
    request.subscribe({
      next: () => this.ref.close(this.successMessage(effectiveFrom)),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(e.error as Partial<Problem> | null);
      },
    });
  }

  private successMessage(effectiveFrom: string | undefined): string {
    if (this.price) {
      return 'Scheduled change updated.';
    }
    return effectiveFrom ? 'Price change scheduled.' : 'Price changed.';
  }

  private showError(problem: Partial<Problem> | null): void {
    switch (problem?.code) {
      case 'PRICE_IN_PAST':
        this.formError.set('Choose a date and time in the future.');
        break;
      case 'PRICE_TIME_TAKEN':
        this.formError.set('Another change is already set for that time. Choose a different time.');
        break;
      case 'PRICE_ALREADY_EFFECTIVE':
        this.formError.set('This change has already taken effect and can no longer be changed.');
        break;
      case 'STALE_VERSION':
        this.formError.set('Someone else changed this price. Reload and try again.');
        break;
      default:
        this.formError.set(problem?.detail || 'Could not save the price. Please try again.');
    }
  }
}
