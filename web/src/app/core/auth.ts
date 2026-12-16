import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, Observable, of, switchMap, tap } from 'rxjs';
import { Me } from '../api/models';
import { clearAllRuns } from './exam-run';

/**
 * Who is signed in. The sign-in itself is an HttpOnly session cookie this code never sees; POSTs carry
 * the XSRF-TOKEN cookie's value in the X-XSRF-TOKEN header (Angular's HttpClient does that).
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  /** null until the first answer from the API. */
  readonly state = signal<Me | null>(null);

  load(): Observable<Me> {
    return this.http.get<Me>('/api/auth/me').pipe(tap(me => this.state.set(me)));
  }

  /** Who is here, asking the API unless a sign-in is already known. If the API can't be reached, signed out. */
  ready(): Observable<Me> {
    const known = this.state();
    if (known?.owner) return of(known);
    return this.load().pipe(catchError(() => of({ signedIn: false } as Me)));
  }

  signIn(email: string, password: string): Observable<Me> {
    return this.http.post<Me>('/api/auth/sign-in', { email, password }).pipe(tap(me => this.state.set(me)));
  }

  signUp(email: string, password: string): Observable<Me> {
    return this.http.post<Me>('/api/auth/sign-up', { email, password })
      .pipe(tap(me => this.state.set(me)));
  }

  /** The API said the session has ended: show this browser as signed out now, then ask the API to be sure. */
  noticeSignedOut(): void {
    this.state.set({ signedIn: false });
    this.load().subscribe({ error: () => {} });
  }

  /** Also forgets exams in progress in this browser, so the next person can't continue one. */
  signOut(): Observable<Me> {
    return this.http.post<void>('/api/auth/sign-out', {}).pipe(
      tap(() => clearAllRuns(localStorage)),
      switchMap(() => this.load()));
  }
}

/** The owner an exam in progress is saved under ("none" when signed out or the API couldn't say). */
export function ownerOf(me: Me | null | undefined): string {
  return me?.owner ?? 'none';
}

/** A return address inside this site only (never another site, even with //). */
export function safeReturn(url: string | undefined | null): string {
  return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\') ? url : '/';
}
