import { HttpErrorResponse } from '@angular/common/http';
import { Problem } from './models';

/** The API's Problem body of a failed request, if it sent one. */
export function problemOf(e: HttpErrorResponse): Partial<Problem> | null {
  return e.error as Partial<Problem> | null;
}

/** The text to show for a failed request: `stale` for a STALE_VERSION conflict (when given), else the API's detail, else `fallback`. */
export function errorDetail(e: HttpErrorResponse, fallback: string, stale?: string): string {
  const problem = problemOf(e);
  return stale && problem?.code === 'STALE_VERSION' ? stale : problem?.detail || fallback;
}
