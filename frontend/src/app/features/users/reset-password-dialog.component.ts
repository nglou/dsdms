import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Problem } from '../../core/models';
import { UserResponse, UsersApi } from './users.api';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  return group.get('newPassword')?.value === group.get('confirmPassword')?.value
    ? null
    : { mismatch: true };
}

@Component({
  selector: 'app-reset-password-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  templateUrl: './reset-password-dialog.component.html',
  styles: `
    .dialog-form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-top: 8px;
    }
    .error {
      margin: 0;
      color: var(--mat-sys-error);
    }
  `,
})
export class ResetPasswordDialogComponent {
  private readonly api = inject(UsersApi);
  private readonly ref = inject<MatDialogRef<ResetPasswordDialogComponent, string>>(MatDialogRef);
  protected readonly user = inject<{ user: UserResponse }>(MAT_DIALOG_DATA).user;

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      return;
    }
    this.formError.set(null);
    this.busy.set(true);
    this.api.resetPassword(this.user.id, this.form.getRawValue().newPassword).subscribe({
      next: () => this.ref.close('Password reset. The user must change it at next login.'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        const problem = e.error as Partial<Problem> | null;
        const detail = problem?.detail || 'Could not reset the password. Please try again.';
        if (problem?.code === 'WEAK_PASSWORD') {
          this.form.controls.newPassword.setErrors({ server: detail });
          this.form.controls.newPassword.markAsTouched();
        } else {
          this.formError.set(detail);
        }
      },
    });
  }
}
