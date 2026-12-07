import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { PasswordToggleComponent } from '../../shared/password-toggle.component';
import { AuthService } from '../../core/auth.service';
import { problemOf } from '../../core/problem';
import { finalize } from 'rxjs';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  return group.get('newPassword')?.value === group.get('confirmPassword')?.value
    ? null
    : { mismatch: true };
}

@Component({
  selector: 'app-change-password-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    PasswordToggleComponent,
  ],
  templateUrl: './change-password.page.html',
  styleUrl: './change-password.page.scss',
})
export class ChangePasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );
  protected readonly mustChange = computed(() => this.auth.me()?.mustChangePassword ?? false);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      return;
    }
    const { currentPassword, newPassword } = this.form.getRawValue();
    this.formError.set(null);
    this.busy.set(true);
    this.auth.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.busy.set(false);
        void this.router.navigateByUrl('/');
      },
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const problem = problemOf(e);
        const detail = problem?.detail || 'Could not change the password. Please try again.';
        if (problem?.code === 'WEAK_PASSWORD') {
          this.showOn(this.form.controls.newPassword, detail);
        } else if (problem?.code === 'BAD_CURRENT_PASSWORD') {
          this.showOn(this.form.controls.currentPassword, detail);
        } else if (e.status !== 401) {
          this.formError.set(detail);
        }
      },
    });
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/');
  }

  /** The way out for someone who cannot (or should not) finish the change: end the session. */
  protected signOut(): void {
    this.auth
      .logout()
      .pipe(
        finalize(() => {
          this.auth.clear();
          void this.router.navigateByUrl('/login');
        }),
      )
      .subscribe({ error: () => undefined });
  }

  /** Marks the control invalid with the server's message until the user edits it. */
  private showOn(control: AbstractControl, detail: string): void {
    control.setErrors({ server: detail });
    control.markAsTouched();
  }
}
