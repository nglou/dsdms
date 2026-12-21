import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EMPTY, catchError, debounceTime, filter, switchMap, Subscription } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { errorDetail, problemOf } from '../../core/problem';
import { Problem } from '../../core/models';
import { HintComponent } from '../../shared/hint.component';
import { daysValidator, litresValidator } from '../../shared/decimal.validator';
import {
  formatLitres,
  formatPeso,
  formatPrice,
  formatSignedPrice,
  manilaToday,
  totalOf,
} from '../../shared/format';
import { AddressDialogComponent } from '../customers/address-dialog.component';
import { CustomerDialogComponent } from '../customers/customer-dialog.component';
import {
  AddressResponse,
  CustomerResponse,
  CustomerSummary,
  CustomersApi,
  PAYMENT_TERMS,
  PaymentTerm,
  QuoteResponse,
} from '../customers/customers.api';
import { StockApi, StockResponse } from '../inventory/stock.api';
import { PricesApi } from '../prices/prices.api';
import {
  OrderRequest,
  OrderResponse,
  OrdersApi,
  PAYMENT_METHODS,
  PaymentMethod,
} from './orders.api';
import { limitReason, litresOver } from './selling-limits';
import { MAX_DATE, MIN_DATE } from '../../shared/iso-date-adapter';

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CHEQUE: 'Cheque',
  BANK_TRANSFER: 'Bank transfer',
  OTHER: 'Other',
};

const MAX_LITRES = 10_000_000;

type SaveMode = 'save' | 'confirm' | 'submit';

/** S8: new order, and edit of a NEW (or CONFIRMED) order. Routes `orders/new` and `orders/:id/edit`. */
@Component({
  selector: 'app-order-form-page',
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    HintComponent,
  ],
  templateUrl: './order-form.page.html',
  styleUrl: './order-form.page.scss',
})
export class OrderFormPage {
  protected readonly minDate = MIN_DATE;
  protected readonly maxDate = MAX_DATE;

