import { ExamHub } from './exam-hub';
import { attempt, claudeDetail } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('ExamHub', () => {
  async function render(detail = claudeDetail) {
    const s = setup(ExamHub);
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

  it('links to the study guide, knowledge base and worked examples', async () => {
    const { el } = await render();
    const tabs = [...el.querySelectorAll('nav.tabs a')].map(a => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(tabs).toEqual([['Study guide', '/exams/ccao-f/study'], ['Knowledge base', '/exams/ccao-f/articles'],
      ['Worked examples', '/exams/ccao-f/examples']]);
  });

  it('says on each mock how many of its questions the site owner has checked', async () => {
    const { el } = await render();
    const cards = [...el.querySelectorAll('.list .card')] as HTMLElement[];
    expect(cards[0].querySelector('.owner')?.textContent?.trim()).toBe('Not owner-checked yet');
    expect(cards[1].querySelector('.owner')?.textContent?.trim()).toBe('3 of 14 questions owner-checked');
  });

  it('says when the exam has retired and offers no new mock or practice', async () => {
    const { el } = await render({ ...claudeDetail, retiresOn: '2026-12-01', retired: true });
    expect(el.querySelector('.banner.warn')?.textContent).toContain('retired');
    const links = [...el.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(links).not.toContain('/exams/ccao-f/sets/full1');
    expect(links).not.toContain('/exams/ccao-f/practice/1');
    expect(links).toContain('/results/7');
  });
});
