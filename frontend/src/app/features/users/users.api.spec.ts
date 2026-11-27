import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsersApi } from './users.api';

describe('UsersApi', () => {
  let api: UsersApi;
  let ctrl: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(UsersApi);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  it('list sends q and active only when given', () => {
    api.list('ann', true).subscribe();
    const req = ctrl.expectOne((r) => r.url === '/api/v1/users');
    expect(req.request.params.get('q')).toBe('ann');
    expect(req.request.params.get('active')).toBe('true');
    req.flush({ content: [], totalElements: 0, number: 0, size: 50 });

    api.list().subscribe();
    const bare = ctrl.expectOne((r) => r.url === '/api/v1/users');
    expect(bare.request.params.keys()).toEqual([]);
    bare.flush({ content: [], totalElements: 0, number: 0, size: 50 });
  });

  it('resetPassword posts the new password', () => {
    api.resetPassword(7, 'Diesel-Truck-42').subscribe();
    const req = ctrl.expectOne('/api/v1/users/7/reset-password');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ newPassword: 'Diesel-Truck-42' });
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
