import { ExamHub } from './exam-hub';
import { attempt, claudeDetail } from '../../testing/fixtures';
import { setup } from '../../testing/setup';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../../core/auth';

describe('ExamHub', () => {
  async function render(detail = claudeDetail, signedIn = false) {
    const s = setup(ExamHub);
    TestBed.inject(Auth).state.set({ signedIn, email: signedIn ? 'a@example.test' : undefined, guestResults: 1 });
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f').flush(detail);
    s.http.expectOne('/api/attempts?examId=ccao-f').flush([{ ...attempt, answers: undefined }]);
    await s.fixture.whenStable();
    return s;
  }

  it('puts the Claude eligibility banner at the top, pointing others to Claude Academy', async () => {
    const { el } = await render();
    const banner = el.querySelector('.banner.info') as HTMLElement;
    expect(banner.textContent).toContain('Only people who work at organizations in the Claude Partner Network can take this exam.');
    expect(banner.textContent).toContain('certificate of completion');
    const academy = [...banner.querySelectorAll('a')].find(a => a.textContent?.includes('Browse Claude Academy courses'));
    expect(academy?.getAttribute('href')).toBe('https://academy.claude.com/');
    expect(banner.textContent).toContain('Anyone can use the practice questions here.');
  });

  it('shows the question-count note with its source instead of a number', async () => {
    const { el } = await render();
    const facts = el.querySelector('.facts') as HTMLElement;
    expect(facts.textContent).toContain('Not stated on Anthropic\'s certification pages yet');
    expect(facts.textContent).toContain('Anthropic certification FAQ');
    expect(facts.textContent).toContain('No retirement date announced');
  });

  it('lists the sets to take and the domains to practise', async () => {
    const { el } = await render();
    const links = [...el.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(links).toContain('/exams/ccao-f/sets/full1');
    expect(links).toContain('/exams/ccao-f/practice/1');
    expect(el.textContent).toContain('70 questions');
    expect(el.textContent).toContain('Test 1: 50%');
  });

  it('says when the exam has retired and offers no new mock or practice', async () => {
    const { el } = await render({ ...claudeDetail, retiresOn: '2026-12-01', retired: true });
    expect(el.querySelector('.banner.warn')?.textContent).toContain('retired');
    const links = [...el.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(links).not.toContain('/exams/ccao-f/sets/full1');
    expect(links).not.toContain('/exams/ccao-f/practice/1');
    expect(links).toContain('/results/7');
  });

  it("says a guest's recent attempts are kept in this browser", async () => {
    const s = await render();
    s.fixture.detectChanges();
    expect(s.el.textContent).toContain('Your results in this browser');
    expect(s.el.textContent).not.toContain('Your recent attempts');
  });

  it("calls them the account's results when signed in", async () => {
    const s = await render(claudeDetail, true);
    s.fixture.detectChanges();
    expect(s.el.textContent).toContain('Your recent results');
    expect(s.el.textContent).not.toContain('in this browser');
  });
});
