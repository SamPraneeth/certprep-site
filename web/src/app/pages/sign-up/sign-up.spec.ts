import { SignUp } from './sign-up';
import { buttonByText, click, setup } from '../../testing/setup';

describe('SignUp', () => {
  async function render(guestResults: number) {
    const s = setup(SignUp);
    s.fixture.detectChanges();
    s.http.expectOne('/api/auth/me').flush({ signedIn: false, guestResults });
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    const inputs = [...s.el.querySelectorAll('input')] as HTMLInputElement[];
    inputs[0].value = 'new@example.test'; inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'correct horse battery'; inputs[1].dispatchEvent(new Event('input'));
    return { ...s, inputs };
  }

  it('offers no move when this browser has no guest results', async () => {
    const { el } = await render(0);
    expect(el.querySelector('input[type=checkbox]')).toBeNull();
  });

  it('offers to move guest results, unticked, and sends the choice', async () => {
    const s = await render(3);
    const box = s.el.querySelector('input[type=checkbox]') as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(s.el.textContent).toContain('Move the 3 results');
    click(box);
    click(buttonByText(s.el, 'Create account'));
    const req = s.http.expectOne('/api/auth/sign-up');
    expect(req.request.body).toEqual({ email: 'new@example.test', password: 'correct horse battery', moveGuestResults: true });
    req.flush({ signedIn: true, email: 'new@example.test', guestResults: 0, moved: 3 }, { status: 201, statusText: 'Created' });
    await s.fixture.whenStable();
    expect(s.navigate).toHaveBeenCalledWith(['/results']);
  });

  it('keeps guest results apart unless asked', async () => {
    const s = await render(2);
    click(buttonByText(s.el, 'Create account'));
    expect(s.http.expectOne('/api/auth/sign-up').request.body.moveGuestResults).toBe(false);
  });

  it('shows the reason when the account can\'t be made', async () => {
    const s = await render(0);
    click(buttonByText(s.el, 'Create account'));
    s.http.expectOne('/api/auth/sign-up').flush(
      { message: 'An account with this email already exists. Sign in instead.', code: 'email-taken' },
      { status: 409, statusText: 'Conflict' });
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    expect(s.el.querySelector('[role=alert]')?.textContent).toContain('already exists');
    expect(s.navigate).not.toHaveBeenCalled();
  });

  it('says the password rule before sending', async () => {
    const s = await render(0);
    expect(s.el.textContent).toContain('At least 10 characters');
  });
});
