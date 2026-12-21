import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ComponentType } from '@angular/cdk/portal';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTableModule } from '@angular/material/table';
import { EMPTY, Subject, catchError, debounceTime, merge, startWith, switchMap } from 'rxjs';
import { Page } from '../../core/models';
import { ManilaDatePipe } from '../../shared/manila-date.pipe';
import { ResetPasswordDialogComponent } from './reset-password-dialog.component';
import { UserDialogComponent } from './user-dialog.component';
import { UserResponse, UsersApi } from './users.api';

@Component({
  selector: 'app-users-page',
  imports: [
    ManilaDatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    MatTableModule,
  ],
  templateUrl: './users.page.html',
  styleUrl: './users.page.scss',
})
export class UsersPage {
  private readonly api = inject(UsersApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly reload$ = new Subject<void>();

  protected readonly columns = ['username', 'fullName', 'roles', 'active', 'lastLogin', 'actions'];
  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly activeOnly = new FormControl(true, { nonNullable: true });
  protected readonly result = signal<Page<UserResponse> | null>(null);

  constructor() {
    merge(
      this.search.valueChanges.pipe(debounceTime(300)),
      this.activeOnly.valueChanges,
      this.reload$,
    )
      .pipe(
        startWith(null),
        switchMap(() =>
          this.api
            .list(this.search.value.trim() || undefined, this.activeOnly.value || undefined)
            .pipe(
              // The interceptor has already told the user; keep the stream alive for the next change.
              catchError(() => EMPTY),
            ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((page) => this.result.set(page));
  }

  protected create(): void {
    this.open(UserDialogComponent, {});
  }

  protected edit(user: UserResponse): void {
    this.open(UserDialogComponent, { user });
  }

  protected resetPassword(user: UserResponse): void {
    this.open(ResetPasswordDialogComponent, { user });
  }

  private open<T>(component: ComponentType<T>, data: object): void {
    this.dialog
      .open<T, object, string>(component, { data, width: '440px' })
      .afterClosed()
      .subscribe((message) => {
        if (message) {
          this.snackBar.open(message, 'Dismiss', { duration: 4000 });
          this.reload$.next();
        }
      });
  }
}
