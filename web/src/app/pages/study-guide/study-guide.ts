import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { ArticleSummary, Domain, Exam } from '../../api/models';
import { EligibilityBanner } from '../../shared/eligibility-banner';
import { StatusTag } from '../../shared/status-tag';

const KEY = 'certprep.study.v1';

function loadTicks(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

/** Every task in the official exam guide, by domain, with its article and a practice link. Ticks stay in this browser. */
@Component({
  selector: 'app-study-guide',
  imports: [RouterLink, EligibilityBanner, StatusTag],
  template: `
    <div class="wrap pad">
      @if (error()) {<h1>Study guide</h1><p class="banner warn" role="alert">{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p>}
      @if (exam(); as e) {
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a routerLink="/">Exams</a></li>
          <li><a [routerLink]="['/exams', e.id]">{{ e.shortName }}</a></li><li>Study guide</li></ol></nav>
        <h1>{{ e.shortName }} study guide</h1>
        @if (e.eligibility; as el) {<app-eligibility-banner [eligibility]="el" />}
        <p class="lead">Every task statement in the official exam guide (version {{ e.version }}), in order. Tick a task
          when you can explain it and get its practice questions right. Ticks are kept in this browser only.</p>
        <p><span class="meter" aria-hidden="true"><i [style.width.%]="total() ? done() / total() * 100 : 0"></i></span>
          <b>{{ done() }} of {{ total() }}</b> tasks ticked</p>

        <h2>A simple two-week plan</h2>
        <ol class="loop">
          <li><b>Days 1 to 4.</b> Read one domain article a day and do its practice quiz.</li>
          <li><b>Day 5.</b> Take a short test and note your weakest domain.</li>
          <li><b>Days 6 to 10.</b> Work through the remaining domains, worst first, and the
            <a [routerLink]="['/exams', e.id, 'examples']">worked examples</a>.</li>
          <li><b>Days 11 to 14.</b> Take a full-length mock, review every miss, then take the second one. Read the
            <a routerLink="/exam-day">exam-day checklist</a>.</li>
        </ol>

        @for (d of e.domains ?? []; track d.id) {
          <section class="card study">
            <h2 class="h3">{{ d.id }}. {{ d.name }}@if (d.weight) { <span class="small">{{ d.weight }}% of the exam</span>}</h2>
            <ul class="ticks">
              @for (t of d.tasks; track t.id) {
                <li><label><input type="checkbox" [checked]="!!ticks()[e.id + ':' + t.id]" (change)="tick(e.id + ':' + t.id, $event)" />
                  <span><b>{{ t.id }}</b> {{ t.name }}</span></label></li>
              }
            </ul>
            <p class="small">
              @if (articleFor(d); as a) {Read: <a [routerLink]="['/articles', a.id]">{{ a.title }}</a> <app-status-tag [status]="a.status" /> · }
              @else {No article for this domain yet · }
              <a [routerLink]="['/exams', e.id, 'practice', d.id]">Practice this domain</a>
            </p>
          </section>
        }
      }
    </div>
  `,
})
export class StudyGuide implements OnInit {
  readonly examId = input.required<string>();
  private readonly api = inject(Api);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly articles = signal<ArticleSummary[]>([]);
  protected readonly ticks = signal<Record<string, boolean>>(loadTicks());
  protected readonly error = signal('');
  protected readonly total = computed(() => (this.exam()?.domains ?? []).reduce((n, d) => n + d.tasks.length, 0));
  protected readonly done = computed(() => {
    const e = this.exam();
    return (e?.domains ?? []).reduce((n, d) => n + d.tasks.filter(t => this.ticks()[e!.id + ':' + t.id]).length, 0);
  });

  ngOnInit() {
    this.api.exam(this.examId()).subscribe({
      next: e => this.exam.set(e),
      error: err => this.error.set(err.status === 404 ? 'There is no exam with that name.' : 'Couldn\'t reach the API.'),
    });
    this.api.articles(this.examId()).subscribe({ next: a => this.articles.set(a), error: () => this.articles.set([]) });
  }

  protected articleFor(d: Domain): ArticleSummary | undefined {
    return this.articles().find(a => a.domainId === d.id);
  }

  protected tick(key: string, event: Event) {
    const next = { ...this.ticks() };
    if ((event.target as HTMLInputElement).checked) next[key] = true; else delete next[key];
    this.ticks.set(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the tick still shows until the page is closed.
    }
  }
}
