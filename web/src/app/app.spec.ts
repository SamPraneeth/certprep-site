import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] }).compileComponents();
  });

  it('shows the site name, the main links and the AI-generated notice', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('header')?.textContent).toContain('CertPath');
    const links = [...el.querySelectorAll('header nav a')].map(a => a.textContent?.trim());
    expect(links).toEqual(['Exams', 'Exam day']);
    expect(el.querySelector('footer')?.textContent).toContain('AI-generated');
    expect(el.querySelector('footer')?.textContent).toContain('not affiliated with Anthropic or AWS');
  });

  it('has a route for every page and a not-found page', () => {
    const paths = routes.map(r => r.path);
    expect(paths).toEqual(['', 'exams/:examId', 'exams/:examId/sets/:setId', 'exams/:examId/practice/:domainId',
      'exams/:examId/study', 'exams/:examId/articles', 'articles/:articleId', 'exams/:examId/examples',
      'results/:attemptId', 'exam-day', '**']);
    expect(routes.every(r => !!r.title)).toBe(true);
  });
});
