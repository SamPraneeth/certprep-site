import { Examples } from './examples';
import { claudeDetail, workedExamples } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('Examples', () => {
  it('shows each worked example as the weak version, the better one, and why', async () => {
    const s = setup(Examples);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f').flush(claudeDetail);
    s.http.expectOne('/api/exams/ccao-f/examples').flush(workedExamples);
    await s.fixture.whenStable();

    const ex = s.el.querySelector('section.card.ex') as HTMLElement;
    expect(ex.querySelector('h2')?.textContent).toContain('Rewriting a vague prompt');
    expect(ex.textContent).toContain('Domain 1 · Prompt construction');
    expect(ex.querySelector('.before')?.textContent).toContain('Write something. Make it really good.');
    expect(ex.querySelector('.after')?.textContent).toContain('Write a 120-word email');
    expect(ex.textContent).toContain('Why: The rewrite names the reader');
    expect(ex.querySelector('.tag')?.textContent).toContain('AI-generated draft · not yet checked');
    expect(ex.querySelector('a[href="/exams/ccao-f/practice/1"]')).not.toBeNull();
  });
});
