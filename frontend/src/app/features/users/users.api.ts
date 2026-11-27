import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page, Role } from '../../core/models';

const API = '/api/v1/users';

export interface UserResponse {
  id: number;
  username: string;
  fullName: string;
  roles: Role[];
  active: boolean;
  mustChangePassword: boolean;
  /** ISO instant, or null if the user has never signed in. */
  lastLoginAt: string | null;
  version: number;
}

export interface CreateUserRequest {
  username: string;
  fullName: string;
  roles: Role[];
  initialPassword: string;
}

export interface UpdateUserRequest {
  fullName: string;
  roles: Role[];
  active: boolean;
  version: number;
}

@Injectable({ providedIn: 'root' })
export class UsersApi {
  private readonly http = inject(HttpClient);

  list(q?: string, active?: boolean): Observable<Page<UserResponse>> {
    let params = new HttpParams();
    if (q) {
      params = params.set('q', q);
    }
    if (active !== undefined) {
      params = params.set('active', active);
    }
    return this.http.get<Page<UserResponse>>(API, { params });
  }

  create(req: CreateUserRequest): Observable<UserResponse> {
    return this.http.post<UserResponse>(API, req);
  }

  update(id: number, req: UpdateUserRequest): Observable<UserResponse> {
    return this.http.put<UserResponse>(`${API}/${id}`, req);
  }

  resetPassword(id: number, newPassword: string): Observable<void> {
    return this.http.post<void>(`${API}/${id}/reset-password`, { newPassword });
  }
}
