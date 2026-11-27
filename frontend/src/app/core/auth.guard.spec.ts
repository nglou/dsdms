import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { signal } from '@angular/core';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { Me } from './models';

describe('authGuard', () => {
  const me = signal<Me | null>(null);

  beforeEach(() => {
    me.set(null);
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { me } }] });
  });

  function run(url: string) {
    return TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
  }

  it('redirects anonymous users to login with the return url', () => {
    const result = run('/users') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/login?returnUrl=%2Fusers');
  });

  it('redirects users who must change their password', () => {
    me.set({ id: 1, username: 'a', fullName: 'A', roles: ['SALES'], mustChangePassword: true });
    const result = run('/') as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/change-password');
  });

  it('lets a normal logged-in user through', () => {
    me.set({ id: 1, username: 'a', fullName: 'A', roles: ['SALES'], mustChangePassword: false });
    expect(run('/')).toBe(true);
  });
});
