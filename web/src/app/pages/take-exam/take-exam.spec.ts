import { TestBed } from '@angular/core/testing';
import { TakeExam } from './take-exam';
import { attempt, setQuestions } from '../../testing/fixtures';
import { buttonByText, click, setup } from '../../testing/setup';

describe('TakeExam', () => {
  beforeEach(() => localStorage.clear());

  async function start() {
    const s = setup(TakeExam);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.componentRef.setInput('setId', 't1');
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f/sets/t1/questions').flush(setQuestions);
    await s.fixture.whenStable();
    return s;
  }

  it('shows one question at a time with its label and the time left', async () => {
    const { el } = await start();
    expect(el.textContent).toContain('Question 1 of 2');
    expect(el.textContent).toContain('Stem of q1');
    expect(el.querySelector('.tag')?.textContent).toContain('answer backed by the linked official page');
    expect(el.querySelector('[role=timer]')?.textContent?.trim()).toBe('24:00');
  });

  it('sends every question to be scored and opens the results', async () => {
    const { fixture, http, el, navigate } = await start();
    click(el.querySelector('input[value="q1-b"]'));
    await fixture.whenStable();
    click(buttonByText(el, 'Next'));
    await fixture.whenStable();
    expect(el.textContent).toContain('not yet backed by an official source');
    click(buttonByText(el, 'Review and submit'));
    await fixture.whenStable();
    expect(el.textContent).toContain('1 of 2 answered');
    click(buttonByText(el, 'Submit exam'));
    await fixture.whenStable();

    const req = http.expectOne('/api/attempts');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.mode).toBe('exam');
    expect(req.request.body.setId).toBe('t1');
    expect(req.request.body.answers).toEqual([
      { questionId: 'q1', choiceIds: ['q1-b'], flagged: false },
      { questionId: 'q2', choiceIds: [], flagged: false },
    ]);
    req.flush(attempt);
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/results', 7]);
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).toBeNull();
  });

  it('keeps answers in the browser so a refresh picks up where it left off', async () => {
    const first = await start();
    click(first.el.querySelector('input[value="q1-c"]'));
    await first.fixture.whenStable();
    first.fixture.destroy();
    TestBed.resetTestingModule();

    const again = setup(TakeExam);
    again.fixture.componentRef.setInput('examId', 'ccao-f');
    again.fixture.componentRef.setInput('setId', 't1');
    again.fixture.detectChanges();
    again.http.expectNone('/api/exams/ccao-f/sets/t1/questions');
    await again.fixture.whenStable();
    expect((again.el.querySelector('input[value="q1-c"]') as HTMLInputElement).checked).toBe(true);
  });

  async function toReview(s: Awaited<ReturnType<typeof start>>) {
    click(s.el.querySelector('input[value="q1-b"]'));
    await s.fixture.whenStable();
    click(buttonByText(s.el, 'Review answers'));
    await s.fixture.whenStable();
  }

  it('lists every question as a button that says whether it is answered or flagged', async () => {
    const s = await start();
    click(buttonByText(s.el, 'Flag for review'));
    await s.fixture.whenStable();
    await toReview(s);
    const grid = [...s.el.querySelectorAll('.qgrid li button')].map(b => b.getAttribute('aria-label'));
    expect(grid).toEqual(['Question 1, answered, flagged', 'Question 2, not answered']);
    expect(s.el.querySelector('.qgrid [role=listitem]')).toBeNull();
  });

  it('offers to start over when the questions changed since this exam was started', async () => {
    const s = await start();
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush({ message: 'A chosen answer does not belong' }, { status: 400, statusText: 'Bad Request' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('questions have changed');
    click(buttonByText(s.el, 'Start over'));
    await s.fixture.whenStable();
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).toBeNull();
    s.http.expectOne('/api/exams/ccao-f/sets/t1/questions').flush(setQuestions);
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('Question 1 of 2');
  });

  it('keeps the answers locked and still marks time up when a time-up submit has to be retried', async () => {
    const s = await start();
    const comp = s.fixture.componentInstance as unknown as { submit(timeUp: boolean): void };
    comp.submit(true);
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush(null, { status: 0, statusText: 'Unknown Error' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('Your answers are still kept');
    expect((s.el.querySelector('input[value="q1-b"]') as HTMLInputElement | null)?.disabled ?? true).toBe(true);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    expect(s.http.expectOne('/api/attempts').request.body.timeUp).toBe(true);
  });
});
