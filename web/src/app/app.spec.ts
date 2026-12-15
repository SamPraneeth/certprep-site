import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { Auth } from './core/auth';
import { buttonByText, click, setup } from './testing/setup';

describe('App header', () => {
  it('offers sign-in and an account to guests', () => {
    const s = setup(App);
    s.fixture.detectChanges();
    s.http.expectOne('/api/auth/me').flush({ signedIn: false, guestResults: 0 });
    s.fixture.detectChanges();
    const nav = s.el.querySelector('header')!.textContent!;
    expect(nav).toContain('Sign in');
    expect(nav).toContain('Create account');
  });

  it('shows who is signed in and signs out', () => {
    const s = setup(App);
    s.fixture.detectChanges();
    s.http.expectOne('/api/auth/me').flush({ signedIn: true, email: 'a@example.test', guestResults: 0 });
    s.fixture.detectChanges();
    expect(s.el.querySelector('header')!.textContent).toContain('a@example.test');
    click(buttonByText(s.el, 'Sign out'));
    s.http.expectOne('/api/auth/sign-out').flush(null, { status: 204, statusText: 'No Content' });
    s.http.expectOne('/api/auth/me').flush({ signedIn: false, guestResults: 0 });
    s.fixture.detectChanges();
    expect(TestBed.inject(Auth).state()?.signedIn).toBe(false);
    expect(s.navigate).toHaveBeenCalledWith(['/']);
  });
});
