import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, debounceTime, merge, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Page } from '../../core/models';
import { formatDate, formatInt, formatPeso } from '../../shared/format';
import { OrderSummary, OrdersApi } from './orders.api';
import { STAGE_FILTER_OPTIONS, STAGE_LABELS, Stage } from './stage';
import { MAX_DATE, MIN_DATE } from '../../shared/iso-date-adapter';

@Component({
  selector: 'app-orders-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './orders.page.html',
  styleUrl: './orders.page.scss',
})
export class OrdersPage {
  protected readonly minDate = MIN_DATE;
  protected readonly maxDate = MAX_DATE;

  private readonly api = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canCreate = inject(AuthService).hasRole('SALES', 'MANAGEMENT');
  protected readonly columns = ['orderNo', 'customer', 'litres', 'date', 'stage', 'balance'];
  protected readonly stageOptions = STAGE_FILTER_OPTIONS;
  protected readonly stageLabel = (s: Stage): string => STAGE_LABELS[s];
  protected readonly stage = new FormControl<Stage | ''>(this.initialStage(), {
    nonNullable: true,
  });
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly from = new FormControl<string | null>(null);
  protected readonly to = new FormControl<string | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(50);
  protected readonly result = signal<Page<OrderSummary> | null>(null);

  protected readonly peso = formatPeso;
  protected readonly date = formatDate;
  protected readonly int = formatInt;

  private readonly reload = new Subject<void>();

  constructor() {
    merge(
      this.search.valueChanges.pipe(debounceTime(300)),
      this.stage.valueChanges,
      this.from.valueChanges,
      this.to.valueChanges,
    )
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => {
        if (this.unreadableDate()) {
          return;
        }
        this.pageIndex.set(0);
        this.reload.next();
      });

    this.reload
      .pipe(
        startWith(undefined),
        switchMap(() =>
          this.unreadableDate()
            ? EMPTY
            : this.api
                .list({
                  stage: this.stage.value || undefined,
                  q: this.search.value.trim() || undefined,
                  from: this.from.value || undefined,
                  to: this.to.value || undefined,
                  page: this.pageIndex(),
                  size: this.pageSize(),
                })
                // The interceptor has already told the user; keep the stream alive for the next change.
                .pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => this.result.set(page));
  }

  /** The `stage` query param preselects the filter (dashboard links); unknown values are ignored. */
  private initialStage(): Stage | '' {
    const wanted = this.route.snapshot.queryParamMap.get('stage');
    return STAGE_FILTER_OPTIONS.find((s) => s === wanted) ?? '';
  }

  /** A typed date that cannot be read: keep the previous results until it is fixed or cleared. */
  private unreadableDate(): boolean {
    return this.from.hasError('matDatepickerParse') || this.to.hasError('matDatepickerParse');
  }

  protected paged(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.reload.next();
  }

  protected open(order: OrderSummary): void {
    void this.router.navigate(['/orders', order.id]);
  }

  protected create(): void {
    void this.router.navigate(['/orders/new']);
  }
}
