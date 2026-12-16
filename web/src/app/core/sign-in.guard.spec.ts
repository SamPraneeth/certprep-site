import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { routes } from '../app.routes';
import { signInGuard } from './sign-in.guard';

describe('signInGuard', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  function run(url: string): Promise<boolean | UrlTree> {
    const result = TestBed.runInInjectionContext(() =>
      signInGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot)) as Observable<boolean | UrlTree>;
    return firstValueFrom(result);
  }

  it('sends a signed-out visitor to sign-in, coming back to the page afterwards', async () => {
    const result = run('/exams/ccao-f/sets/t1');
    http.expectOne('/api/auth/me').flush({ signedIn: false });
    const tree = await result;
    expect(tree instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(tree as UrlTree)).toBe('/sign-in?returnUrl=%2Fexams%2Fccao-f%2Fsets%2Ft1');
  });

  it('lets a signed-in account through', async () => {
    const result = run('/results');
    http.expectOne('/api/auth/me').flush({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    expect(await result).toBe(true);
  });

  it('asks the API every time, so a sign-in that ended is noticed', async () => {
    const first = run('/results');
    http.expectOne('/api/auth/me').flush({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    await first;
    const second = run('/results');
    http.expectOne('/api/auth/me').flush({ signedIn: false });
    expect((await second) instanceof UrlTree).toBe(true);
  });

  it('opens the page when the API cannot be reached, so the page can say so', async () => {
    const result = run('/results');
    http.expectOne('/api/auth/me').error(new ProgressEvent('error'));
    expect(await result).toBe(true);
  });
});

describe('routes', () => {
  it('need a sign-in everywhere but home, sign-in, sign-up and the not-found page', () => {
    const open = routes.filter(r => !r.canActivate?.includes(signInGuard)).map(r => r.path);
    expect(open).toEqual(['', 'sign-in', 'sign-up', '**']);
    const guarded = routes.filter(r => r.canActivate?.includes(signInGuard)).map(r => r.path);
    expect(guarded).toEqual(['exams/:examId', 'exams/:examId/sets/:setId', 'exams/:examId/practice/:domainId',
      'results', 'results/:attemptId', 'exam-day']);
  });
});
