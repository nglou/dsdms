import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ChangePasswordPage } from './change-password.page';
import { AuthService } from '../../core/auth.service';

describe('ChangePasswordPage', () => {
  const changePassword = vi.fn();
  const navigateByUrl = vi.fn();
  let fixture: ComponentFixture<ChangePasswordPage>;

  beforeEach(async () => {
    changePassword.mockReset();
    navigateByUrl.mockReset();
    TestBed.configureTestingModule({
      imports: [ChangePasswordPage],
      providers: [
        { provide: AuthService, useValue: { changePassword } },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    fixture = TestBed.createComponent(ChangePasswordPage);
    await fixture.whenStable();
  });

  const el = () => fixture.nativeElement as HTMLElement;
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
    changePassword.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { status: 400, code, detail } }),
      ),
    );
    await fill('old-password', 'Diesel-Truck-42', 'Diesel-Truck-42');
    button().click();
    await fixture.whenStable();
    expect(el().textContent).toContain(detail);
    expect(navigateByUrl).not.toHaveBeenCalled();
  });
});
