import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { BreakpointObserver } from '@angular/cdk/layout';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ShellComponent } from './shell.component';
import { AuthService } from '../core/auth.service';
import { Me } from '../core/models';
import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

const me: Me = {
  id: 1,
  username: 'admin',
  fullName: 'Ada Admin',
  roles: ['MANAGEMENT'],
  mustChangePassword: false,
};

describe('ShellComponent', () => {
  const logout = vi.fn();
  const clear = vi.fn();
  const open = vi.fn();
  const navigateByUrl = vi.fn();
  let fixture: ComponentFixture<ShellComponent>;
  let narrow$: BehaviorSubject<{ matches: boolean }>;

  async function setup(matchesNarrow = false) {
    logout.mockReset();
    clear.mockReset();
    open.mockReset();
    navigateByUrl.mockReset();
    narrow$ = new BehaviorSubject({ matches: matchesNarrow });
    TestBed.configureTestingModule({
      imports: [ShellComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { me: signal(me).asReadonly(), logout, clear } },
        { provide: MatSnackBar, useValue: { open } },
        { provide: BreakpointObserver, useValue: { observe: () => narrow$ } },
      ],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockImplementation(navigateByUrl);
    fixture = TestBed.createComponent(ShellComponent);
    await fixture.whenStable();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (text: string) =>
    Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(text),
    );

  it('renders the app name, user full name, menu and footer version', async () => {
    await setup();
    expect(el().textContent).toContain('DSDMS');
    expect(el().textContent).toContain('Ada Admin');
    expect(el().querySelector('footer')?.textContent).toContain('DSDMS v0.1.0');
    const links = Array.from(el().querySelectorAll('nav a')).map((a) => a.textContent);
    expect(links.some((t) => t?.includes('Dashboard'))).toBe(true);
    expect(links.some((t) => t?.includes('Users'))).toBe(true);
  });

  it('logs out then navigates to /login', async () => {
    await setup();
    logout.mockReturnValue(of(undefined));
    button('Log out')!.click();
    await fixture.whenStable();
    expect(logout).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('navigates to /login, forgets the user and says so when logout fails', async () => {
    await setup();
    logout.mockReturnValue(throwError(() => new Error('gone')));
    button('Log out')!.click();
    await fixture.whenStable();
    expect(clear).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
    expect(open).toHaveBeenCalledWith(expect.stringContaining('Close the browser'), 'Dismiss', {
      duration: 10000,
    });
  });

  it('goes to /change-password from the top bar', async () => {
    await setup();
    button('Change password')!.click();
    await fixture.whenStable();
    expect(navigateByUrl).toHaveBeenCalledWith('/change-password');
  });

  it('shows a menu toggle only on narrow screens', async () => {
    await setup(false);
    expect(el().querySelector('button[aria-label="Toggle menu"]')).toBeNull();
    narrow$.next({ matches: true });
    await fixture.whenStable();
    expect(el().querySelector('button[aria-label="Toggle menu"]')).not.toBeNull();
  });
});
