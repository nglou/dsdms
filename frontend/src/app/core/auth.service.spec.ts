import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from './auth.service';
import { Me } from './models';

const admin: Me = {
  id: 1,
  username: 'admin',
  fullName: 'Administrator',
  roles: ['MANAGEMENT'],
  mustChangePassword: false,
};

describe('AuthService', () => {
  let service: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function flushInit(meResponse: () => void): Promise<void> {
    const done = service.init();
    http.expectOne('/api/v1/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    meResponse();
    return done;
  }

  it('init leaves me null when /me answers 401', async () => {
    await flushInit(() =>
      http
        .expectOne('/api/v1/auth/me')
        .flush(
          { status: 401, code: 'UNAUTHENTICATED' },
          { status: 401, statusText: 'Unauthorized' },
        ),
    );
    expect(service.me()).toBeNull();
  });

  it('init populates me when /me answers 200', async () => {
    await flushInit(() => http.expectOne('/api/v1/auth/me').flush(admin));
    expect(service.me()).toEqual(admin);
  });

  it('hasRole is true for any role when the user is MANAGEMENT', async () => {
    await flushInit(() => http.expectOne('/api/v1/auth/me').flush(admin));
    expect(service.hasRole('SALES')).toBe(true);
  });

  it('hasRole is true only for held roles otherwise, and false when logged out', async () => {
    expect(service.hasRole('SALES')).toBe(false);
    await flushInit(() => http.expectOne('/api/v1/auth/me').flush({ ...admin, roles: ['SALES'] }));
    expect(service.hasRole('SALES', 'DELIVERY')).toBe(true);
    expect(service.hasRole('DELIVERY')).toBe(false);
  });

  it('login fetches a fresh CSRF token, then posts credentials and stores me', () => {
    // Logout deletes the XSRF-TOKEN cookie, so login must not rely on the one primed at start-up.
    let result: Me | undefined;
    service.login('admin', 'secret').subscribe((m) => (result = m));
    http.expectNone('/api/v1/auth/login');
    http.expectOne('/api/v1/auth/csrf').flush(null, { status: 204, statusText: 'No Content' });
    const req = http.expectOne('/api/v1/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'admin', password: 'secret' });
    req.flush(admin);
    expect(result).toEqual(admin);
    expect(service.me()).toEqual(admin);
  });

  it('logout clears me', async () => {
    await flushInit(() => http.expectOne('/api/v1/auth/me').flush(admin));
    service.logout().subscribe();
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    expect(service.me()).toBeNull();
  });

  it('changePassword posts then refreshes me', async () => {
    await flushInit(() =>
      http.expectOne('/api/v1/auth/me').flush({ ...admin, mustChangePassword: true }),
    );
    expect(service.me()?.mustChangePassword).toBe(true);
    service.changePassword('old', 'new-password').subscribe();
    const req = http.expectOne('/api/v1/auth/change-password');
    expect(req.request.body).toEqual({ currentPassword: 'old', newPassword: 'new-password' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/auth/me').flush(admin);
    expect(service.me()?.mustChangePassword).toBe(false);
  });
});