  private readonly orders = inject(OrdersApi);
  private readonly customers = inject(CustomersApi);
  private readonly stockApi = inject(StockApi);
  private readonly prices = inject(PricesApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  protected readonly management = inject(AuthService).me()?.roles.includes('MANAGEMENT') ?? false;
  /** Bumped whenever the customer changes, so late answers for the old one are ignored. */
  private epoch = 0;
  private reviewRequest?: Subscription;

  protected readonly editing = this.orderId !== null;
  protected readonly order = signal<OrderResponse | null>(null);
  protected readonly confirmedEdit = computed(() => this.order()?.orderStatus === 'CONFIRMED');

  protected readonly customerControl = new FormControl<string | CustomerSummary>('', {
    nonNullable: true,
  });
  protected readonly selected = signal<CustomerSummary | null>(null);
  protected readonly options = signal<CustomerSummary[]>([]);
  protected readonly addresses = signal<AddressResponse[]>([]);
  protected readonly quote = signal<QuoteResponse | null>(null);
  protected readonly noPrice = signal(false);
  protected readonly stock = signal<StockResponse | null>(null);
  /** Old-price litres left in the open price review; Management only, null when unknown (D50). */
  protected readonly oldPriceLeft = signal<number | null>(null);
  protected readonly forceSubmit = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** The server's APPROVAL_REQUIRED message; goes away when the quantity changes. */
  protected readonly approvalMessage = signal<string | null>(null);
  /** Quote and stock load errors; they stay until a successful reload or a customer change. */
  protected readonly quoteError = signal<string | null>(null);
  protected readonly stockError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly form = new FormGroup({
    addressId: new FormControl<number | null>(null, Validators.required),
    quantity: new FormControl('', {
      nonNullable: true,
      validators: litresValidator({ max: MAX_LITRES }),
    }),
    date: new FormControl<string | null>(manilaToday(), Validators.required),
    term: new FormControl<PaymentTerm>('PREPAID', { nonNullable: true }),
    days: new FormControl('', { nonNullable: true }),
    method: new FormControl<PaymentMethod>('CASH', { nonNullable: true }),
    invoice: new FormControl(false, { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
  });

  protected readonly termOptions = PAYMENT_TERMS;
  protected readonly methodOptions = PAYMENT_METHODS;
  protected readonly methodLabels = METHOD_LABELS;
  protected readonly qty = signal(0);
  protected readonly term = signal<PaymentTerm>('PREPAID');

  protected readonly customerId = computed(
    () => this.selected()?.id ?? this.order()?.customerId ?? null,
  );
  protected readonly addressOptions = computed(() => {
    const current = this.order()?.deliveryAddressId;
    return this.addresses().filter((a) => a.active || a.id === current);
  });

  /** The price the order will be (or is) sold at: locked once confirmed, else the live quote. */
  private readonly priced = computed(() => (this.confirmedEdit() ? this.order() : this.quote()));
  protected readonly unitPrice = computed(() => this.priced()?.unitPrice ?? null);
  protected readonly basePrice = computed(() => this.priced()?.basePrice ?? null);
  protected readonly adjustment = computed(() => this.priced()?.priceAdjustment ?? null);
  protected readonly total = computed(() => {
    const unit = this.unitPrice();
    return unit !== null && this.qty() > 0 ? totalOf(unit, this.qty()) : null;
  });

  protected readonly overStock = computed(() => {
    const s = this.stock();
    return s && this.qty() > s.available ? this.qty() - s.available : 0;
  });
  /**
   * Litres Sales may not confirm alone (D50). A new or returned order counts its whole quantity; a
   * confirmed order edited upward counts only the increase (its own litres are already committed).
   */
  protected readonly limitOver = computed(() => {
    if (this.management || this.qty() <= 0) {
      return 0;
    }
    const increase = this.confirmedEdit()
      ? this.qty() - (this.order()?.quantityLitres ?? 0)
      : this.qty();
    return litresOver(this.stock(), increase);
  });
  /** Sales may not confirm this alone (or the server just said so). Management is never limited. */
  protected readonly mustSubmit = computed(() => {
    if (this.management || this.confirmedEdit() || this.qty() <= 0) {
      return false;
    }
    return this.forceSubmit() || this.limitOver() > 0;
  });
  protected readonly submitReason = computed(() =>
    this.mustSubmit() ? limitReason(this.stock(), this.qty()) : null,
  );

  protected readonly formatLitres = formatLitres;
  protected readonly formatPeso = formatPeso;
  protected readonly formatPrice = formatPrice;
  protected readonly formatSignedPrice = formatSignedPrice;

  constructor() {
    this.form.controls.quantity.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => {
        this.qty.set(/^\d{1,9}$/.test(v.trim()) ? Number(v) : 0);
        // A new quantity may fit without approval: drop the forced submit and its stale message.
        this.forceSubmit.set(false);
        this.approvalMessage.set(null);
      });
    this.form.controls.term.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((t) => this.syncTerm(t));
    this.syncTerm('PREPAID');

    const typed$ = this.customerControl.valueChanges.pipe(
      filter((v): v is string => typeof v === 'string'),
    );
    typed$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.clearCustomer());
    typed$
      .pipe(
        debounceTime(300),
        switchMap((q) =>
          this.customers.list(q.trim() || undefined, true).pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => this.options.set(page.content));

    this.loadStock();
    if (this.orderId !== null) {
      this.loadOrder(this.orderId);
    }
  }

  protected customerName(value: string | CustomerSummary | null): string {
    return typeof value === 'string' ? value : (value?.name ?? '');
  }

  protected selectCustomer(c: CustomerSummary): void {
    this.pick(c);
    const epoch = this.epoch;
    this.customers
      .get(c.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (full) => {
          if (epoch === this.epoch) {
            this.applyCustomer(full, true);
          }
        },
        error: () => undefined, // the interceptor has told the user
      });
    this.loadQuote(c.id);
  }

  protected newCustomer(): void {
    this.dialog
      .open<CustomerDialogComponent, object, CustomerResponse>(CustomerDialogComponent, {
        data: {},
        width: '520px',
      })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.pick(saved);
          this.applyCustomer(saved, true);
          this.loadQuote(saved.id);
        }
      });
  }

  protected addAddress(): void {
    const customerId = this.customerId();
    if (customerId === null) {
      return;
    }
    this.dialog
      .open<AddressDialogComponent, { customerId: number }, AddressResponse>(
        AddressDialogComponent,
        { data: { customerId }, width: '520px' },
      )
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.addresses.update((list) => [...list, saved]);
          this.form.controls.addressId.setValue(saved.id);
        }
      });
  }

  protected save(mode: SaveMode): void {
    const customerId = this.customerId();
    if (this.busy()) {
      return;
    }
    if (customerId === null) {
      this.formError.set('Choose a customer from the list.');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const request: OrderRequest = {
      customerId,
      deliveryAddressId: v.addressId!,
      quantityLitres: Number(v.quantity),
      requestedDeliveryDate: v.date!,
      paymentTerm: v.term,
      postpaidDays: v.term === 'POSTPAID' ? Number(v.days) : null,
      expectedPaymentMethod: v.method,
      invoiceRequested: v.invoice,
      notes: v.notes.trim() || null,
    };
    if (mode === 'confirm') {
      request.confirm = true;
      request.expectedUnitPrice = this.quote()!.unitPrice;
    } else if (mode === 'submit') {
      request.submit = true;
    }
    const existing = this.order();
    if (existing) {
      request.version = existing.version;
    }
    this.formError.set(null);
    this.approvalMessage.set(null);
    this.busy.set(true);
    (existing ? this.orders.update(existing.id, request) : this.orders.create(request)).subscribe({
      next: (saved) => void this.router.navigate(['/orders', saved.id]),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(problemOf(e));
      },
    });
  }

  private showError(problem: Partial<Problem> | null): void {
    switch (problem?.code) {
      case 'PRICE_CHANGED':
        this.formError.set(
          problem.detail || 'The price changed. Check the new price and press the button again.',
        );
        this.loadQuote(this.customerId()!);
        break;
      case 'APPROVAL_REQUIRED':
        this.approvalMessage.set(problem.detail || 'This order needs Management approval.');
        if (!this.confirmedEdit()) {
          this.forceSubmit.set(true);
        }
        this.loadStock();
        break;
      case 'NO_BASE_PRICE':
        this.noPrice.set(true);
        this.formError.set(problem.detail || 'No base price has been set yet.');
        break;
      case 'STALE_VERSION':
        this.formError.set('Someone else changed this order. Reload and try again.');
        break;
      default:
        this.formError.set(problem?.detail || 'Could not save the order. Please try again.');
    }
  }

  private syncTerm(term: PaymentTerm): void {
    this.term.set(term);
    const days = this.form.controls.days;
    days.setValidators(term === 'POSTPAID' ? [daysValidator] : []);
    days.updateValueAndValidity({ emitEvent: false });
  }

  private clearCustomer(): void {
    this.resetForCustomer();
    this.selected.set(null);
  }

  /** Makes `c` the order's customer, dropping everything that belonged to the previous one. */
  private pick(c: CustomerSummary): void {
    this.resetForCustomer();
    this.selected.set(c);
    this.customerControl.setValue(c, { emitEvent: false });
  }

  private resetForCustomer(): void {
    this.epoch++;
    this.addresses.set([]);
    this.form.controls.addressId.setValue(null);
    this.quote.set(null);
    this.noPrice.set(false);
    this.forceSubmit.set(false);
    this.formError.set(null);
    this.approvalMessage.set(null);
    this.quoteError.set(null);
  }

  /** Active addresses, and the terms defaulted from the customer when `defaults` (a new order). */
  private applyCustomer(c: CustomerResponse, defaults: boolean): void {
    this.addresses.set(c.addresses);
    const wanted = this.form.controls.addressId.value;
    const usable = c.addresses.filter((a) => a.active || a.id === wanted);
    if (!usable.some((a) => a.id === wanted)) {
      this.form.controls.addressId.setValue(c.addresses.find((a) => a.active)?.id ?? null);
    }
    if (defaults) {
      this.form.controls.term.setValue(c.defaultPaymentTerm);
      this.form.controls.days.setValue(
        c.defaultPaymentTerm === 'POSTPAID' && c.defaultPostpaidDays !== null
          ? String(c.defaultPostpaidDays)
          : '',
      );
    }
  }

  private loadQuote(customerId: number): void {
    const epoch = this.epoch;
    this.customers
      .quote(customerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          if (epoch === this.epoch) {
            this.quote.set(q);
            this.noPrice.set(false);
            this.quoteError.set(null);
          }
        },
        error: (e: HttpErrorResponse) => {
          if (epoch === this.epoch) {
            this.quote.set(null);
            const problem = problemOf(e);
            const noPrice = problem?.code === 'NO_BASE_PRICE';
            this.noPrice.set(noPrice);
            if (!noPrice) {
              this.quoteError.set(problem?.detail || 'Could not load the price. Please try again.');
            }
          }
        },
      });
  }

  private loadStock(): void {
    this.stockApi
      .current()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => {
          this.stock.set(s);
          this.loadOldPriceLeft(s.priceReviewOpen);
          this.stockError.set(null);
        },
        error: (e: HttpErrorResponse) =>
          this.stockError.set(
            errorDetail(e, 'Could not load the available stock. Please try again.'),
          ),
      });
  }

  /** Management sees the old-price litres left while a review is open; a failed load shows nothing. */
  private loadOldPriceLeft(reviewOpen: boolean): void {
    // A newer stock load supersedes any review request still in flight.
    this.reviewRequest?.unsubscribe();
    this.reviewRequest = undefined;
    if (!this.management || !reviewOpen) {
      this.oldPriceLeft.set(null);
      return;
    }
    this.reviewRequest = this.prices
      .review()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.oldPriceLeft.set(r?.oldPriceLitresRemaining ?? null),
        error: () => this.oldPriceLeft.set(null),
      });
  }

  private loadOrder(id: number): void {
    this.orders
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (o) => {
          this.order.set(o);
          this.customerControl.setValue(o.customerName, { emitEvent: false });
          this.customerControl.disable({ emitEvent: false });
          this.form.patchValue({
            addressId: o.deliveryAddressId,
            quantity: String(o.quantityLitres),
            date: o.requestedDeliveryDate,
            term: o.paymentTerm,
            days: o.postpaidDays === null ? '' : String(o.postpaidDays),
            method: o.expectedPaymentMethod,
            invoice: o.invoiceRequested,
            notes: o.notes ?? '',
          });
          this.qty.set(o.quantityLitres);
          this.customers
            .get(o.customerId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: (full) => {
                this.selected.set(full);
                this.applyCustomer(full, false);
              },
              error: () => undefined,
            });
          if (o.orderStatus !== 'CONFIRMED') {
            this.loadQuote(o.customerId);
          }
        },
        error: () => undefined,
      });
  }
}
