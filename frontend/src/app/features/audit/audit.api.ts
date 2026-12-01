import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Page } from '../../core/models';

const API = '/api/v1/audit';

export const AUDIT_ENTITY_TYPES = [
  'USER',
  'BASE_PRICE',
  'PRICE_REVIEW',
  'APP_SETTING',
  'CUSTOMER',
  'CUSTOMER_ADDRESS',
  'SALES_ORDER',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

/** One audited change; `before`/`after` are the stored snapshots (null when there was none). */
export interface AuditEntry {
  id: number;
  entityType: AuditEntityType;
  entityId: number;
  action: string;
  changedBy: number | null;
  changedByName: string | null;
  /** ISO UTC instant. */
  changedAt: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export interface AuditFilter {
  entityType?: string;
  entityId?: number;
  /** `yyyy-MM-dd`, Manila dates, both inclusive. */
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);

  /** Newest first. */
  search(filter: AuditFilter = {}): Observable<Page<AuditEntry>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filter)) {
      if (value !== undefined && value !== '') {
        params = params.set(key, value);
      }
    }
    return this.http.get<Page<AuditEntry>>(API, { params });
  }
}
