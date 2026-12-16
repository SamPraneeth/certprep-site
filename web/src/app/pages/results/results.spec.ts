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

  it('puts each By domain heading above its own column', async () => {
    const { el } = await render();
    const table = el.querySelector('table.domains')!;
    expect(table).not.toBeNull();
    const heads = [...table.querySelectorAll('thead th')].map(th => th.textContent?.trim());
    expect(heads.slice(0, 3)).toEqual(['Domain', 'Right', 'Score']);
    table.querySelectorAll('thead th').forEach(th => expect(th.getAttribute('scope')).toBe('col'));
    const cells = [...table.querySelectorAll('tbody tr')[0].children].map(c => c.textContent?.replace(/\s+/g, ' ').trim());
    expect(cells[0]).toBe('1. Task definition and prompting');
    expect(cells[1]).toBe('1 of 2');
    expect(cells[2]).toBe('50%');
    expect(table.querySelector('tbody tr th')?.getAttribute('scope')).toBe('row');
  });

  it('uses American spelling and names the domain on each practice button', async () => {
    const { el } = await render();
    expect(el.textContent).not.toMatch(/practis/i);
    const link = el.querySelector('table.domains tbody a') as HTMLAnchorElement;
    expect(link.textContent?.replace(/\s+/g, ' ').trim()).toBe('Practice 1. Task definition and prompting');
    expect(link.getAttribute('href')).toBe('/exams/ccao-f/practice/1');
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

  it('says there is no such result when the address has a bad number', async () => {
    const s = setup(Results);
    s.fixture.componentRef.setInput('attemptId', 'abc');
    s.fixture.detectChanges();
    s.http.expectOne('/api/attempts/abc').flush({ message: 'bad' }, { status: 400, statusText: 'Bad Request' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('There is no saved attempt with that number.');
  });
});
