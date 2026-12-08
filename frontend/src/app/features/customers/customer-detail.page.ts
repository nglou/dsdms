import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ComponentType } from '@angular/cdk/portal';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { Subject, combineLatest, map, of, startWith, switchMap, catchError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { formatInt, formatPeso, formatSignedPrice } from '../../shared/format';
import { OrderSummary, OrdersApi } from '../orders/orders.api';
import { STAGE_LABELS } from '../orders/stage';
import { AddressDialogComponent } from './address-dialog.component';
import { AdjustmentDialogComponent } from './adjustment-dialog.component';
import { CustomerDialogComponent } from './customer-dialog.component';
import { AddressResponse, CustomerResponse, CustomersApi, termsLabel } from './customers.api';

@Component({
  selector: 'app-customer-detail-page',
  imports: [RouterLink, MatButtonModule, MatTabsModule],
  templateUrl: './customer-detail.page.html',
  styleUrl: './customer-detail.page.scss',
})
export class CustomerDetailPage {
  private readonly api = inject(CustomersApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();

  private readonly auth = inject(AuthService);
  protected readonly canEdit = this.auth.hasRole('SALES', 'MANAGEMENT');
  protected readonly canAdjust = this.auth.hasRole('MANAGEMENT');

  protected readonly customer = signal<CustomerResponse | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** The customer's orders (first page); null until loaded. */
  protected readonly orders = signal<OrderSummary[] | null>(null);
  protected readonly ordersError = signal(false);

  protected readonly termsLabel = termsLabel;
  protected readonly adjustment = formatSignedPrice;
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly peso = formatPeso;
  protected readonly int = formatInt;

  constructor() {
    const id$ = inject(ActivatedRoute).paramMap.pipe(map((p) => Number(p.get('id'))));
    id$
      .pipe(
        switchMap((id) =>
          this.ordersApi.list({ customerId: id }).pipe(
            // The interceptor has already told the user; the tab says it could not load.
            catchError(() => {
              this.ordersError.set(true);
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => {
        if (page) {
          this.ordersError.set(false);
        }
        this.orders.set(page?.content ?? null);
      });

    combineLatest([id$, this.reload$.pipe(startWith(null))])
      .pipe(
        switchMap(([id]) =>
          this.api.get(id).pipe(
            catchError((e: HttpErrorResponse) => {
              // The interceptor has already shown the error; say what the page could not show.
              this.loadError.set(
                e.status === 404 ? 'Customer not found.' : 'Could not load the customer.',
              );
              return of(null);
            }),
          ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((c) => {
        if (c) {
          this.loadError.set(null);
        }
        this.customer.set(c);
      });
  }

  protected contactLine(a: AddressResponse): string {
    return [a.contactPerson, a.phone].filter(Boolean).join(' · ');
  }

  protected edit(customer: CustomerResponse): void {
    this.open(CustomerDialogComponent, { customer }, 'Customer updated.', '520px');
  }

  protected changeAdjustment(customer: CustomerResponse): void {
    this.open(AdjustmentDialogComponent, { customer }, 'Price adjustment updated.');
  }

  protected addAddress(customer: CustomerResponse): void {
    this.open(AddressDialogComponent, { customerId: customer.id }, 'Address added.');
  }

  protected editAddress(customer: CustomerResponse, address: AddressResponse): void {
    this.open(AddressDialogComponent, { customerId: customer.id, address }, 'Address updated.');
  }

  private open<T>(
    component: ComponentType<T>,
    data: object,
    message: string,
    width = '440px',
  ): void {
    this.dialog
      .open<T, object, unknown>(component, { data, width })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.snackBar.open(message, 'Dismiss', { duration: 4000 });
          this.reload$.next();
        }
      });
  }
}
