import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from './auth.service';
import { Role } from './models';

export function roleGuard(roles: Role[]): CanActivateFn {
  return () => {
    if (inject(AuthService).hasRole(...roles)) {
      return true;
    }
    inject(MatSnackBar).open("You don't have access to that page.", undefined, { duration: 5000 });
    return inject(Router).createUrlTree(['/']);
  };
}
