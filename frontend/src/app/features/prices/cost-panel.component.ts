import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, forkJoin, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Problem } from '../../core/models';
import { formatLitres, formatManila, formatPrice } from '../../shared/format';
import { HintComponent } from '../../shared/hint.component';
import { ManilaDatePipe } from '../../shared/manila-date.pipe';
import { MovementResponse, StockApi, StockResponse } from '../inventory/stock.api';
import { PriceReviewResponse, PricesApi, Tolerance } from './prices.api';

const MAX_TOLERANCE = 1_000_000;

/** Management-only cost, margin, price review and oversell tolerance for the price screen (S4). */
@Component({
  selector: 'app-cost-panel',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    HintComponent,
    ManilaDatePipe,
  ],
  templateUrl: './cost-panel.component.html',
  styleUrl: './cost-panel.component.scss',
})
export class CostPanelComponent {
  private readonly prices = inject(PricesApi);
  private readonly stockApi = inject(StockApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload$ = new Subject<void>();

  /** The base price in force, from the page. */
  readonly basePrice = input<number | null>(null);

  protected readonly manager = inject(AuthService).hasRole('MANAGEMENT');
  protected readonly price = formatPrice;
  protected readonly litres = formatLitres;
  protected readonly manila = formatManila;
  protected readonly columns = ['createdAt', 'type', 'litres', 'landedCost', 'avgCostAfter', 'note', 'by'];

  protected readonly review = signal<PriceReviewResponse | null>(null);
  protected readonly stock = signal<StockResponse | null>(null);
  protected readonly history = signal<MovementResponse[]>([]);
  protected readonly loaded = signal(false);
  protected readonly keeping = signal(false);
  protected readonly keepError = signal<string | null>(null);

  private version = 0;
  protected readonly tolerance = new FormControl<number | null>(0, {
    validators: [Validators.required, Validators.min(0), Validators.max(MAX_TOLERANCE), Validators.pattern(/^\d+$/)],
  });
  protected readonly saving = signal(false);
  protected readonly toleranceMessage = signal<string | null>(null);
  protected readonly toleranceError = signal<string | null>(null);

  /** Base price minus average cost, to 4 dp; null when either is missing. */
  protected readonly margin = computed(() => {
    const base = this.basePrice();
    const avg = this.stock()?.avgCost;
    if (base === null || base === undefined || avg === null || avg === undefined) {
      return null;
    }
    return (Math.round(base * 10_000) - Math.round(avg * 10_000)) / 10_000;
  });

  constructor() {
    if (!this.manager) {
      return;
    }
    this.reload$
      .pipe(
        startWith(null),
        switchMap(() =>
          forkJoin({
            review: this.prices.review(),
            stock: this.stockApi.current(),
            history: this.stockApi.movements({
              types: ['RECEIPT', 'COST_RESET'],
              page: 0,
              size: 50,
            }),
          }).pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((r) => {
        this.review.set(r.review);
        this.stock.set(r.stock);
        this.history.set(r.history.content);
        this.loaded.set(true);
      });
    this.loadTolerance();
  }

  /** Reloads the review, stock and history; the page calls this after an effective-now price change. */
  reload(): void {
    if (this.manager) {
      this.reload$.next();
    }
  }

  protected keep(): void {
    this.keeping.set(true);
    this.keepError.set(null);
    this.prices.keep().subscribe({
      next: () => {
        this.keeping.set(false);
        this.reload$.next();
      },
      error: (e: HttpErrorResponse) => {
        this.keeping.set(false);
        const code = (e.error as Partial<Problem> | null)?.code;
        if (code === 'NO_PRICE_REVIEW') {
          this.keepError.set('This price review is no longer open.');
        } else if (code === 'NO_BASE_PRICE') {
          this.keepError.set('Set a base price first.');
        } else {
          this.keepError.set('Could not keep the price. Please try again.');
        }
        this.reload$.next();
      },
    });
  }

  protected saveTolerance(): void {
    const litres = this.tolerance.value;
    if (this.tolerance.invalid || litres === null) {
      this.tolerance.markAsTouched();
      return;
    }
    this.saving.set(true);
    this.toleranceMessage.set(null);
    this.toleranceError.set(null);
    this.prices.setTolerance(litres, this.version).subscribe({
      next: (t) => {
        this.saving.set(false);
        this.version = t.version;
        this.toleranceMessage.set('Saved.');
      },
      error: (e: HttpErrorResponse) => {
        this.saving.set(false);
        const problem = e.error as Partial<Problem> | null;
        if (problem?.code === 'STALE_VERSION') {
          this.toleranceError.set('Someone else changed this setting. The current value is shown; try again.');
          this.loadTolerance();
        } else {
          this.toleranceError.set(problem?.detail || 'Could not save the setting. Please try again.');
        }
      },
    });
  }

  protected typeLabel(m: MovementResponse): string {
    return m.type === 'RECEIPT' ? 'Receipt' : 'Cost reset';
  }

  private loadTolerance(): void {
    this.prices
      .tolerance()
      .pipe(
        catchError(() => EMPTY),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((t: Tolerance) => {
        this.version = t.version;
        this.tolerance.setValue(t.litres);
      });
  }
}
