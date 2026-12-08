import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ChangePasswordPage } from './change-password.page';
import { AuthService } from '../../core/auth.service';
import { Me } from '../../core/models';
import { problem } from '../../../testing/fixtures';

describe('ChangePasswordPage', () => {
  const changePassword = vi.fn();
  const logout = vi.fn();
  const clear = vi.fn();
  const me = signal<Me | null>(null);
  const navigateByUrl = vi.fn();
  let fixture: ComponentFixture<ChangePasswordPage>;

  beforeEach(async () => {
    changePassword.mockReset();
    navigateByUrl.mockReset();
    logout.mockReset();
    clear.mockReset();
    me.set({
      id: 1,
      username: 'alice',
      fullName: 'Alice Cruz',
      roles: ['SALES'],
      mustChangePassword: true,
    });
    TestBed.configureTestingModule({
      imports: [ChangePasswordPage],
      providers: [
        { provide: AuthService, useValue: { changePassword, logout, clear, me: me.asReadonly() } },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    fixture = TestBed.createComponent(ChangePasswordPage);
    await fixture.whenStable();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const named = (text: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    );
  const button = () => el().querySelector<HTMLButtonElement>('button[type=submit]')!;

  async function fill(current: string, next: string, confirm: string) {
    for (const [name, value] of [
      ['currentPassword', current],
      ['newPassword', next],
      ['confirmPassword', confirm],
    ]) {
      const input = el().querySelector<HTMLInputElement>(`input[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  it('disables submit when the confirmation does not match', async () => {
    await fill('old-password', 'Diesel-Truck-42', 'Diesel-Truck-43');
    expect(button().disabled).toBe(true);
  });

  it('disables submit when the new password is shorter than 8 characters', async () => {
    await fill('old-password', 'short', 'short');
    expect(button().disabled).toBe(true);
  });

  it('submits and goes to / on success', async () => {
    changePassword.mockReturnValue(of(undefined));
    await fill('old-password', 'Diesel-Truck-42', 'Diesel-Truck-42');
    expect(button().disabled).toBe(false);
    button().click();
    await fixture.whenStable();
    expect(changePassword).toHaveBeenCalledWith('old-password', 'Diesel-Truck-42');
    expect(navigateByUrl).toHaveBeenCalledWith('/');
  });

  it.each([
    ['WEAK_PASSWORD', 'That password is too common.'],
    ['BAD_CURRENT_PASSWORD', 'Current password is incorrect.'],
  ])('shows the server %s message inline', async (code, detail) => {
    changePassword.mockReturnValue(problem(400, code, detail));
    await fill('old-password', 'Diesel-Truck-42', 'Diesel-Truck-42');
    button().click();
    await fixture.whenStable();
    expect(el().textContent).toContain(detail);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('signs out, forgets the user and goes to /login', async () => {
    logout.mockReturnValue(of(undefined));
    named('Sign out')!.click();
    await fixture.whenStable();
    expect(logout).toHaveBeenCalled();
    expect(clear).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('still goes to /login when the sign-out request fails', async () => {
    logout.mockReturnValue(throwError(() => new Error('gone')));
    named('Sign out')!.click();
    await fixture.whenStable();
    expect(clear).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('offers no Cancel while the change is required', () => {
    expect(named('Cancel')).toBeUndefined();
  });

  it('offers Cancel back to / for a voluntary change', async () => {
    me.set({ ...me()!, mustChangePassword: false });
    await fixture.whenStable();
    named('Cancel')!.click();
    expect(navigateByUrl).toHaveBeenCalledWith('/');
    expect(named('Sign out')).toBeDefined();
  });

  it('toggles each password field independently without submitting', async () => {
    await fill('old-password', 'Diesel-Truck-42', 'Diesel-Truck-42');
    const toggles = el().querySelectorAll<HTMLButtonElement>('app-password-toggle button');
    const types = () =>
      ['currentPassword', 'newPassword', 'confirmPassword'].map(
        (n) => el().querySelector<HTMLInputElement>(`input[name=${n}]`)!.type,
      );
    expect(toggles.length).toBe(3);
    expect(types()).toEqual(['password', 'password', 'password']);
    toggles[1].click();
    await fixture.whenStable();
    expect(types()).toEqual(['password', 'text', 'password']);
    expect(button().disabled).toBe(false);
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('gives the fields with a hint or server error a dynamic subscript', () => {
    for (const n of ['currentPassword', 'newPassword']) {
      expect(
        el()
          .querySelector(`mat-form-field:has(input[name=${n}])`)!
          .querySelector('.mat-mdc-form-field-subscript-dynamic-size'),
      ).not.toBeNull();
    }
  });
});
