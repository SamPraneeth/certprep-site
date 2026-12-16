// Live check: the real Angular app, in jsdom, against the running API and MySQL.
// Skipped in a normal `npm test`. Start the API first, then run `npm run test:live`.
import { TestBed } from '@angular/core/testing';
import { HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app/app.routes';

// The test's fetch keeps no cookies, so this plays the browser's part: the session cookie of a made-up
// test account and the CSRF token, sent with every call. The password is made up for this test.
let xsrf = '';
let session = '';
const toApi: HttpInterceptorFn = (req, next) => next(req.clone({
  url: 'http://localhost:8080' + req.url,
  setHeaders: { Cookie: `${session ? 'JSESSIONID=' + session + '; ' : ''}XSRF-TOKEN=${xsrf}`, 'X-XSRF-TOKEN': xsrf },
}));
const cookie = (r: Response, name: string) =>
  r.headers.getSetCookie().map(c => c.match(new RegExp('^' + name + '=([^;]*)'))?.[1]).find(Boolean) ?? '';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(h: RouterTestingHarness, test: () => boolean, ms = 8000) {
  for (let t = 0; t < ms; t += 100) { await wait(100); h.fixture.detectChanges(); if (test()) return; }
  throw new Error('timed out: ' + h.routeNativeElement?.textContent?.slice(0, 300));
}

const live = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env['CERTPREP_LIVE'] === '1';

describe.skipIf(!live)('live', () => {
  it('lists exams from MySQL and saves a scored attempt with labels', async () => {
    const me = await fetch('http://localhost:8080/api/auth/me');
    xsrf = cookie(me, 'XSRF-TOKEN');
    expect(xsrf).not.toBe('');
    TestBed.configureTestingModule({ providers: [provideHttpClient(withFetch(), withInterceptors([toApi])), provideRouter(routes, withComponentInputBinding())] });
    const h = await RouterTestingHarness.create('/');
    const el = () => h.routeNativeElement as HTMLElement;
    await until(h, () => el().textContent!.includes('Claude Certified Associate'));
    console.log('HOME:', [...el().querySelectorAll('.card h3, .card h2')].map(e => e.textContent?.trim()).join(' | '));
    const router = TestBed.inject(Router);

    // Signed out, an exam sends you to sign-in, and the API refuses the questions.
    await h.navigateByUrl('/exams/ccao-f/sets/t1');
    await until(h, () => router.url.startsWith('/sign-in'));
    console.log('SIGNED OUT:', router.url);
    expect((await fetch('http://localhost:8080/api/exams/ccao-f/sets/t1/questions')).status).toBe(401);

    const signUp = await fetch('http://localhost:8080/api/auth/sign-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: `XSRF-TOKEN=${xsrf}`, 'X-XSRF-TOKEN': xsrf },
      body: JSON.stringify({ email: `live-${Date.now()}@example.test`, password: 'made up live test password' }),
    });
    expect(signUp.status).toBe(201);
    session = cookie(signUp, 'JSESSIONID');
    xsrf = cookie(signUp, 'XSRF-TOKEN') || xsrf;
    expect(session).not.toBe('');

    localStorage.clear();
    await h.navigateByUrl('/exams/ccao-f/sets/t1');
    await until(h, () => !!el().querySelector('input[type=radio], input[type=checkbox]'));
    console.log('EXAM:', el().querySelector('.qhead')?.textContent?.replace(/\s+/g, ' ').trim());
    (el().querySelector('input[type=radio], input[type=checkbox]') as HTMLInputElement).click();
    h.fixture.detectChanges();
    [...el().querySelectorAll('button')].find(b => b.textContent!.includes('Review answers'))!.click();
    h.fixture.detectChanges();
    [...el().querySelectorAll('button')].find(b => b.textContent!.includes('Submit exam'))!.click();
    await until(h, () => router.url.startsWith('/results/') && !!el().querySelector('.big'));
    console.log('RESULT:', router.url, el().querySelector('.big')?.textContent, '|', el().querySelector('.score p')?.textContent);
    const tags = [...el().querySelectorAll('.rv .tag')].map(t => t.textContent!.trim());
    console.log('LABELS:', tags.length, 'e.g.', [...new Set(tags)].join(' || '));
    console.log('HEADINGS:', [...new Set([...el().querySelectorAll('.rv .src, .rv p')].map(p => p.textContent!.match(/(Supported by|Background):/)?.[1]).filter(Boolean))].join(', '));
    expect(tags.length).toBe(14);
    expect(tags.every(t => t.startsWith('AI-generated'))).toBe(true);
    expect(el().textContent).toMatch(/Supported by:|Background:/);
    expect(el().querySelector('.big')?.textContent).toMatch(/%/);
    expect(el().textContent).toContain('of 14 right');
  }, 30000);
});
