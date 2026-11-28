import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi } from 'vitest';
import { roleGuard } from './role.guard';
import { AuthService } from './auth.service';
import { Role } from './models';

describe('roleGuard', () => {
  const open = vi.fn();
  let held: Role[];

  beforeEach(() => {
    open.mockReset();
    held = ['SALES'];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { hasRole: (...r: Role[]) => r.some((x) => held.includes(x)) },
        },
        { provide: MatSnackBar, useValue: { open } },
      ],
    });
  });

  function run(roles: Role[]) {
    return TestBed.runInInjectionContext(() =>
      roleGuard(roles)({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );
  }

  it('sends a user lacking the role to / with a snackbar', () => {
    const result = run(['MANAGEMENT']) as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/');
    expect(open).toHaveBeenCalledWith(
      "You don't have access to that page.",
      undefined,
      expect.anything(),
    );
  });

  it('lets a user with the role through', () => {
    expect(run(['SALES'])).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
});
