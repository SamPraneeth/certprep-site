import { TestBed } from '@angular/core/testing';
import { MyResults } from './my-results';
import { attempt } from '../../testing/fixtures';
import { setup } from '../../testing/setup';
import { Auth } from '../../core/auth';

describe('MyResults', () => {
  async function render(signedIn: boolean) {
    const s = setup(MyResults);
    TestBed.inject(Auth).state.set(signedIn ? { signedIn, email: 'a@example.test', guestResults: 0 } : { signedIn, guestResults: 1 });
    s.fixture.detectChanges();
    s.http.expectOne('/api/attempts').flush([attempt]);
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    return s;
  }

  it('lists the account\'s results when signed in', async () => {
    const { el } = await render(true);
    expect(el.querySelector('h1')?.textContent).toContain('Your results');
    expect(el.querySelector('a[href="/results/7"]')?.textContent).toContain('Test 1');
    expect(el.textContent).not.toContain('Create an account');
  });

  it('says guest results stay in this browser and offers an account', async () => {
    const { el } = await render(false);
    expect(el.querySelector('h1')?.textContent).toContain('Results saved in this browser');
    expect(el.textContent).toContain('Create an account');
  });
});
