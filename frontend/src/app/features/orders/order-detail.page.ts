import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Problem } from '../../core/models';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../shared/confirm-dialog.component';
import {
  formatDate,
  formatLitres,
  formatManila,
  formatPeso,
  formatPrice,
  manilaToday,
  totalOf,
} from '../../shared/format';
import { HintComponent } from '../../shared/hint.component';
import { CustomersApi, termsLabel } from '../customers/customers.api';
import { StockApi, StockResponse } from '../inventory/stock.api';
import { ApprovalPanelComponent } from './approval-panel.component';
import {
  ConfirmOrderDialogComponent,
  ConfirmOrderDialogData,
  STALE,
} from './confirm-order-dialog.component';
import { ApprovalReason, HistoryEntry, OrderResponse, OrdersApi } from './orders.api';
import { ReasonDialogComponent, ReasonDialogData } from './reason-dialog.component';
import { beyondLimits, limitReason } from './selling-limits';
import { describeEntry } from './timeline';

const REASON_SENTENCES: Record<ApprovalReason, string> = {
  OVERSELL: 'The order is beyond the stock on hand.',
  PRICE_REVIEW: 'Fuel was received and the new price is not set yet.',
};

/** `PARTIAL` -> `Partial`, `AWAITING_APPROVAL` -> `Awaiting approval`; `null` (no delivery status before confirmation) -> a dash. */
function humanize(value: string | null): string {
  if (value === null) {
    return '—';
  }
  const text = value.toLowerCase().replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** S9: order detail at `orders/:id`, with the approval panel for Management and every order action. */
@Component({
  selector: 'app-order-detail-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ApprovalPanelComponent,
    HintComponent,
  ],
  templateUrl: './order-detail.page.html',
  styleUrl: './order-detail.page.scss',
})
export class OrderDetailPage {
  private readonly orders = inject(OrdersApi);
  private readonly customers = inject(CustomersApi);
  private readonly stockApi = inject(StockApi);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthService);

  private readonly orderId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  protected readonly management = this.auth.me()?.roles.includes('MANAGEMENT') ?? false;
  private readonly isSales = this.auth.hasRole('SALES');
  private readonly isDelivery = this.auth.hasRole('DELIVERY');
  /** The customer screens are closed to Inventory (route guard), so the name is a link only for the other roles. */
  protected readonly canOpenCustomer = this.auth.hasRole('SALES', 'DELIVERY', 'PAYMENTS', 'MANAGEMENT');
  protected readonly canInvoice = this.auth.hasRole('SALES', 'PAYMENTS');

  protected readonly order = signal<OrderResponse | null>(null);
  protected readonly history = signal<HistoryEntry[]>([]);
  protected readonly stock = signal<StockResponse | null>(null);
  protected readonly loadError = signal<string | null>(null);
  /** Errors from the buttons on this page; the Confirm dialog and the approval panel show their own. */
  protected readonly actionError = signal<string | null>(null);
  protected readonly invoiceError = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** The server said Sales may not confirm this alone, whatever the cached stock figures say. */
  private readonly forceSubmit = signal(false);

  protected readonly invoiceForm = new FormGroup({
    invoiceNo: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    invoiceDate: new FormControl(manilaToday(), {
      nonNullable: true,
      validators: Validators.required,
    }),
  });

  private readonly status = computed(() => this.order()?.orderStatus);
  private readonly undelivered = computed(() => this.order()?.deliveryStatus !== 'DELIVERED');

  protected readonly canEdit = computed(
    () =>
      this.isSales &&
      (this.status() === 'NEW' || (this.status() === 'CONFIRMED' && this.undelivered())),
  );
  protected readonly canConfirm = computed(() => this.isSales && this.status() === 'NEW');
  /** Sales beyond the limits submits for approval instead of confirming (Management is never limited). */
  protected readonly mustSubmit = computed(() => {
    const o = this.order();
    return (
      !this.management &&
      o?.orderStatus === 'NEW' &&
      (this.forceSubmit() || beyondLimits(this.stock(), o.quantityLitres))
    );
  });
  protected readonly canWithdraw = computed(() => this.isSales && this.status() === 'AWAITING_APPROVAL');
  protected readonly canCancel = computed(
    () =>
      this.isSales &&
      (this.status() === 'NEW' ||
        this.status() === 'AWAITING_APPROVAL' ||
        (this.status() === 'CONFIRMED' && this.undelivered())),
  );
  protected readonly canDeliver = computed(
    () => this.isDelivery && this.status() === 'CONFIRMED' && this.undelivered(),
  );
  protected readonly canUndo = computed(
    () => this.management && this.status() === 'CONFIRMED' && !this.undelivered(),
  );
  protected readonly showPanel = computed(
    () => this.management && this.status() === 'AWAITING_APPROVAL',
  );
  protected readonly showInvoice = computed(() => this.canInvoice && this.status() !== 'CANCELLED');
  protected readonly hasActions = computed(
    () =>
      this.canEdit() ||
      this.canConfirm() ||
      this.canWithdraw() ||
      this.canCancel() ||
      this.canDeliver() ||
      this.canUndo(),
  );
  protected readonly reasons = computed(() =>
    (this.order()?.approvalReasons ?? []).map((r) => REASON_SENTENCES[r] ?? r),
  );

  protected readonly humanize = humanize;
  protected readonly litres = formatLitres;
  protected readonly peso = formatPeso;
  protected readonly price = formatPrice;
  protected readonly date = formatDate;
  protected readonly manila = formatManila;
  protected readonly terms = termsLabel;
  protected readonly describe = describeEntry;

  constructor() {
    this.loadOrder();
    this.loadHistory();
    this.loadStock();
  }

  protected confirm(): void {
    const o = this.order()!;
    this.actionError.set(null);
    if (this.mustSubmit()) {
      this.ask(
        {
          title: 'Submit for approval',
          message: `${limitReason(this.stock(), o.quantityLitres)}. Management will approve or return the order.`,
          confirmLabel: 'Submit for approval',
        },
        () => this.act(this.orders.submit(o.id, o.version)),
      );
    } else if (this.management) {
      this.dialog
        .open<ConfirmOrderDialogComponent, ConfirmOrderDialogData, OrderResponse | typeof STALE>(
          ConfirmOrderDialogComponent,
          { data: { order: o }, width: '560px' },
        )
        .afterClosed()
        .subscribe((saved) => {
          if (saved === STALE) {
            this.onStale();
          } else if (saved) {
            this.applied(saved);
          }
        });
    } else {
      this.busy.set(true);
      this.customers
        .quote(o.customerId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (q) => {
            this.busy.set(false);
            const total = formatPeso(totalOf(q.unitPrice, o.quantityLitres));
            this.ask(
              {
                title: 'Confirm order',
                message: `Confirm ${formatLitres(o.quantityLitres)} at ${formatPrice(q.unitPrice)} per litre, total ${total}?`,
                confirmLabel: 'Confirm',
              },
              () => this.act(this.orders.confirm(o.id, q.unitPrice, o.version)),
            );
          },
          error: (e: HttpErrorResponse) => {
            this.busy.set(false);
            this.showError(e);
          },
        });
    }
  }

  protected withdraw(): void {
    const o = this.order()!;
    this.ask(
      {
        title: 'Withdraw from approval',
        message: 'The order goes back to New.',
        confirmLabel: 'Withdraw',
      },
      () => this.act(this.orders.withdraw(o.id, o.version)),
    );
  }

  protected cancel(): void {
    const o = this.order()!;
    this.askReason(
      {
        title: 'Cancel order',
        confirmLabel: 'Cancel order',
        message: 'Stock held for this order is released.',
      },
      (reason) => this.act(this.orders.cancel(o.id, reason, o.version)),
    );
  }

  protected markDelivered(): void {
    const o = this.order()!;
    const onHand = this.stock()?.onHand;
    const warning =
      onHand !== undefined && onHand < o.quantityLitres
        ? ` Only ${formatLitres(onHand)} is on hand, so stock will go below zero.`
        : '';
    this.ask(
      {
        title: 'Mark delivered',
        message: `${o.orderNo}: ${formatLitres(o.quantityLitres)} delivered to the customer?${warning}`,
        confirmLabel: 'Mark delivered',
      },
      () => this.act(this.orders.deliver(o.id, o.version)),
    );
  }

  protected undoDelivered(): void {
    const o = this.order()!;
    this.askReason(
      {
        title: 'Undo delivered',
        confirmLabel: 'Undo delivered',
        message: 'The litres go back to stock and the due date is forgotten.',
      },
      (reason) => this.act(this.orders.undoDelivery(o.id, reason, o.version)),
    );
  }

  protected applied(saved: OrderResponse): void {
    this.order.set(saved);
    this.patchInvoice(saved);
    this.busy.set(false);
    this.forceSubmit.set(false);
    this.actionError.set(null);
    this.loadHistory();
    this.loadStock();
  }

  /** The panel or the Confirm dialog hit STALE_VERSION: show it here and reload, so the next try has the new version. */
  protected onStale(): void {
    this.actionError.set(
      'Someone else changed this order. It has been reloaded; check it and try again.',
    );
    this.loadOrder();
  }

  protected saveInvoice(): void {
    const o = this.order();
    if (!o || this.invoiceForm.invalid || this.busy()) {
      return;
    }
    const v = this.invoiceForm.getRawValue();
    this.invoiceError.set(null);
    this.busy.set(true);
    this.orders.setInvoice(o.id, v.invoiceNo.trim(), v.invoiceDate, o.version).subscribe({
      next: (saved) => this.applied(saved),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.invoiceError.set(this.messageOf(e));
        if ((e.error as Partial<Problem> | null)?.code === 'STALE_VERSION') {
          this.loadOrder();
        }
      },
    });
  }

  private ask(data: ConfirmDialogData, onYes: () => void): void {
    this.dialog
      .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
        data,
        width: '440px',
      })
      .afterClosed()
      .subscribe((yes) => {
        if (yes) {
          onYes();
        }
      });
  }

  private askReason(data: ReasonDialogData, onReason: (reason: string) => void): void {
    this.dialog
      .open<ReasonDialogComponent, ReasonDialogData, string>(ReasonDialogComponent, {
        data,
        width: '440px',
      })
      .afterClosed()
      .subscribe((reason) => {
        if (reason) {
          onReason(reason);
        }
      });
  }

  private act(call: Observable<OrderResponse>): void {
    this.actionError.set(null);
    this.busy.set(true);
    call.subscribe({
      next: (saved) => this.applied(saved),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(e);
      },
    });
  }

  private showError(e: HttpErrorResponse): void {
    const problem = e.error as Partial<Problem> | null;
    this.actionError.set(this.messageOf(e));
    switch (problem?.code) {
      case 'APPROVAL_REQUIRED':
        // Not the confirm button any more: it becomes Submit for approval.
        this.forceSubmit.set(true);
        this.loadStock();
        break;
      case 'STALE_VERSION':
        this.loadOrder();
        break;
    }
  }

  private messageOf(e: HttpErrorResponse): string {
    const problem = e.error as Partial<Problem> | null;
    return problem?.code === 'STALE_VERSION'
      ? 'Someone else changed this order. It has been reloaded; check it and try again.'
      : problem?.detail || 'The action failed. Please try again.';
  }

  private patchInvoice(o: OrderResponse): void {
    this.invoiceForm.patchValue({
      invoiceNo: o.invoiceNo ?? '',
      invoiceDate: o.invoiceDate ?? manilaToday(),
    });
  }

  private loadOrder(): void {
    this.orders
      .get(this.orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (o) => {
          this.order.set(o);
          this.patchInvoice(o);
        },
        error: (e: HttpErrorResponse) =>
          this.loadError.set(e.status === 404 ? 'Order not found.' : 'Could not load the order.'),
      });
  }

  private loadHistory(): void {
    this.orders
      .history(this.orderId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (h) => this.history.set(h), error: () => undefined }); // the interceptor has told the user
  }

  private loadStock(): void {
    this.stockApi
      .current()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (s) => this.stock.set(s), error: () => undefined });
  }
}
