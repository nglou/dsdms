import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi } from 'vitest';
import { httpErrorInterceptor } from './http-error.interceptor';
import { AuthService } from './auth.service';

describe('httpErrorInterceptor', () => {
  const navigateByUrl = vi.fn();
  const open = vi.fn();
  const clear = vi.fn();
  let http: HttpClient;
  let ctrl: HttpTestingController;
  let caught: unknown;

  beforeEach(() => {
    navigateByUrl.mockReset();
    open.mockReset();
    clear.mockReset();
    caught = undefined;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpErrorInterceptor])),
        provideHttpClientTesting(),
        { provide: Router, useValue: { navigateByUrl } },
        { provide: MatSnackBar, useValue: { open } },
        { provide: AuthService, useValue: { clear } },
      ],
    });
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  function fail(url: string, status: number, body: object | null) {
    http.get(url).subscribe({ error: (e) => (caught = e) });
    ctrl.expectOne(url).flush(body, { status, statusText: 'x' });
  }

  it('401 clears the session and goes to /login', () => {
    fail('/api/v1/users', 401, { status: 401, code: 'UNAUTHENTICATED', detail: 'Sign in' });
    expect(clear).toHaveBeenCalled();
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
    expect(open).not.toHaveBeenCalled();
    expect(caught).toBeDefined();
  });

  it.each(['/api/v1/auth/me', '/api/v1/auth/login'])('401 on %s is left to the caller', (url) => {
    fail(url, 401, { status: 401, code: 'BAD_CREDENTIALS', detail: 'Bad' });
    expect(clear).not.toHaveBeenCalled();
    expect(navigateByUrl).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(caught).toBeDefined();
  });

  it('403 PASSWORD_CHANGE_REQUIRED goes to /change-password', () => {
    fail('/api/v1/users', 403, {
      status: 403,
      code: 'PASSWORD_CHANGE_REQUIRED',
      detail: 'Change it',
    });
    expect(navigateByUrl).toHaveBeenCalledWith('/change-password');
    expect(open).not.toHaveBeenCalled();
  });

  it('500 opens a snackbar with the detail', () => {
    fail('/api/v1/users', 500, { status: 500, code: 'INTERNAL', detail: 'Database is down' });
    expect(open).toHaveBeenCalledWith('Database is down', 'Dismiss', expect.anything());
    expect(caught).toBeDefined();
  });

  it('falls back to a generic message when the body is not a problem', () => {
    fail('/api/v1/users', 502, null);
    expect(open).toHaveBeenCalledWith(
      'Something went wrong. Please try again.',
      'Dismiss',
      expect.anything(),
    );
  });

  it.each([
    'USERNAME_TAKEN',
    'LAST_MANAGER',
    'STALE_VERSION',
    'INVALID_USERNAME',
    'POSTPAID_DAYS_REQUIRED',
  ])(
    'leaves %s to the dialog that sent the request',
    (code) => {
      fail('/api/v1/users/1', 409, { status: 409, code, detail: 'Conflict' });
      expect(open).not.toHaveBeenCalled();
      expect(caught).toBeDefined();
    },
  );

  it('leaves inline-validation errors to the page', () => {
    fail('/api/v1/auth/change-password', 400, {
      status: 400,
      code: 'WEAK_PASSWORD',
      detail: 'Too common',
    });
    expect(open).not.toHaveBeenCalled();
    expect(caught).toBeDefined();
  });
});
