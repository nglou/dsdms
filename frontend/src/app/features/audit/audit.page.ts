import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { EMPTY, Subject, catchError, debounceTime, merge, startWith, switchMap } from 'rxjs';
import { Page } from '../../core/models';
import { HintComponent } from '../../shared/hint.component';
import { ManilaDatePipe } from '../../shared/manila-date.pipe';
import { AUDIT_ENTITY_TYPES, AuditApi, AuditEntry } from './audit.api';
import { MAX_DATE, MIN_DATE } from '../../shared/iso-date-adapter';

const PAGE_SIZE = 50;

export interface DiffRow {
  field: string;
  before: string;
  after: string;
  kind: 'same' | 'changed' | 'added' | 'removed';
}

const show = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** Compares the top-level fields of the two snapshots; nested values are compared and shown as JSON text. */
export function diffFields(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): DiffRow[] {
  const b = before ?? {};
  const a = after ?? {};
  const fields = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return fields.map((field): DiffRow => {
    const inBefore = field in b;
    const inAfter = field in a;
    const bs = inBefore ? show(b[field]) : '';
    const as = inAfter ? show(a[field]) : '';
    const kind = !inBefore ? 'added' : !inAfter ? 'removed' : bs === as ? 'same' : 'changed';
    return { field, before: bs, after: as, kind };
  });
}

@Component({
  selector: 'app-audit-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    HintComponent,
    ManilaDatePipe,
  ],
  templateUrl: './audit.page.html',
  styleUrl: './audit.page.scss',
})
export class AuditPage {
  protected readonly minDate = MIN_DATE;
  protected readonly maxDate = MAX_DATE;

  private readonly api = inject(AuditApi);

  protected readonly types = AUDIT_ENTITY_TYPES;
  protected readonly entityType = new FormControl('', { nonNullable: true });
  protected readonly entityId = new FormControl('', { nonNullable: true });
  protected readonly from = new FormControl<string | null>(null);
  protected readonly to = new FormControl<string | null>(null);
  protected readonly pageIndex = signal(0);
  protected readonly result = signal<Page<AuditEntry> | null>(null);
  protected readonly expanded = signal<number | null>(null);

  private readonly filters = signal<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  protected readonly rangeError = computed(() => {
    const { from, to } = this.filters();
    return from && to && from > to ? 'From must not be after To.' : null;
  });
  protected readonly pageCount = computed(() =>
    Math.max(1, Math.ceil((this.result()?.totalElements ?? 0) / PAGE_SIZE)),
  );
  protected readonly diff = computed(() => {
    const open = this.result()?.content.find((e) => e.id === this.expanded());
    return open ? diffFields(open.before, open.after) : [];
  });

  private readonly reload = new Subject<void>();

  constructor() {
    const destroy = inject(DestroyRef);
    merge(
      this.entityType.valueChanges,
      this.entityId.valueChanges.pipe(debounceTime(300)),
      this.from.valueChanges,
      this.to.valueChanges,
    )
      .pipe(takeUntilDestroyed(destroy))
      .subscribe(() => {
        if (this.unreadableDate()) {
          return;
        }
        this.filters.set({ from: this.from.value, to: this.to.value });
        this.pageIndex.set(0);
        this.reload.next();
      });

    this.reload
      .pipe(
        startWith(undefined),
        switchMap(() => {
          if (this.rangeError() || this.unreadableDate()) {
            return EMPTY;
          }
          // A number input yields a number once typed, so go through String.
          const raw = String(this.entityId.value ?? '').trim();
          const id = Number(raw);
          return (
            this.api
              .search({
                entityType: this.entityType.value || undefined,
                entityId: raw && id > 0 ? id : undefined,
                from: this.from.value || undefined,
                to: this.to.value || undefined,
                page: this.pageIndex(),
                size: PAGE_SIZE,
              })
              // The interceptor has already told the user; keep the stream alive for the next change.
              .pipe(catchError(() => EMPTY))
          );
        }),
        takeUntilDestroyed(destroy),
      )
      .subscribe((page) => {
        this.expanded.set(null);
        this.result.set(page);
      });
  }

  /** A typed date that cannot be read: keep the previous results until it is fixed or cleared. */
  private unreadableDate(): boolean {
    return this.from.hasError('matDatepickerParse') || this.to.hasError('matDatepickerParse');
  }

  protected toggle(entry: AuditEntry): void {
    this.expanded.update((id) => (id === entry.id ? null : entry.id));
  }

  protected go(step: number): void {
    this.pageIndex.update((i) => Math.max(0, i + step));
    this.reload.next();
  }
}
