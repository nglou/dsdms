import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, debounceTime, merge, startWith, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Page } from '../../core/models';
import { formatPeso } from '../../shared/format';
import { OrderSummary, OrdersApi } from './orders.api';
import { STAGE_FILTER_OPTIONS, STAGE_LABELS, Stage } from './stage';

/** `27 Nov 2026` from a `yyyy-MM-dd` date; no time zone involved. */
function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${date}T00:00:00Z`));
}

@Component({
  selector: 'app-orders-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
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
  private readonly api = inject(OrdersApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly canCreate = inject(AuthService).hasRole('SALES', 'MANAGEMENT');
  protected readonly columns = ['orderNo', 'customer', 'litres', 'date', 'stage', 'balance'];
  protected readonly stageOptions = STAGE_FILTER_OPTIONS;
  protected readonly stageLabels = STAGE_LABELS;
  protected readonly stageLabel = (s: Stage): string => STAGE_LABELS[s];
  protected readonly stage = new FormControl<Stage | ''>(this.initialStage(), { nonNullable: true });
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly from = new FormControl('', { nonNullable: true });
  protected readonly to = new FormControl('', { nonNullable: true });
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(50);
  protected readonly result = signal<Page<OrderSummary> | null>(null);

  protected readonly peso = formatPeso;
  protected readonly date = formatDate;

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
        this.pageIndex.set(0);
        this.reload.next();
      });

    this.reload
      .pipe(
        startWith(undefined),
        switchMap(() =>
          this.api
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
