import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize, map } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { VERSION } from '../../environments/version';
import { visibleMenu } from './menu';

@Component({
  selector: 'app-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatMenuModule,
    MatDividerModule,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly me = this.auth.me;
  protected readonly menu = computed(() => {
    const me = this.me();
    return me ? visibleMenu(me) : [];
  });
  private readonly breakpoints = inject(BreakpointObserver);
  protected readonly narrow = toSignal(
    this.breakpoints.observe('(max-width: 1023.98px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  // Phone widths: the top bar folds the user name and its buttons into an account menu.
  protected readonly phone = toSignal(
    this.breakpoints.observe(Breakpoints.XSmall).pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly version = VERSION;

  protected changePassword(): void {
    void this.router.navigateByUrl('/change-password');
  }

  protected logout(): void {
    // The session may already be gone, so go to the login page either way, and never keep showing the
    // app to the next person on a shared PC.
    this.auth
      .logout()
      .pipe(
        finalize(() => {
          this.auth.clear();
          void this.router.navigateByUrl('/login');
        }),
      )
      .subscribe({
        error: () =>
          this.snackBar.open(
            'Could not sign out on the server. Close the browser to be safe.',
            'Dismiss',
            {
              duration: 10000,
            },
          ),
      });
  }
}
