import { ExamList } from './exam-list';
import { aws, claude } from '../../testing/fixtures';
import { setup } from '../../testing/setup';
import { TestBed } from '@angular/core/testing';
import { Auth } from '../../core/auth';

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

  it('offers Sign in and Create account when signed out, since every exam needs a sign-in', async () => {
    const { fixture, http, el } = setup(ExamList);
    TestBed.inject(Auth).state.set({ signedIn: false });
    fixture.detectChanges();
    http.expectOne('/api/exams').flush([claude, aws]);
    await fixture.whenStable();
    const hero = el.querySelector('.hero') as HTMLElement;
    const links = [...hero.querySelectorAll('a')].map(a => [a.textContent?.trim(), a.getAttribute('href')]);
    expect(links).toContainEqual(['Sign in', '/sign-in']);
    expect(links).toContainEqual(['Create account', '/sign-up']);
    expect(hero.textContent).toContain('free account');
  });

  it('offers no sign-in buttons once signed in', async () => {
    const { fixture, http, el } = setup(ExamList);
    TestBed.inject(Auth).state.set({ signedIn: true, email: 'a@example.test', owner: 'user:1' });
    fixture.detectChanges();
    http.expectOne('/api/exams').flush([claude, aws]);
    await fixture.whenStable();
    expect([...el.querySelectorAll('.hero a')].map(a => a.textContent?.trim())).not.toContain('Sign in');
  });
});
