import { TestBed } from '@angular/core/testing';
import { Auth } from '../../core/auth';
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
    s.http.expectOne('/api/attempts').flush({ message: 'A chosen answer does not belong', code: 'stale-questions' },
      { status: 400, statusText: 'Bad Request' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('questions have changed');
    click(buttonByText(s.el, 'Start over'));
    await s.fixture.whenStable();
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).toBeNull();
    s.http.expectOne('/api/exams/ccao-f/sets/t1/questions').flush(setQuestions);
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('Question 1 of 2');
  });

  it('keeps the answers and offers no start over for other request errors', async () => {
    const s = await start();
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush({ message: 'Question q1 is answered twice' }, { status: 400, statusText: 'Bad Request' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('Your answers are still kept');
    expect(s.el.textContent).not.toContain('questions have changed');
    expect([...s.el.querySelectorAll('button')].some(b => b.textContent?.includes('Start over'))).toBe(false);
    expect(JSON.parse(localStorage.getItem('certprep.run.ccao-f.t1')!).answers).toEqual({ q1: ['q1-b'] });
  });

  it('shows the reason when the exam has retired, and keeps the answers', async () => {
    const s = await start();
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush(
      { message: 'This exam version retired on 2026-12-01, so it takes no new attempts.', code: 'exam-retired' },
      { status: 409, statusText: 'Conflict' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('retired on 2026-12-01');
    expect([...s.el.querySelectorAll('button')].some(b => b.textContent?.includes('Start over'))).toBe(false);
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).not.toBeNull();
  });

  it('lets a retired exam be discarded so it no longer reopens', async () => {
    const s = await start();
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush(
      { message: 'This exam version retired on 2026-12-01, so it takes no new attempts.', code: 'exam-retired' },
      { status: 409, statusText: 'Conflict' });
    await s.fixture.whenStable();
    click(buttonByText(s.el, 'Discard this exam'));
    await s.fixture.whenStable();
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).toBeNull();
    expect(s.navigate).toHaveBeenCalledWith(['/exams', 'ccao-f']);
  });

  it('says why when the exam has retired before it starts', async () => {
    const s = setup(TakeExam);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.componentRef.setInput('setId', 't1');
    s.fixture.detectChanges();
    s.http.expectOne('/api/exams/ccao-f/sets/t1/questions').flush(
      { message: 'This exam version retired on 2026-12-01, so it takes no new attempts.', code: 'exam-retired' },
      { status: 409, statusText: 'Conflict' });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('retired on 2026-12-01');
    expect(s.el.querySelector('a')?.textContent).toContain('Back to the exam');
  });

  it('sends the time actually used when a failed submit is retried after the deadline', async () => {
    const s = await start();
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush(null, { status: 0, statusText: 'Unknown Error' });
    await s.fixture.whenStable();
    const later = Date.now() + 2 * 3600 * 1000;
    const now = vi.spyOn(Date, 'now').mockReturnValue(later);
    try {
      click(buttonByText(s.el, 'Submit exam'));
      await s.fixture.whenStable();
      const retry = s.http.expectOne('/api/attempts').request.body;
      expect(retry.timeUp).toBe(true);
      expect(retry.seconds).toBe(1440);
    } finally {
      now.mockRestore();
    }
  });

  it('keeps the clock running across a reload and submits as time up once the deadline has passed', async () => {
    const run = {
      examId: 'ccao-f', setId: 't1', setName: 'Test 1', questions: setQuestions.questions,
      answers: { q1: ['q1-b'] }, flags: {}, pos: 0, totalSeconds: 1440, remainingSeconds: 1200,
      deadline: Date.now() - 1000,
    };
    localStorage.setItem('certprep.run.ccao-f.t1', JSON.stringify(run));
    const s = setup(TakeExam);
    s.fixture.componentRef.setInput('examId', 'ccao-f');
    s.fixture.componentRef.setInput('setId', 't1');
    s.fixture.detectChanges();
    await s.fixture.whenStable();
    const req = s.http.expectOne('/api/attempts');
    expect(req.request.body.timeUp).toBe(true);
    expect(req.request.body.seconds).toBe(1440);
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

  it('says the result is meant for the account while signed in', async () => {
    const s = await start();
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'me@example.test', guestResults: 0 });
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    expect(s.http.expectOne('/api/attempts').request.body.forAccount).toBe(true);
  });

  it('keeps the answers and offers sign-in when the sign-in ended before submit', async () => {
    const s = await start();
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'me@example.test', guestResults: 0 });
    await toReview(s);
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    s.http.expectOne('/api/attempts').flush(
      { message: 'You were signed out.', code: 'signed-out' }, { status: 401, statusText: 'Unauthorized' });
    s.http.expectOne('/api/auth/me').flush({ signedIn: false, guestResults: 0 });
    await s.fixture.whenStable();
    expect(s.el.textContent).toContain('You were signed out, so this exam wasn\'t saved');
    const link = s.el.querySelector('a[href^="/sign-in"]') as HTMLAnchorElement;
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('returnUrl=/exams/ccao-f/sets/t1');
    expect(localStorage.getItem('certprep.run.ccao-f.t1')).not.toBeNull();
    click(buttonByText(s.el, 'Submit exam'));
    await s.fixture.whenStable();
    expect(s.http.expectOne('/api/attempts').request.body.forAccount).toBe(false);
  });
});
