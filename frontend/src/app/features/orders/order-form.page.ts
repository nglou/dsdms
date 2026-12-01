import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EMPTY, catchError, debounceTime, filter, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Problem } from '../../core/models';
import { HintComponent } from '../../shared/hint.component';
import { litresValidator } from '../../shared/decimal.validator';
import {
  formatLitres,
  formatPeso,
  formatPrice,
  formatSignedPrice,
  manilaToday,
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
import {
  OrderRequest,
  OrderResponse,
  OrdersApi,
  PAYMENT_METHODS,
  PaymentMethod,
} from './orders.api';

const METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: 'Cash',
  CHEQUE: 'Cheque',
  BANK_TRANSFER: 'Bank transfer',
  OTHER: 'Other',
};

const MAX_LITRES = 10_000_000;

type SaveMode = 'save' | 'confirm' | 'submit';

/** total = HALF_UP(unit price x litres) to 2 decimals, in integer arithmetic (prices have 4 decimals). */
function totalOf(unitPrice: number, litres: number): number {
  const tenThousandths = Math.round(unitPrice * 10_000);
  return Math.floor((tenThousandths * litres + 50) / 100) / 100;
}

/** S8: new order, and edit of a NEW (or CONFIRMED) order. Routes `orders/new` and `orders/:id/edit`. */
@Component({
  selector: 'app-order-form-page',
  imports: [
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    HintComponent,
  ],
  templateUrl: './order-form.page.html',
  styleUrl: './order-form.page.scss',
})
export class OrderFormPage {
  private readonly orders = inject(OrdersApi);
  private readonly customers = inject(CustomersApi);
  private readonly stockApi = inject(StockApi);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  private readonly management = inject(AuthService).me()?.roles.includes('MANAGEMENT') ?? false;
  /** Bumped whenever the customer changes, so late answers for the old one are ignored. */
  private epoch = 0;

  protected readonly editing = this.orderId !== null;
  protected readonly isManagement = this.management;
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
    date: new FormControl(manilaToday(), { nonNullable: true, validators: Validators.required }),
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
  protected readonly unitPrice = computed(() =>
    this.confirmedEdit() ? (this.order()?.unitPrice ?? null) : (this.quote()?.unitPrice ?? null),
  );
  protected readonly basePrice = computed(() =>
    this.confirmedEdit() ? (this.order()?.basePrice ?? null) : (this.quote()?.basePrice ?? null),
  );
  protected readonly adjustment = computed(() =>
    this.confirmedEdit()
      ? (this.order()?.priceAdjustment ?? null)
      : (this.quote()?.priceAdjustment ?? null),
  );
  protected readonly total = computed(() => {
    const unit = this.unitPrice();
    return unit !== null && this.qty() > 0 ? totalOf(unit, this.qty()) : null;
  });

  protected readonly overStock = computed(() => {
    const s = this.stock();
    return s && this.qty() > s.available ? this.qty() - s.available : 0;
  });
  /** Sales may not confirm this alone (or the server just said so). Management is never limited. */
  protected readonly mustSubmit = computed(() => {
    const s = this.stock();
    if (this.management || this.confirmedEdit() || this.qty() <= 0) {
      return false;
    }
    return this.forceSubmit() || (s !== null && this.qty() > s.confirmableLitres);
  });
  protected readonly submitReason = computed(() => {
    if (!this.mustSubmit()) {
      return null;
    }
    // Over stock is the clearer reason; otherwise only an open price review can be limiting.
    return this.overStock() === 0 && this.stock()?.priceReviewOpen
      ? 'Fuel was received and the new price is not set yet'
      : 'Beyond what can be sold without approval';
  });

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

    this.customerControl.valueChanges
      .pipe(
        filter((v): v is string => typeof v === 'string'),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.clearCustomer());
    this.customerControl.valueChanges
      .pipe(
        filter((v): v is string => typeof v === 'string'),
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
    this.epoch++;
    this.resetForCustomer();
    this.selected.set(c);
    this.customerControl.setValue(c, { emitEvent: false });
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
          this.epoch++;
          this.resetForCustomer();
          this.selected.set(saved);
          this.customerControl.setValue(saved, { emitEvent: false });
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
      requestedDeliveryDate: v.date,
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
        this.showError(e.error as Partial<Problem> | null);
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
    days.setValidators(
      term === 'POSTPAID'
        ? [
            Validators.required,
            Validators.pattern(/^\d{1,3}$/),
            Validators.min(1),
            Validators.max(365),
          ]
        : [],
    );
    days.updateValueAndValidity({ emitEvent: false });
  }

  private clearCustomer(): void {
    this.epoch++;
    this.resetForCustomer();
    this.selected.set(null);
  }

  private resetForCustomer(): void {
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
            const problem = e.error as Partial<Problem> | null;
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
          this.stockError.set(null);
        },
        error: (e: HttpErrorResponse) =>
          this.stockError.set(
            (e.error as Partial<Problem> | null)?.detail ||
              'Could not load the available stock. Please try again.',
          ),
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
