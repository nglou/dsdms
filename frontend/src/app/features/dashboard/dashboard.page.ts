import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { formatLitres, formatManila, formatPrice } from '../../shared/format';
import { HintComponent } from '../../shared/hint.component';
import { Stage } from '../orders/stage';
import { DashboardApi } from './dashboard.api';

@Component({
  selector: 'app-dashboard-page',
  imports: [RouterLink, MatButtonModule, HintComponent],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  protected readonly isManagement = inject(AuthService).hasRole('MANAGEMENT');
  protected readonly data = toSignal(
    // The interceptor has already told the user; the page then simply shows no tiles.
    inject(DashboardApi)
      .get()
      .pipe(catchError(() => of(null))),
    { initialValue: null },
  );

  protected readonly price = formatPrice;
  protected readonly litres = formatLitres;
  protected readonly manila = formatManila;

  /** " (was ₱X/L)", or nothing when there was no earlier average. */
  protected was(before: number | null): string {
    return before === null ? '' : ` (was ₱${formatPrice(before)}/L)`;
  }

  protected stage(s: Stage): { stage: Stage } {
    return { stage: s };
  }
}
