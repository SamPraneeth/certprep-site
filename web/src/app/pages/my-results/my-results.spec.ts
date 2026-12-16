import { TestBed } from '@angular/core/testing';
import { MyResults } from './my-results';
import { attempt } from '../../testing/fixtures';
import { setup } from '../../testing/setup';
import { Auth } from '../../core/auth';

describe('MyResults', () => {
  async function render() {
    const s = setup(MyResults);
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    s.fixture.detectChanges();
    s.http.expectOne('/api/attempts').flush([attempt]);
    await s.fixture.whenStable();
    s.fixture.detectChanges();
    return s;
  }

  it('lists the account\'s results when signed in', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Your results');
    expect(el.querySelector('a[href="/results/7"]')?.textContent).toContain('Test 1');
    expect(el.textContent).not.toContain('Create an account');
    expect(el.textContent).not.toContain('in this browser');
  });

});
