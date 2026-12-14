import { ExamDayPage } from './exam-day';
import { examDay } from '../../testing/fixtures';
import { setup } from '../../testing/setup';

describe('ExamDayPage', () => {
  it('links every item to the vendor policy with the date it was last checked', async () => {
    const { fixture, http, el } = setup(ExamDayPage);
    fixture.detectChanges();
    http.expectOne('/api/exam-day').flush(examDay);
    await fixture.whenStable();

    expect(el.textContent).toContain('A week before');
    expect(el.textContent).toContain('Leaving the webcam view or standing up');
    expect(el.textContent).toContain('Last checked Dec 13, 2026');
    expect(el.textContent).toContain('confirm with the vendor');
    const hrefs = [...el.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs).toContain('https://www.pearsonvue.com/us/en/onvue/requirements.html');
    expect(hrefs).toContain('https://aws.amazon.com/certification/policies/during-testing');
  });
});
