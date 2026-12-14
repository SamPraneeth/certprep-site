import { ExamList } from './exam-list';
import { aws, claude } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('ExamList', () => {
  it('shows each exam from the API, with the Claude eligibility note and no Claude question count', async () => {
    const { fixture, http, el } = setup(ExamList);
    fixture.detectChanges();
    http.expectOne('/api/exams').flush([claude, aws]);
    await fixture.whenStable();

    const cards = el.querySelectorAll('.card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).toContain('Claude Certified Associate: Foundations');
    expect(cards[0].textContent).toContain('120 minutes on exam day. Claude Partner Network staff only.');
    expect(cards[0].textContent).not.toMatch(/\d+ questions in/);
    expect(cards[1].textContent).toContain('65 questions in 90 minutes on exam day.');
    expect(cards[0].querySelector('a')?.getAttribute('href')).toBe('/exams/ccao-f');
    http.verify();
  });

  it('says so when the API cannot be reached', async () => {
    const { fixture, http, el } = setup(ExamList);
    fixture.detectChanges();
    http.expectOne('/api/exams').flush(null, { status: 0, statusText: 'Unknown Error' });
    await fixture.whenStable();
    expect(el.textContent).toContain('Couldn\'t reach the API');
  });
});
