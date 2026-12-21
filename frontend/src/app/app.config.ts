import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/auth.service';
import { httpErrorInterceptor } from './core/http-error.interceptor';
import { handleNavigationError } from './core/chunk-reload';
import { provideIsoDates } from './shared/iso-date-adapter';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withNavigationErrorHandler((e) => handleNavigationError(e.error, e.url)),
    ),
    provideHttpClient(
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
      withInterceptors([httpErrorInterceptor]),
    ),
    provideIsoDates(),
    provideAppInitializer(() => inject(AuthService).init()),
  ],
};
