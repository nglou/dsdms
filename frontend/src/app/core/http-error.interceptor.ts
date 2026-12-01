import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { Problem } from './models';

const FALLBACK = 'Something went wrong. Please try again.';
// The login and "who am I" calls report their own 401s to the page that made them.
const OWN_401 = ['/auth/me', '/auth/login'];
// Shown inline by the form that sent the request, so no snackbar.
const INLINE_CODES = [
  'VALIDATION_FAILED',
  'WEAK_PASSWORD',
  'BAD_CURRENT_PASSWORD',
  'USERNAME_TAKEN',
  'INVALID_USERNAME',
  'LAST_MANAGER',
  'STALE_VERSION',
  'PRICE_IN_PAST',
  'PRICE_TIME_TAKEN',
  'PRICE_ALREADY_EFFECTIVE',
  'POSTPAID_DAYS_REQUIRED',
  'INVALID_ADJUSTMENT',
  'NEGATIVE_STOCK',
  'INVALID_RECEIPT',
  // Shown inline by the order form.
  'PRICE_CHANGED',
  'APPROVAL_REQUIRED',
  'APPROVAL_NOT_NEEDED',
  'ADDRESS_MISMATCH',
  'CUSTOMER_INACTIVE',
  'INVALID_ORDER_STATE',
  // Shown inline by the price cost panel.
  'NO_PRICE_REVIEW',
  'NO_BASE_PRICE',
  // The prices screen turns this 404 into its empty state.
  'PRICE_NOT_FOUND',
];

export const httpErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const snackBar = inject(MatSnackBar);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const problem = error.error as Partial<Problem> | null;
      const code = problem?.code;

      if (error.status === 401) {
        if (!OWN_401.some((suffix) => req.url.endsWith(suffix))) {
          auth.clear();
          void router.navigateByUrl('/login');
        }
      } else if (error.status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
        void router.navigateByUrl('/change-password');
      } else if (!(code && INLINE_CODES.includes(code))) {
        snackBar.open(problem?.detail || FALLBACK, 'Dismiss', { duration: 6000 });
      }
      return throwError(() => error);
    }),
  );
};
