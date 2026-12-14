import { ArticlePage } from './article';
import { article, claudeDetail } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('ArticlePage', () => {
  async function render() {
    const s = setup(ArticlePage);
    s.fixture.componentRef.setInput('articleId', 'ccaof-d1-prompting');
    s.fixture.detectChanges();
    s.http.expectOne('/api/articles/ccaof-d1-prompting').flush(article);
    s.http.expectOne('/api/exams/ccao-f').flush(claudeDetail);
    await s.fixture.whenStable();
    return s;
  }

  it('shows the article with its sections, review label and sources', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Writing prompts');
    expect(el.textContent).toContain('5 min read · Not yet reviewed');
    expect(el.querySelector('article .tag')?.textContent).toContain('AI-generated draft · not yet checked');
    const h2 = [...el.querySelectorAll('article h2')].map(h => h.textContent?.trim());
    expect(h2).toEqual(['What a strong prompt contains', 'Diagnosing a weak answer', 'Sources']);
    expect(el.querySelectorAll('article li').length).toBe(3);
    expect(el.textContent).toContain('CCAO-F exam guide v1.1');
    expect(el.querySelector('article a[href="https://platform.claude.com/docs/x"]')).not.toBeNull();
  });

  it('links back to the knowledge base and to practice for its domain', async () => {
    const { el } = await render();
    const links = [...el.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(links).toContain('/exams/ccao-f/articles');
    expect(links).toContain('/exams/ccao-f/practice/1');
  });

  it('says so when there is no such article', async () => {
    const s = setup(ArticlePage);
    s.fixture.componentRef.setInput('articleId', 'nope');
    s.fixture.detectChanges();
    s.http.expectOne('/api/articles/nope').flush({ message: 'No article' }, { status: 404, statusText: 'Not Found' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('There is no article with that name.');
  });
});
