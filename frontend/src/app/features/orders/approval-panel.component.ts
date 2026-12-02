import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable, startWith } from 'rxjs';
import { errorDetail, problemOf } from '../../core/problem';
import { decimalValidator } from '../../shared/decimal.validator';
import { formatLitres, formatPrice, formatSignedPrice } from '../../shared/format';
import { CustomersApi, QuoteResponse } from '../customers/customers.api';
import { StockApi, StockResponse } from '../inventory/stock.api';
import { PriceReviewResponse, PricesApi } from '../prices/prices.api';
import { ORDER_CHANGED, OrderResponse, OrdersApi } from './orders.api';
import { ReasonDialogComponent } from './reason-dialog.component';

/**
 * Management figures for an order that needs a decision, with Approve and Return to Sales. In `confirm` mode (a
 * NEW order, from the Confirm dialog) the same figures and the optional own price, with Confirm instead.
 * Loads its own stock, quote and price review, calls the API itself and emits the updated order through `done`.
 */
@Component({
  selector: 'app-approval-panel',
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  templateUrl: './approval-panel.component.html',
  styleUrl: './approval-panel.component.scss',
})
export class ApprovalPanelComponent implements OnInit {
  private readonly orders = inject(OrdersApi);
  private readonly stockApi = inject(StockApi);
  private readonly prices = inject(PricesApi);
  private readonly customers = inject(CustomersApi);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly order = input.required<OrderResponse>();
  readonly mode = input<'approval' | 'confirm'>('approval');
  readonly done = output<OrderResponse>();
  /** The order changed under us: the owner must reload it and pass the new version back in. */
  readonly stale = output<void>();

  protected readonly stock = signal<StockResponse | null>(null);
  protected readonly quote = signal<QuoteResponse | null>(null);
  protected readonly review = signal<PriceReviewResponse | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly unitPrice = new FormControl('', { nonNullable: true });
  protected readonly reason = new FormControl('', { nonNullable: true });
  private readonly priceText = toSignal(this.unitPrice.valueChanges.pipe(startWith('')), {
    initialValue: '',
  });
  private readonly reasonText = toSignal(this.reason.valueChanges.pipe(startWith('')), {
    initialValue: '',
  });

  /** Only a pure check: an optional field must not show the red error state when empty. */
  private readonly priceCheck = decimalValidator({ nonZero: true });

  /** Management's own price when it is typed and valid. */
  protected readonly ownPrice = computed(() => {
    const text = this.priceText().trim();
    return this.priceCheck({ value: text } as AbstractControl) === null ? Number(text) : null;
  });
  protected readonly wantsOwnPrice = computed(() => this.priceText().trim() !== '');
  protected readonly ownPriceInvalid = computed(
    () => this.wantsOwnPrice() && this.ownPrice() === null,
  );

  protected readonly shortfall = computed(() => {
    const s = this.stock();
    return s ? Math.max(0, s.committed + this.order().quantityLitres - s.onHand) : null;
  });
  protected readonly effectivePrice = computed(
    () => this.ownPrice() ?? this.quote()?.unitPrice ?? null,
  );
  protected readonly margin = computed(() => {
    const price = this.effectivePrice();
    const cost = this.stock()?.avgCost ?? null;
    return price === null || cost === null ? null : Math.round((price - cost) * 10_000) / 10_000;
  });
  protected readonly canSubmit = computed(() => {
    if (this.busy()) {
      return false;
    }
    if (this.wantsOwnPrice()) {
      return this.ownPrice() !== null && this.reasonText().trim() !== '';
    }
    return this.quote() !== null;
  });

  protected readonly litres = formatLitres;
  protected readonly price = formatPrice;
  protected readonly signed = formatSignedPrice;

  ngOnInit(): void {
    this.stockApi
      .current()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (s) => this.stock.set(s),
        error: () => this.loadError.set('Could not load the stock figures.'),
      });
    this.prices
      .review()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => this.review.set(r),
        error: () => this.loadError.set('Could not load the price review.'),
      });
    this.loadQuote();
  }

  private loadQuote(): void {
    this.customers
      .quote(this.order().customerId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (q) => {
          this.quote.set(q);
          this.loadError.set(null);
        },
        error: (e: HttpErrorResponse) => {
          this.quote.set(null);
          this.loadError.set(errorDetail(e, 'Could not load the price.'));
        },
      });
  }

  protected approve(): void {
    if (!this.canSubmit()) {
      return;
    }
    const o = this.order();
    const own = this.ownPrice();
    if (own !== null) {
      this.run(
        this.orders.approve(o.id, {
          unitPrice: own,
          reason: this.reason.value.trim(),
          version: o.version,
        }),
      );
    } else if (this.mode() === 'confirm') {
      this.run(this.orders.confirm(o.id, this.quote()!.unitPrice, o.version));
    } else {
      this.run(
        this.orders.approve(o.id, {
          expectedUnitPrice: this.quote()!.unitPrice,
          version: o.version,
        }),
      );
    }
  }

  protected returnToSales(): void {
    this.dialog
      .open<ReasonDialogComponent, object, string>(ReasonDialogComponent, {
        data: {
          title: 'Return to Sales',
          confirmLabel: 'Return',
          message: 'The order goes back to New. Tell Sales what to change.',
        },
        width: '440px',
      })
      .afterClosed()
      .subscribe((reason) => {
        if (reason) {
          const o = this.order();
          this.run(this.orders.returnToSales(o.id, reason, o.version));
        }
      });
  }

  private run(call: Observable<OrderResponse>): void {
    this.error.set(null);
    this.busy.set(true);
    call.subscribe({
      next: (saved) => {
        this.busy.set(false);
        this.done.emit(saved);
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const problem = problemOf(e);
        if (problem?.code === 'STALE_VERSION') {
          this.error.set(ORDER_CHANGED);
          this.stale.emit();
          return;
        }
        this.error.set(problem?.detail || 'Could not save. Please try again.');
        if (problem?.code === 'PRICE_CHANGED') {
          this.loadQuote();
        }
      },
    });
  }
}
