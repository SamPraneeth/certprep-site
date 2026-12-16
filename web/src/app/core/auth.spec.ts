import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ownerOf } from './auth';
import { Auth } from './auth';

describe('Auth', () => {
  let auth: Auth;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    auth = TestBed.inject(Auth);
    http = TestBed.inject(HttpTestingController);
    localStorage.clear();
  });

  it('loads who is signed in', () => {
    auth.load().subscribe();
    http.expectOne('/api/auth/me').flush({ signedIn: true, email: 'a@example.test' });
    expect(auth.state()?.email).toBe('a@example.test');
  });

  it('signs in and keeps the new state', () => {
    auth.signIn('a@example.test', 'correct horse battery').subscribe();
    const req = http.expectOne('/api/auth/sign-in');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'a@example.test', password: 'correct horse battery' });
    req.flush({ signedIn: true, email: 'a@example.test' });
    expect(auth.state()?.signedIn).toBe(true);
  });

  it('signs up with email and password only', () => {
    auth.signUp('a@example.test', 'correct horse battery').subscribe();
    const req = http.expectOne('/api/auth/sign-up');
    expect(req.request.body).toEqual({ email: 'a@example.test', password: 'correct horse battery' });
    req.flush({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    expect(auth.state()?.signedIn).toBe(true);
  });

  it('signing out forgets exams in progress and reloads the signed-out state', () => {
    localStorage.setItem('certprep.run.ccao-f.t1', '{}');
    auth.signOut().subscribe();
    http.expectOne('/api/auth/sign-out').flush(null, { status: 204, statusText: 'No Content' });
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).toBeNull();
    http.expectOne('/api/auth/me').flush({ signedIn: false });
    expect(auth.state()).toEqual({ signedIn: false });
  });

  it('knows who it is without asking again once loaded', () => {
    auth.state.set({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    let got = '';
    auth.ready().subscribe(me => (got = ownerOf(me)));
    http.expectNone('/api/auth/me');
    expect(got).toBe('user:1');
  });

  it('asks the API when it does not know yet, and treats an unreachable API as signed out', () => {
    let got = '';
    let signedIn: boolean | undefined;
    auth.ready().subscribe(me => { got = ownerOf(me); signedIn = me.signedIn; });
    http.expectOne('/api/auth/me').flush(null, { status: 0, statusText: 'Unknown Error' });
    expect(signedIn).toBe(false);
    expect(got).toBe('none');
  });
});
