import { SignIn } from './sign-in';
import { buttonByText, click, setup } from '../../testing/setup';

describe('SignIn', () => {
  function fill(el: HTMLElement, email: string, password: string) {
    const [e, p] = [...el.querySelectorAll('input')] as HTMLInputElement[];
    e.value = email; e.dispatchEvent(new Event('input'));
    p.value = password; p.dispatchEvent(new Event('input'));
  }

  it('signs in and goes back to the page it came from', async () => {
    const s = setup(SignIn);
    s.fixture.componentRef.setInput('returnUrl', '/exams/ccao-f');
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    fill(s.el, 'a@example.test', 'correct horse battery');
    click(buttonByText(s.el, 'Sign in'));
    const req = s.http.expectOne('/api/auth/sign-in');
    expect(req.request.body).toEqual({ email: 'a@example.test', password: 'correct horse battery' });
    req.flush({ signedIn: true, email: 'a@example.test' });
    await s.fixture.whenStable();
    expect(s.navigateByUrl).toHaveBeenCalledWith('/exams/ccao-f');
  });

  it('goes back to a page whose address has a query, keeping it whole', async () => {
    const s = setup(SignIn);
    s.fixture.componentRef.setInput('returnUrl', '/exams/ccao-f?from=list#top');
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    fill(s.el, 'a@example.test', 'correct horse battery');
    click(buttonByText(s.el, 'Sign in'));
    s.http.expectOne('/api/auth/sign-in').flush({ signedIn: true, email: 'a@example.test' });
    await s.fixture.whenStable();
    expect(s.navigateByUrl).toHaveBeenCalledWith('/exams/ccao-f?from=list#top');
  });

  it('never sends someone to another site after signing in', async () => {
    const s = setup(SignIn);
    s.fixture.componentRef.setInput('returnUrl', '//evil.example/x');
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    fill(s.el, 'a@example.test', 'correct horse battery');
    click(buttonByText(s.el, 'Sign in'));
    s.http.expectOne('/api/auth/sign-in').flush({ signedIn: true, email: 'a@example.test' });
    await s.fixture.whenStable();
    expect(s.navigateByUrl).toHaveBeenCalledWith('/');
  });

  it('says when the email or password is wrong', async () => {
    const s = setup(SignIn);
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    fill(s.el, 'a@example.test', 'not the password');
    click(buttonByText(s.el, 'Sign in'));
    s.http.expectOne('/api/auth/sign-in').flush({ message: 'Email or password is wrong.' }, { status: 401, statusText: 'Unauthorized' });
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    expect(s.el.querySelector('[role=alert]')?.textContent).toContain('Email or password is wrong.');
    expect(s.navigateByUrl).not.toHaveBeenCalled();
  });
});
