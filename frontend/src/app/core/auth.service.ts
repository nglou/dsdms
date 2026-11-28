import { HttpClient } from '@angular/common/http';
import { Injectable, Signal, inject, signal } from '@angular/core';
import { Observable, catchError, firstValueFrom, map, of, switchMap, tap } from 'rxjs';
import { Me, Role } from './models';

const API = '/api/v1/auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly meState = signal<Me | null>(null);

  readonly me: Signal<Me | null> = this.meState.asReadonly();

  /** Primes the CSRF cookie and restores the session, if any. Never rejects. */
  init(): Promise<void> {
    return firstValueFrom(
      this.http.get<void>(`${API}/csrf`).pipe(
        switchMap(() => this.http.get<Me>(`${API}/me`)),
        catchError(() => of(null)),
        tap((me) => this.meState.set(me)),
        map(() => undefined),
      ),
    );
  }

  /** Fetches a fresh CSRF cookie first: logout deletes it, and the start-up one may be gone. */
  login(username: string, password: string): Observable<Me> {
    return this.http.get<void>(`${API}/csrf`).pipe(
      switchMap(() => this.http.post<Me>(`${API}/login`, { username, password })),
      tap((me) => this.meState.set(me)),
    );
  }

  logout(): Observable<void> {
    return this.http.post<void>(`${API}/logout`, null).pipe(tap(() => this.clear()));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${API}/change-password`, { currentPassword, newPassword }).pipe(
      switchMap(() => this.http.get<Me>(`${API}/me`)),
      tap((me) => this.meState.set(me)),
      map(() => undefined),
    );
  }

  /** Forgets the local session (used when the server says it is gone). */
  clear(): void {
    this.meState.set(null);
  }

  hasRole(...roles: Role[]): boolean {
    const me = this.meState();
    return !!me && (me.roles.includes('MANAGEMENT') || roles.some((r) => me.roles.includes(r)));
  }
}
