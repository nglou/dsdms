import { TestBed, ComponentFixture } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { ResetPasswordDialogComponent } from './reset-password-dialog.component';
import { UsersApi, UserResponse } from './users.api';
import { problem } from '../../../testing/fixtures';

const target = { id: 5, username: 'ann', fullName: 'Ann Reyes' } as UserResponse;

describe('ResetPasswordDialogComponent', () => {
  const resetPassword = vi.fn();
  const close = vi.fn();
  let fixture: ComponentFixture<ResetPasswordDialogComponent>;

  beforeEach(async () => {
    resetPassword.mockReset();
    close.mockReset();
    TestBed.configureTestingModule({
      imports: [ResetPasswordDialogComponent],
      providers: [
        { provide: UsersApi, useValue: { resetPassword } },
        { provide: MatDialogRef, useValue: { close } },
        { provide: MAT_DIALOG_DATA, useValue: { user: target } },
      ],
    });
    fixture = TestBed.createComponent(ResetPasswordDialogComponent);
    await fixture.whenStable();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const submit = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function fill(a: string, b: string) {
    for (const [name, value] of [
      ['newPassword', a],
      ['confirmPassword', b],
    ]) {
      const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  it('disables submit when too short or not matching', async () => {
    await fill('short', 'short');
    expect(submit().disabled).toBe(true);
    await fill('Diesel-Truck-42', 'Diesel-Truck-43');
    expect(submit().disabled).toBe(true);
  });

  it('resets and closes with the next-login message', async () => {
    resetPassword.mockReturnValue(of(undefined));
    await fill('Diesel-Truck-42', 'Diesel-Truck-42');
    expect(submit().disabled).toBe(false);
    submit().click();
    await fixture.whenStable();
    expect(resetPassword).toHaveBeenCalledWith(5, 'Diesel-Truck-42');
    expect(close).toHaveBeenCalledWith('Password reset. The user must change it at next login.');
  });

  it('shows WEAK_PASSWORD inline', async () => {
    resetPassword.mockReturnValue(problem(400, 'WEAK_PASSWORD', 'That password is too common.'));
    await fill('Password1234', 'Password1234');
    submit().click();
    await fixture.whenStable();
    expect(el().textContent).toContain('That password is too common.');
    expect(close).not.toHaveBeenCalled();
  });

  it('toggles each password field independently without submitting', async () => {
    await fill('Diesel-Truck-42', 'Diesel-Truck-42');
    const a = el().querySelector<HTMLInputElement>('input[name=newPassword]')!;
    const b = el().querySelector<HTMLInputElement>('input[name=confirmPassword]')!;
    const toggles = el().querySelectorAll<HTMLButtonElement>('app-password-toggle button');
    expect(toggles.length).toBe(2);
    toggles[0].click();
    await fixture.whenStable();
    expect(a.type).toBe('text');
    expect(b.type).toBe('password');
    expect(a.value).toBe('Diesel-Truck-42');
    expect(submit().disabled).toBe(false);
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it('gives the new password field a dynamic subscript so its hint cannot overlap', () => {
    expect(
      el()
        .querySelector('mat-form-field:has(input[name=newPassword])')!
        .querySelector('.mat-mdc-form-field-subscript-dynamic-size'),
    ).not.toBeNull();
  });
});
