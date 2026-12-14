import { KnowledgeBase } from './knowledge-base';
import { articleSummaries, claudeDetail } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('KnowledgeBase', () => {
  async function render(domain?: string) {
    const s = setup(KnowledgeBase);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    if (domain) s.fixture.componentRef.setInput('domain', domain);
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f').flush(claudeDetail);
    s.http.expectOne(domain ? `/api/exams/ccao-f/articles?domain=${domain}` : '/api/exams/ccao-f/articles')
      .flush(domain ? articleSummaries.filter(a => a.domainId === domain) : articleSummaries);
    await s.fixture.whenStable();
    return s;
  }

  it('lists each article with its domain, tasks, reading time and review label', async () => {
    const { el } = await render();
    const cards = el.querySelectorAll('a.card');
    expect(cards.length).toBe(2);
    expect(cards[0].getAttribute('href')).toBe('/articles/ccaof-d1-prompting');
    expect(cards[0].textContent).toContain('Domain 1 · Prompt construction · 5 min read');
    expect(cards[0].querySelector('.tag')?.textContent).toContain('AI-generated draft · not yet checked');
    expect(cards[1].querySelector('.tag')).toBeNull();
  });

  it('filters by domain with a chip per domain', async () => {
    const { el } = await render('2');
    expect(el.querySelectorAll('a.card').length).toBe(1);
    const current = el.querySelector('.chip[aria-current=true]');
    expect(current?.textContent).toContain('2. Output evaluation');
  });
});
