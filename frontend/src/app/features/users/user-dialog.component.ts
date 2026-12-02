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
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { problemOf } from '../../core/problem';
import { Problem, Role } from '../../core/models';
import { UserResponse, UsersApi } from './users.api';

export interface UserDialogData {
  /** Present when editing; absent when creating. */
  user?: UserResponse;
}

export const ROLES: Role[] = ['SALES', 'DELIVERY', 'PAYMENTS', 'INVENTORY', 'MANAGEMENT'];

function atLeastOneRole(group: AbstractControl): ValidationErrors | null {
  return Object.values((group as { value: Record<string, boolean> }).value).some(Boolean)
    ? null
    : { noRole: true };
}

@Component({
  selector: 'app-user-dialog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  templateUrl: './user-dialog.component.html',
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
    .roles {
      display: flex;
      flex-direction: column;
      margin: 0 0 8px;
      border: 0;
      padding: 0;
    }
  `,
})
export class UserDialogComponent {
  private readonly api = inject(UsersApi);
  private readonly ref = inject<MatDialogRef<UserDialogComponent, string>>(MatDialogRef);
  private readonly user = inject<UserDialogData>(MAT_DIALOG_DATA).user;

  protected readonly roles = ROLES;
  protected readonly editing = this.user !== undefined;
  protected readonly form = this.buildForm();
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);

  private buildForm() {
    const fb = inject(FormBuilder).nonNullable;
    const form = fb.group({
      username: [this.user?.username ?? '', Validators.required],
      fullName: [this.user?.fullName ?? '', Validators.required],
      initialPassword: ['', [Validators.required, Validators.minLength(8)]],
      roles: fb.group(
        Object.fromEntries(ROLES.map((r) => [r, this.user?.roles.includes(r) ?? false])),
        { validators: atLeastOneRole },
      ),
      active: [this.user?.active ?? true],
    });
    if (this.editing) {
      form.controls.initialPassword.disable();
    }
    return form;
  }

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      return;
    }
    const v = this.form.getRawValue();
    const roles = ROLES.filter((r) => v.roles[r]);
    this.formError.set(null);
    this.busy.set(true);
    const request = this.user
      ? this.api.update(this.user.id, {
          fullName: v.fullName,
          roles,
          active: v.active,
          version: this.user.version,
        })
      : this.api.create({
          username: v.username,
          fullName: v.fullName,
          roles,
          initialPassword: v.initialPassword,
        });
    request.subscribe({
      next: () => this.ref.close(this.user ? 'User updated.' : 'User created.'),
      error: (e: HttpErrorResponse) => {
        this.busy.set(false);
        this.showError(problemOf(e));
      },
    });
  }

  private showError(problem: Partial<Problem> | null): void {
    const detail = problem?.detail || 'Could not save the user. Please try again.';
    switch (problem?.code) {
      case 'USERNAME_TAKEN':
      case 'INVALID_USERNAME':
        this.form.controls.username.setErrors({ server: detail });
        this.form.controls.username.markAsTouched();
        break;
      case 'LAST_MANAGER':
        this.formError.set('At least one active Management user must remain.');
        break;
      case 'STALE_VERSION':
        this.formError.set('Someone else changed this user. Reload and try again.');
        break;
      default:
        this.formError.set(detail);
    }
  }
}
