import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, switchMap, tap } from 'rxjs';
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

  signIn(email: string, password: string): Observable<Me> {
    return this.http.post<Me>('/api/auth/sign-in', { email, password }).pipe(tap(me => this.state.set(me)));
  }

  signUp(email: string, password: string, moveGuestResults: boolean): Observable<Me> {
    return this.http.post<Me>('/api/auth/sign-up', { email, password, moveGuestResults })
      .pipe(tap(me => this.state.set(me)));
  }

  /** The API said the session has ended: show this browser as a guest now, then ask the API to be sure. */
  noticeSignedOut(): void {
    this.state.set({ signedIn: false, guestResults: 0 });
    this.load().subscribe({ error: () => {} });
  }

  /** Also forgets exams in progress in this browser, so the next person can't continue one. */
  signOut(): Observable<Me> {
    return this.http.post<void>('/api/auth/sign-out', {}).pipe(
      tap(() => clearAllRuns(localStorage)),
      switchMap(() => this.load()));
  }
}

/** A return address inside this site only (never another site, even with //). */
export function safeReturn(url: string | undefined | null): string {
  return url && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\') ? url : '/';
}
