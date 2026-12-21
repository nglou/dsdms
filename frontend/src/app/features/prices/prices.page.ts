import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, map, merge, startWith, switchMap, forkJoin } from 'rxjs';
import { errorDetail } from '../../core/problem';
import { AuthService } from '../../core/auth.service';
import { ConfirmDialogComponent } from '../../shared/confirm-dialog.component';
import { addDays, daysBetween, formatPrice, manilaToday } from '../../shared/format';
import { HintComponent } from '../../shared/hint.component';
import { ManilaDatePipe } from '../../shared/manila-date.pipe';
import { CostPanelComponent } from './cost-panel.component';
import { PriceChangeDialogComponent } from './price-change-dialog.component';
import { PriceResponse, PricesApi } from './prices.api';
import { MAX_DATE, MIN_DATE } from '../../shared/iso-date-adapter';

const MAX_DAYS = 92;

@Component({
  selector: 'app-prices-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatChipsModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    HintComponent,
    CostPanelComponent,
    ManilaDatePipe,
  ],
  templateUrl: './prices.page.html',
  styleUrl: './prices.page.scss',
})
export class PricesPage {
  protected readonly minDate = MIN_DATE;
  protected readonly maxDate = MAX_DATE;

  private readonly api = inject(PricesApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();
  private readonly costPanel = viewChild(CostPanelComponent);
  private readonly today = manilaToday();

  protected readonly canEdit = inject(AuthService).hasRole('MANAGEMENT');
  protected readonly fmt = formatPrice;
  protected readonly columns = ['effectiveFrom', 'basePrice', 'notes', 'createdByName'];

  protected readonly from = new FormControl<string | null>(addDays(this.today, -29));
  protected readonly to = new FormControl<string | null>(this.today);
  private range = { from: addDays(this.today, -29), to: this.today };
  private readonly typed = toSignal(
    merge(this.from.valueChanges, this.to.valueChanges).pipe(
      map(() => ({ from: this.from.value, to: this.to.value })),
    ),
    { initialValue: { from: this.from.value, to: this.to.value } },
  );

  protected readonly current = signal<PriceResponse | null>(null);
  protected readonly loaded = signal(false);
  protected readonly scheduled = signal<PriceResponse[]>([]);
  protected readonly changes = signal<PriceResponse[]>([]);

  protected readonly rangeError = computed(() => {
    const { from, to } = this.typed();
    if (this.from.hasError('matDatepickerParse') || this.to.hasError('matDatepickerParse')) {
      // The field already shows its own error; an empty message keeps Apply disabled without a second one.
      return '';
    }
    if (!from || !to) {
      return 'Choose both dates.';
    }
    const days = daysBetween(from, to);
    if (days < 0) {
      return 'From must not be after To.';
    }
    return days + 1 > MAX_DAYS ? `Choose a period of at most ${MAX_DAYS} days.` : null;
  });

  constructor() {
    this.reload$
      .pipe(
        startWith(null),
        switchMap(() =>
          forkJoin({
            current: this.api.current(),
            scheduled: this.api.scheduled(),
            changes: this.api.list(this.range.from, this.range.to),
          }).pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((r) => {
        this.current.set(r.current);
        this.scheduled.set(r.scheduled);
        // The API answers oldest first; show newest first.
        this.changes.set([...r.changes].reverse());
        this.loaded.set(true);
      });
  }

  protected apply(): void {
    if (this.rangeError() === null) {
      this.range = { from: this.from.value!, to: this.to.value! };
      this.reload$.next();
    }
  }

  protected change(): void {
    this.open(PriceChangeDialogComponent, {});
  }

  protected edit(price: PriceResponse): void {
    this.open(PriceChangeDialogComponent, { price });
  }

  protected remove(price: PriceResponse): void {
    this.dialog
      .open<ConfirmDialogComponent, object, boolean>(ConfirmDialogComponent, {
        data: {
          title: 'Delete scheduled change',
          message: 'Delete this scheduled price change? The price in force will not change.',
          confirmLabel: 'Delete',
        },
        width: '440px',
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) {
          this.api.delete(price.id, price.version).subscribe({
            next: () => {
              this.snackBar.open('Scheduled change deleted.', 'Dismiss', { duration: 4000 });
              this.reload$.next();
            },
            error: (e: HttpErrorResponse) => {
              // These codes are inline-only in the interceptor, so tell the user here.
              this.snackBar.open(
                errorDetail(e, 'Could not delete the change. Please try again.'),
                'Dismiss',
                { duration: 6000 },
              );
              this.reload$.next();
            },
          });
        }
      });
  }

  private open(component: typeof PriceChangeDialogComponent, data: object): void {
    this.dialog
      .open<PriceChangeDialogComponent, object, string>(component, { data, width: '440px' })
      .afterClosed()
      .subscribe((message) => {
        if (message) {
          this.snackBar.open(message, 'Dismiss', { duration: 4000 });
          this.reload$.next();
          // An effective-now change closes the open review on the server.
          this.costPanel()?.reload();
        }
      });
  }
}
