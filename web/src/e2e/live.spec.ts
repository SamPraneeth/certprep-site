// Live check: the real Angular app, in jsdom, against the running API and MySQL.
// Skipped in a normal `npm test`. Start the API first, then run `npm run test:live`.
import { TestBed } from '@angular/core/testing';
import { HttpInterceptorFn, provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app/app.routes';

// The test's fetch keeps no cookies, so this plays the browser's part: a made-up guest cookie
// (any 43 URL-safe characters) and the CSRF token from /api/auth/me, sent with every call.
const guest = 'live-test-guest-' + 'x'.repeat(27);
let xsrf = '';
const toApi: HttpInterceptorFn = (req, next) => next(req.clone({
  url: 'http://localhost:8080' + req.url,
  setHeaders: { Cookie: `certprep_guest=${guest}; XSRF-TOKEN=${xsrf}`, 'X-XSRF-TOKEN': xsrf },
}));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(h: RouterTestingHarness, test: () => boolean, ms = 8000) {
  for (let t = 0; t < ms; t += 100) { await wait(100); h.fixture.detectChanges(); if (test()) return; }
  throw new Error('timed out: ' + h.routeNativeElement?.textContent?.slice(0, 300));
}

const live = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env['CERTPREP_LIVE'] === '1';

describe.skipIf(!live)('live', () => {
  it('lists exams from MySQL and saves a scored attempt with labels', async () => {
    const me = await fetch('http://localhost:8080/api/auth/me');
    xsrf = me.headers.getSetCookie().map(c => c.match(/^XSRF-TOKEN=([^;]*)/)?.[1]).find(Boolean) ?? '';
    expect(xsrf).not.toBe('');
    TestBed.configureTestingModule({ providers: [provideHttpClient(withFetch(), withInterceptors([toApi])), provideRouter(routes, withComponentInputBinding())] });
    const h = await RouterTestingHarness.create('/');
    const el = () => h.routeNativeElement as HTMLElement;
    await until(h, () => el().textContent!.includes('Claude Certified Associate'));
    console.log('HOME:', [...el().querySelectorAll('.card h3, .card h2')].map(e => e.textContent?.trim()).join(' | '));

    localStorage.clear();
    await h.navigateByUrl('/exams/ccao-f/sets/t1');
    await until(h, () => !!el().querySelector('input[type=radio], input[type=checkbox]'));
    console.log('EXAM:', el().querySelector('.qhead')?.textContent?.replace(/\s+/g, ' ').trim());
    (el().querySelector('input[type=radio], input[type=checkbox]') as HTMLInputElement).click();
    h.fixture.detectChanges();
    [...el().querySelectorAll('button')].find(b => b.textContent!.includes('Review answers'))!.click();
    h.fixture.detectChanges();
    [...el().querySelectorAll('button')].find(b => b.textContent!.includes('Submit exam'))!.click();
    const router = TestBed.inject(Router);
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
