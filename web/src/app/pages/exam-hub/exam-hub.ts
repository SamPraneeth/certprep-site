import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Attempt, Exam, Source } from '../../api/models';
import { Auth } from '../../core/auth';
import { DayPipe } from '../../shared/day.pipe';

@Component({
  selector: 'app-exam-hub',
  imports: [RouterLink, DayPipe],
  template: `
    @if (error()) {
      <div class="wrap pad"><h1>Exam not found</h1><p>{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p></div>
    }
    @if (exam(); as e) {
      <div class="band">
        <div class="wrap">
          <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a routerLink="/">Exams</a></li><li>{{ e.shortName }}</li></ol></nav>
          <span class="small">{{ e.vendor }} · {{ e.code }}</span>
          <h1>{{ e.name }}</h1>
        </div>
      </div>
      <div class="wrap pad">
        @if (e.eligibility; as el) {
          <div class="banner info" role="note">
            <strong>Who can take this exam:</strong> {{ el.text }}
            @if (el.url) {<a [href]="el.url" target="_blank" rel="noopener noreferrer">Read Anthropic's eligibility page</a>.}
            @if (el.notEligibleText) {
              <br />{{ el.notEligibleText }}
              @if (el.notEligibleUrl) {<a [href]="el.notEligibleUrl" target="_blank" rel="noopener noreferrer">{{ el.notEligibleLabel }}</a>.}
            }
            Anyone can use the practice questions here.
          </div>
        }

        <dl class="facts">
          <div><dt>Exam version</dt><dd>{{ e.version }}@if (e.effectiveOn) {, in effect from {{ e.effectiveOn | day }}}</dd></div>
          <div><dt>Retirement date</dt><dd>@if (e.retiresOn) {{{ e.retiresOn | day }}. }{{ e.retiresNote }}</dd></div>
          <div><dt>Questions</dt><dd>
            @if (e.questionCount) {{{ e.questionCount }}@if (e.scoredCount) { ({{ e.scoredCount }} scored)}}
            @else {{{ e.questionCountNote || 'Not confirmed yet' }}}
            @if (factSource('question-count'); as s) {<span class="small"> (source: <a [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }}</a>@if (s.checkedOn) {, checked {{ s.checkedOn | day }}})</span>}
          </dd></div>
          <div><dt>Time</dt><dd>{{ e.minutes }} minutes
            @if (factSource('minutes'); as s) {<span class="small"> (source: <a [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }}</a>@if (s.checkedOn) {, checked {{ s.checkedOn | day }}})</span>}
          </dd></div>
          @if (e.passing) {<div><dt>Passing score</dt><dd>{{ e.passing }}</dd></div>}
          @if (e.price) {<div><dt>Price</dt><dd>{{ e.price }}</dd></div>}
          @if (e.delivery) {<div><dt>Delivery</dt><dd>{{ e.delivery }}</dd></div>}
          @if (e.questionTypes) {<div><dt>Question types</dt><dd>{{ e.questionTypes }}</dd></div>}
        </dl>
        @if (e.factsCheckedOn) {
          <p class="small">Exam facts last checked {{ e.factsCheckedOn | day }}. Confirm them with {{ e.vendor }} before you book.</p>
        }

        @if (e.retired) {
          <div class="banner warn" role="note">This exam version retired@if (e.retiresOn) { on {{ e.retiresOn | day }}}, so it
            takes no new mock exams or practice. Earlier results can still be opened.</div>
        } @else {
        <h2>Mock exams</h2>
        <div class="list">
          @for (s of e.sets ?? []; track s.id) {
            <a class="card row" [routerLink]="['/exams', e.id, 'sets', s.id]">
              <h3>{{ s.name }}</h3>
              <p>{{ s.questionCount }} questions · {{ s.minutes }} minutes</p>
              @if (s.description) {<p class="small">{{ s.description }}</p>}
            </a>
          }
        </div>

        <h2>Practice one domain</h2>
        <p class="small">Ten questions from one domain, with the answer and its sources after each one.</p>
        <div class="grid3">
          @for (d of e.domains ?? []; track d.id) {
            <a class="card" [routerLink]="['/exams', e.id, 'practice', d.id]">
              <h3>{{ d.id }}. {{ d.name }}</h3>
              @if (d.weight) {<p class="small">{{ d.weight }}% of the exam</p>}
            </a>
          }
        </div>
        }

        @if (attempts().length) {
          <h2>{{ auth.state()?.signedIn ? 'Your recent results' : 'Your results in this browser' }}</h2>
          @if (!auth.state()?.signedIn) {
            <p class="small">You're not signed in, so these are kept for this browser only.
              <a routerLink="/sign-up" [queryParams]="{ returnUrl: '/exams/' + e.id }">Create an account</a> to keep them with you.</p>
          }
          <ul class="links">
            @for (a of attempts(); track a.id) {
              <li><a [routerLink]="['/results', a.id]">{{ a.setName || a.domainName + ' practice' }}: {{ a.percent }}%</a>
                <span class="small"> · {{ a.finishedAt | day }}</span></li>
            }
          </ul>
        }

        @if (referenceSources().length) {
          <h2>Official sources</h2>
          <ul class="links">
            @for (s of referenceSources(); track $index) {
              <li>@if (s.url) {<a [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }}</a>} @else {{{ s.label }}}</li>
            }
          </ul>
        }
        <p class="mt"><a routerLink="/exam-day">Exam-day checklist and rules</a></p>
      </div>
    }
  `,
})
export class ExamHub implements OnInit {
  readonly examId = input.required<string>();
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly attempts = signal<Attempt[]>([]);
  protected readonly error = signal('');
  protected readonly referenceSources = computed(() => (this.exam()?.sources ?? []).filter(s => s.role === 'reference'));

  ngOnInit() {
    this.api.exam(this.examId()).subscribe({
      next: e => this.exam.set(e),
      error: err => this.error.set(err.status === 404 ? 'There is no exam with that name.' : 'Couldn\'t reach the API.'),
    });
    this.api.attempts(this.examId()).subscribe({ next: a => this.attempts.set(a), error: () => this.attempts.set([]) });
  }

  protected factSource(role: string): Source | undefined {
    return this.exam()?.sources?.find(s => s.role === role && !!s.url);
  }
}
