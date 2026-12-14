import { TestBed } from '@angular/core/testing';
import { StudyGuide } from './study-guide';
import { articleSummaries, claudeDetail } from '../../testing/fixtures';
import { click, setup } from '../../testing/setup';

describe('StudyGuide', () => {
  beforeEach(() => localStorage.clear());

  async function render() {
    const s = setup(StudyGuide);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f').flush(claudeDetail);
    s.http.expectOne('/api/exams/ccao-f/articles').flush(articleSummaries);
    await s.fixture.whenStable();
    return s;
  }

  it('keeps the Claude eligibility banner and lists every domain with its tasks and article', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')?.textContent).toContain('Claude Associate study guide');
    expect(el.querySelector('.banner.info')?.textContent).toContain('Claude Partner Network');
    const domains = el.querySelectorAll('.card.study');
    expect(domains.length).toBe(2);
    expect(domains[0].textContent).toContain('1.1');
    expect(domains[0].textContent).toContain('Prompt construction');
    expect(domains[0].textContent).toContain('15% of the exam');
    const read = domains[0].querySelector('a[href="/articles/ccaof-d1-prompting"]');
    expect(read?.textContent).toContain('Writing prompts');
    expect(domains[0].querySelector('a[href="/exams/ccao-f/practice/1"]')).not.toBeNull();
  });

  it('links the two-week plan to the exam-day page', async () => {
    const { el } = await render();
    expect(el.querySelector('.loop')?.textContent).toContain('Days 11 to 14');
    expect(el.querySelector('.loop a[href="/exam-day"]')).not.toBeNull();
  });

  it('remembers ticked tasks in this browser and counts them', async () => {
    const { el, fixture } = await render();
    expect(el.textContent).toContain('0 of 1 tasks ticked');
    click(el.querySelector('input[type=checkbox]'));
    await fixture.whenStable();
    expect(el.textContent).toContain('1 of 1 tasks ticked');
    expect(JSON.parse(localStorage.getItem('certprep.study.v1')!)).toEqual({ 'ccao-f:1.1': true });

    TestBed.resetTestingModule();
    const again = await render();
    expect((again.el.querySelector('input[type=checkbox]') as HTMLInputElement).checked).toBe(true);
  });
});
