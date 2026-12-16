import { TestBed } from '@angular/core/testing';
import { Practice } from './practice';
import { Auth } from '../../core/auth';
import { attempt, check, question } from '../../testing/fixtures';
import { buttonByText, click, setup } from '../../testing/setup';

describe('Practice', () => {
  it('checks each answer, shows why with its sources, then saves the quiz', async () => {
    const { fixture, http, el, navigate } = setup(Practice);
    fixture.componentRef.setInput('examId', 'ccao-f');
    fixture.componentRef.setInput('domainId', '1');
    fixture.detectChanges();
    http.expectOne('/api/exams/ccao-f/domains/1/practice?count=10').flush([question('q1')]);
    await fixture.whenStable();

    expect(el.textContent).toContain('Question 1 of 1');
    click(el.querySelector('input[value="q1-a"]'));
    await fixture.whenStable();
    click(buttonByText(el, 'Check answer'));
    const checkReq = http.expectOne('/api/questions/q1/check');
    expect(checkReq.request.body).toEqual({ choiceIds: ['q1-a'] });
    checkReq.flush(check(true));
    await fixture.whenStable();

    const feedback = el.querySelector('.feedback') as HTMLElement;
    expect(feedback.textContent).toContain('Right.');
    expect(feedback.textContent).toContain('Because the first choice names the audience.');
    expect(feedback.textContent).toContain('Supported by:');

    click(buttonByText(el, 'See my results'));
    const save = http.expectOne('/api/attempts');
    expect(save.request.body).toEqual(expect.objectContaining({
      examId: 'ccao-f', mode: 'practice', domainId: '1',
      answers: [{ questionId: 'q1', choiceIds: ['q1-a'], flagged: false }],
    }));
    save.flush({ ...attempt, mode: 'practice' });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/results', 7]);
  });

  it('says why when the exam has retired', async () => {
    const { fixture, http, el } = setup(Practice);
    fixture.componentRef.setInput('examId', 'ccao-f');
    fixture.componentRef.setInput('domainId', '1');
    fixture.detectChanges();
    http.expectOne('/api/exams/ccao-f/domains/1/practice?count=10').flush(
      { message: 'This exam version retired on 2026-12-01, so it takes no new attempts.', code: 'exam-retired' },
      { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('retired on 2026-12-01');
  });

  it('says when the sign-in ended and offers to sign in again', async () => {
    const { fixture, http, el } = setup(Practice);
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'me@example.test', owner: 'user:1' });
    fixture.componentRef.setInput('examId', 'ccao-f');
    fixture.componentRef.setInput('domainId', '1');
    fixture.detectChanges();
    http.expectOne('/api/exams/ccao-f/domains/1/practice?count=10').flush([question('q1')]);
    await fixture.whenStable();
    click(el.querySelector('input[value="q1-a"]'));
    await fixture.whenStable();
    click(buttonByText(el, 'Check answer'));
    http.expectOne('/api/questions/q1/check').flush(check(true));
    await fixture.whenStable();
    click(buttonByText(el, 'See my results'));
    const first = http.expectOne('/api/attempts');
    expect(first.request.body.forAccount).toBeUndefined();
    first.flush({ message: 'Sign in first.', code: 'sign-in-needed' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/me').flush({ signedIn: false });
    await fixture.whenStable();
    expect(el.textContent).toContain('You were signed out, so this quiz wasn\'t saved');
    expect(el.textContent).not.toContain('in this browser only');
    const link = el.querySelector('a[href^="/sign-in"]') as HTMLAnchorElement;
    expect(decodeURIComponent(link.getAttribute('href')!)).toContain('returnUrl=/exams/ccao-f/practice/1');
  });

  it('says so when the sign-in ended while checking an answer', async () => {
    const { fixture, http, el } = setup(Practice);
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'me@example.test', owner: 'user:1' });
    fixture.componentRef.setInput('examId', 'ccao-f');
    fixture.componentRef.setInput('domainId', '1');
    fixture.detectChanges();
    http.expectOne('/api/exams/ccao-f/domains/1/practice?count=10').flush([question('q1')]);
    await fixture.whenStable();
    click(el.querySelector('input[value="q1-a"]'));
    await fixture.whenStable();
    click(buttonByText(el, 'Check answer'));
    http.expectOne('/api/questions/q1/check').flush({ code: 'sign-in-needed' }, { status: 401, statusText: 'Unauthorized' });
    http.expectOne('/api/auth/me').flush({ signedIn: false });
    await fixture.whenStable();
    expect(el.textContent).toContain('You were signed out');
    expect(el.querySelector('a[href^="/sign-in"]')).not.toBeNull();
    expect([...el.querySelectorAll('button')].some(b => b.textContent?.includes('Check answer'))).toBe(false);
  });
});
