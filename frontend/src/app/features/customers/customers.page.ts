import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, catchError, debounceTime, merge, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Page } from '../../core/models';
import { formatSignedPrice } from '../../shared/format';
import { CustomerDialogComponent } from './customer-dialog.component';
import {
  CustomerResponse,
  CustomerSummary,
  CustomersApi,
  PAYMENT_TERMS,
  PaymentTerm,
  termsLabel,
} from './customers.api';

@Component({
  selector: 'app-customers-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './customers.page.html',
  styleUrl: './customers.page.scss',
})
export class CustomersPage {
  private readonly api = inject(CustomersApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);

  protected readonly canCreate = inject(AuthService).hasRole('SALES', 'MANAGEMENT');
  protected readonly columns = ['code', 'name', 'terms', 'adjustment', 'active'];
  protected readonly termOptions = PAYMENT_TERMS;
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly term = new FormControl<PaymentTerm | ''>('', { nonNullable: true });
  protected readonly activeOnly = new FormControl(true, { nonNullable: true });
  protected readonly result = signal<Page<CustomerSummary> | null>(null);

  protected readonly termsLabel = termsLabel;
  protected readonly adjustment = formatSignedPrice;

  constructor() {
    merge(
      this.search.valueChanges.pipe(debounceTime(300)),
      this.term.valueChanges,
      this.activeOnly.valueChanges,
    )
      .pipe(
        startWith(null),
        switchMap(() =>
          this.api
            .list(
              this.search.value.trim() || undefined,
              this.activeOnly.value || undefined,
              this.term.value || undefined,
            )
            .pipe(
              // The interceptor has already told the user; keep the stream alive for the next change.
              catchError(() => EMPTY),
            ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => this.result.set(page));
  }

  protected open(customer: CustomerSummary): void {
    void this.router.navigate(['/customers', customer.id]);
  }

  protected create(): void {
    this.dialog
      .open<CustomerDialogComponent, object, CustomerResponse>(CustomerDialogComponent, {
        data: {},
        width: '520px',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          void this.router.navigate(['/customers', saved.id]);
        }
      });
  }
}
