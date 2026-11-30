import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, merge, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Page } from '../../core/models';
import { formatLitres, formatPrice } from '../../shared/format';
import { LitresPipe } from '../../shared/litres.pipe';
import { ManilaDatePipe } from '../../shared/manila-date.pipe';
import { PesoPipe } from '../../shared/peso.pipe';
import { AdjustDialogComponent } from './adjust-dialog.component';
import { CostResetDialogComponent } from './cost-reset-dialog.component';
import { ReceiveDialogComponent } from './receive-dialog.component';
import {
  MOVEMENT_TYPES,
  MovementResponse,
  MovementType,
  StockApi,
  StockResponse,
  VerifyResponse,
} from './stock.api';

const PAGE_SIZE = 50;

/** `+20,000`, `-150`, `0`. */
function signed(v: number): string {
  return v > 0
    ? `+${new Intl.NumberFormat('en-PH').format(v)}`
    : new Intl.NumberFormat('en-PH').format(v);
}

@Component({
  selector: 'app-inventory-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    LitresPipe,
    ManilaDatePipe,
    PesoPipe,
  ],
  templateUrl: './inventory.page.html',
  styleUrl: './inventory.page.scss',
})
export class InventoryPage {
  private readonly api = inject(StockApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly stockReload$ = new Subject<void>();
  private readonly logReload$ = new Subject<void>();

  private readonly auth = inject(AuthService);
  protected readonly canReceive = this.auth.hasRole('INVENTORY');
  protected readonly isManagement = this.auth.hasRole('MANAGEMENT');

  protected readonly fmtPrice = formatPrice;
  protected readonly fmtLitres = formatLitres;
  protected readonly signed = signed;
  protected readonly types = MOVEMENT_TYPES;

  protected readonly typeFilter = new FormControl<MovementType | ''>('', { nonNullable: true });
  protected readonly from = new FormControl('', { nonNullable: true });
  protected readonly to = new FormControl('', { nonNullable: true });
  protected readonly pageIndex = signal(0);

  protected readonly stock = signal<StockResponse | null>(null);
  protected readonly log = signal<Page<MovementResponse> | null>(null);
  protected readonly verified = signal<VerifyResponse | null>(null);

  private readonly filters = signal({ from: '', to: '' });
  protected readonly rangeError = computed(() => {
    const { from, to } = this.filters();
    return from && to && from > to ? 'From must not be after To.' : null;
  });

  /** Cost columns appear only when the response carries them. */
  protected readonly showCosts = computed(
    () =>
      this.log()?.content.some((m) => m.purchasePrice !== null && m.purchasePrice !== undefined) ??
      false,
  );
  protected readonly columns = computed(() => [
    'createdAt',
    'type',
    'onHandDelta',
    'committedDelta',
    'onHandAfter',
    'detail',
    ...(this.showCosts() ? ['purchasePrice', 'pickupCost', 'landedCost'] : []),
    ...(this.isManagement ? ['avgCostAfter'] : []),
    'createdByName',
  ]);

  constructor() {
    const destroy = inject(DestroyRef);
    merge(this.from.valueChanges, this.to.valueChanges)
      .pipe(takeUntilDestroyed(destroy))
      .subscribe(() => {
        this.filters.set({ from: this.from.value, to: this.to.value });
        this.firstPage();
      });
    this.typeFilter.valueChanges
      .pipe(takeUntilDestroyed(destroy))
      .subscribe(() => this.firstPage());

    this.stockReload$
      .pipe(
        startWith(null),
        switchMap(() => this.api.current().pipe(catchError(() => EMPTY))),
        takeUntilDestroyed(destroy),
      )
      .subscribe((s) => this.stock.set(s));

    this.logReload$
      .pipe(
        startWith(null),
        switchMap(() => {
          if (this.rangeError()) {
            return EMPTY;
          }
          return this.api
            .movements({
              types: this.typeFilter.value ? [this.typeFilter.value] : undefined,
              from: this.from.value || undefined,
              to: this.to.value || undefined,
              page: this.pageIndex(),
              size: PAGE_SIZE,
            })
            .pipe(catchError(() => EMPTY));
        }),
        takeUntilDestroyed(destroy),
      )
      .subscribe((p) => this.log.set(p));
  }

  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.log()?.totalElements ?? 0) / PAGE_SIZE)),
  );

  protected go(step: number): void {
    this.pageIndex.update((i) => Math.max(0, i + step));
    this.logReload$.next();
  }

  protected receive(): void {
    this.open(ReceiveDialogComponent);
  }

  protected adjust(): void {
    this.open(AdjustDialogComponent);
  }

  protected resetCost(): void {
    this.open(CostResetDialogComponent);
  }

  protected check(): void {
    this.api.verify().subscribe((v) => this.verified.set(v));
  }

  protected typeLabel(t: MovementType): string {
    return t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ');
  }

  private firstPage(): void {
    this.pageIndex.set(0);
    this.logReload$.next();
  }

  private open(component: new (...args: never[]) => unknown): void {
    this.dialog
      .open<unknown, object, string>(component, { data: {}, width: '480px' })
      .afterClosed()
      .subscribe((message) => {
        if (message) {
          this.snackBar.open(message, 'Dismiss', { duration: 4000 });
          this.verified.set(null);
          this.stockReload$.next();
          this.logReload$.next();
        }
      });
  }
}
