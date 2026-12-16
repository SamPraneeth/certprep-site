import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { Auth } from './auth';
import { signedOutInterceptor } from './signed-out.interceptor';

describe('signedOutInterceptor', () => {
  function boot(at: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([signedOutInterceptor])), provideHttpClientTesting(), provideRouter([])],
    });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'url', 'get').mockReturnValue(at);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const auth = TestBed.inject(Auth);
    auth.state.set({ signedIn: true, email: 'me@example.test', owner: 'user:1' });
    return { http: TestBed.inject(HttpClient), ctl: TestBed.inject(HttpTestingController), navigateByUrl, auth };
  }

  const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };
  const SIGN_IN_NEEDED = { message: 'Sign in first.', code: 'sign-in-needed' };

  it('sends a page whose data needs a sign-in to the sign-in page, then back to it', () => {
    const s = boot('/results/7');
    const failed = vi.fn();
    s.http.get('/api/attempts/7').subscribe({ error: failed });
    s.ctl.expectOne('/api/attempts/7').flush(SIGN_IN_NEEDED, UNAUTHORIZED);
    expect(failed).toHaveBeenCalled();
    expect(s.auth.state()?.signedIn).toBe(false);
    const target = s.navigateByUrl.mock.calls[0][0] as { toString(): string };
    expect(decodeURIComponent(target.toString())).toBe('/sign-in?returnUrl=/results/7');
  });

  it('leaves the mock exam page alone, since it keeps the answers and offers a sign-in itself', () => {
    const s = boot('/exams/ccao-f/sets/t1');
    s.http.get('/api/exams/ccao-f/sets/t1/questions').subscribe({ error: () => {} });
    s.ctl.expectOne('/api/exams/ccao-f/sets/t1/questions').flush(SIGN_IN_NEEDED, UNAUTHORIZED);
    expect(s.navigateByUrl).not.toHaveBeenCalled();
  });

  it('leaves saving and checking to the page that asked, so it can say what was lost', () => {
    const s = boot('/exams/ccao-f/practice/1');
    s.http.post('/api/questions/q1/check', {}).subscribe({ error: () => {} });
    s.ctl.expectOne('/api/questions/q1/check').flush(SIGN_IN_NEEDED, UNAUTHORIZED);
    expect(s.navigateByUrl).not.toHaveBeenCalled();
  });

  it('never redirects for the sign-in calls themselves', () => {
    const s = boot('/sign-in');
    s.http.get('/api/auth/me').subscribe({ error: () => {} });
    s.ctl.expectOne('/api/auth/me').flush({ message: 'Email or password is wrong.' }, UNAUTHORIZED);
    expect(s.navigateByUrl).not.toHaveBeenCalled();
    expect(s.auth.state()?.signedIn).toBe(true);
  });

  it('does nothing for other errors', () => {
    const s = boot('/results/7');
    s.http.get('/api/attempts/7').subscribe({ error: () => {} });
    s.ctl.expectOne('/api/attempts/7').flush({ message: 'No attempt 7' }, { status: 404, statusText: 'Not Found' });
    expect(s.navigateByUrl).not.toHaveBeenCalled();
    expect(s.auth.state()?.signedIn).toBe(true);
  });
});
