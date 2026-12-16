import { SignUp } from './sign-up';
import { buttonByText, click, setup } from '../../testing/setup';

describe('SignUp', () => {
  async function render(returnUrl?: string) {
    const s = setup(SignUp);
    if (returnUrl) s.fixture.componentRef.setInput('returnUrl', returnUrl);
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    const inputs = [...s.el.querySelectorAll('input')] as HTMLInputElement[];
    inputs[0].value = 'new@example.test'; inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'correct horse battery'; inputs[1].dispatchEvent(new Event('input'));
    return { ...s, inputs };
  }

  it('asks only for an email and a password, with no guest results to move', async () => {
    const s = await render();
    s.http.expectNone('/api/auth/me');
    expect(s.el.querySelector('input[type=checkbox]')).toBeNull();
    expect(s.inputs.length).toBe(2);
  });

  it('creates the account and goes back to the page that asked for a sign-in', async () => {
    const s = await render('/exams/ccao-f/sets/t1');
    click(buttonByText(s.el, 'Create account'));
    const req = s.http.expectOne('/api/auth/sign-up');
    expect(req.request.body).toEqual({ email: 'new@example.test', password: 'correct horse battery' });
    req.flush({ signedIn: true, email: 'new@example.test', owner: 'user:1' }, { status: 201, statusText: 'Created' });
    await s.fixture.whenStable();
    expect(s.navigateByUrl).toHaveBeenCalledWith('/exams/ccao-f/sets/t1');
  });

  it('shows the reason when the account can\'t be made', async () => {
    const s = await render();
    click(buttonByText(s.el, 'Create account'));
    s.http.expectOne('/api/auth/sign-up').flush(
      { message: 'An account with this email already exists. Sign in instead.', code: 'email-taken' },
      { status: 409, statusText: 'Conflict' });
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    expect(s.el.querySelector('[role=alert]')?.textContent).toContain('already exists');
    expect(s.navigateByUrl).not.toHaveBeenCalled();
  });

  it('says the password rule before sending', async () => {
    const s = await render();
    expect(s.el.textContent).toContain('At least 10 characters');
  });
});
