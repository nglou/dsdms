import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { problemOf } from '../../core/problem';
import { Problem } from '../../core/models';
import { CustomerFormComponent } from './customer-form.component';
import { CustomerResponse, CustomersApi } from './customers.api';

export interface CustomerDialogData {
  /** Present when editing; absent when creating. */
  customer?: CustomerResponse;
}

/** Closes with the saved `CustomerResponse`. */
@Component({
  selector: 'app-customer-dialog',
  imports: [FormsModule, MatButtonModule, MatDialogModule, CustomerFormComponent],
  template: `
    <h2 mat-dialog-title>{{ customer ? 'Edit customer' : 'New customer' }}</h2>
    <form (ngSubmit)="submit()">
      <mat-dialog-content>
        <app-customer-form [customer]="customer" />
        @if (formError(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="busy()">
          {{ customer ? 'Save' : 'Create customer' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .error {
      margin: 8px 0 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class CustomerDialogComponent {
  private readonly api = inject(CustomersApi);
  private readonly ref = inject<MatDialogRef<CustomerDialogComponent, CustomerResponse>>(MatDialogRef);
  protected readonly customer = inject<CustomerDialogData>(MAT_DIALOG_DATA).customer;
  private readonly fields = viewChild.required(CustomerFormComponent);

  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected submit(): void {
    const fields = this.fields();
    if (this.busy()) {
      return;
    }
    if (fields.form.invalid) {
      fields.form.markAllAsTouched();
      return;
    }
    const request = fields.toRequest();
    this.formError.set(null);
    this.busy.set(true);
    (this.customer ? this.api.update(this.customer.id, request) : this.api.create(request)).subscribe({
      next: (saved) => this.ref.close(saved),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(problemOf(e));
      },
    });
  }

  private showError(problem: Partial<Problem> | null): void {
    switch (problem?.code) {
      case 'POSTPAID_DAYS_REQUIRED':
        this.formError.set('Postpaid terms need a number of days, 1 to 365.');
        break;
      case 'STALE_VERSION':
        this.formError.set('Someone else changed this customer. Close this window and open the customer again.');
        break;
      default:
        this.formError.set(problem?.detail || 'Could not save the customer. Please try again.');
    }
  }
}
