import { Results } from './results';
import { attempt } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('Results', () => {
  async function render() {
    const s = setup(Results);
    s.fixture.componentRef.setInput('attemptId', '7');
    s.fixture.detectChanges();
    s.http.expectOne('/api/attempts/7').flush(attempt);
    await s.fixture.whenStable();
    return s;
  }

  it('shows the score and the result for each domain', async () => {
    const { el } = await render();
    expect(el.querySelector('.big')?.textContent).toContain('50%');
    expect(el.textContent).toContain('1 of 2 right');
    expect(el.textContent).toContain('Task definition and prompting');
  });

  it('reviews every answer with its label, the right answer and its sources', async () => {
    const { el } = await render();
    const reviews = el.querySelectorAll('.rv');
    expect(reviews.length).toBe(2);
    expect(reviews[0].querySelector('.tag')?.textContent).toContain('answer backed by the linked official page');
    expect(reviews[0].textContent).toContain('Supported by:');
    expect(reviews[1].querySelector('.tag')?.textContent).toContain('not yet backed by an official source');
    expect(reviews[1].textContent).toContain('Background:');
    expect(reviews[1].textContent).toContain('Not answered');
    expect(reviews[1].textContent).toContain('Right answer');
    expect(reviews[1].textContent).toContain('Beta');
  });

  it('says on each answer whether the site owner has checked that question', async () => {
    const { el } = await render();
    const reviews = el.querySelectorAll('.rv');
    expect(reviews[0].querySelector('.owner')?.textContent?.trim()).toBe('Owner-checked');
    expect(reviews[1].querySelector('.owner')?.textContent?.trim()).toBe('Not owner-checked');
  });

  it('says there is no such result when the address has a bad number', async () => {
    const s = setup(Results);
    s.fixture.componentRef.setInput('attemptId', 'abc');
    s.fixture.detectChanges();
    s.http.expectOne('/api/attempts/abc').flush({ message: 'bad' }, { status: 400, statusText: 'Bad Request' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('There is no saved attempt with that number.');
  });
});
