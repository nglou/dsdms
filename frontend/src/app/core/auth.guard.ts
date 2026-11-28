import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const me = inject(AuthService).me();
  const router = inject(Router);
  if (!me) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  if (me.mustChangePassword) {
    return router.createUrlTree(['/change-password']);
  }
  return true;
};
