import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Attempt } from '../../api/models';
import { Auth } from '../../core/auth';
import { duration } from '../../core/format';
import { DayPipe } from '../../shared/day.pipe';
import { QuestionLabel } from '../../shared/question-label';
import { SourceLine } from '../../shared/source-line';

@Component({
  selector: 'app-results',
  imports: [RouterLink, DayPipe, QuestionLabel, SourceLine],
  template: `
    @if (error()) {
      <div class="wrap pad"><h1>Result not found</h1><p>{{ error() }}</p>
        @if (missing() && !auth.state()?.signedIn) {
          <p>If you took it while signed in, <a routerLink="/sign-in" [queryParams]="{ returnUrl: '/results/' + attemptId() }">sign in</a> to see it.</p>
        }
        <p><a routerLink="/results">Your results</a> · <a routerLink="/">Back to all exams</a></p></div>
    }
    @if (attempt(); as a) {
      <div class="band">
        <div class="wrap">
          <div class="score">
            <div class="big">{{ a.percent }}%</div>
            <div>
              <h1>{{ a.mode === 'exam' ? a.setName : a.domainName + ' practice' }}</h1>
              <p>{{ a.correct }} of {{ a.total }} right · {{ time(a.seconds) }}{{ a.timeUp ? ' · time ran out' : '' }}</p>
              <p class="small">{{ a.examName }}, exam version {{ a.examVersion }} · {{ a.finishedAt | day }}</p>
            </div>
          </div>
          <div class="acts">
            @if (a.mode === 'exam') {
              <a class="btn main" [routerLink]="['/exams', a.examId, 'sets', a.setId]">Take it again</a>
            } @else {
              <a class="btn main" [routerLink]="['/exams', a.examId, 'practice', a.domainId]">Practise again</a>
            }
            <a class="btn" [routerLink]="['/exams', a.examId]">Back to the exam</a>
          </div>
        </div>
      </div>
      <div class="wrap pad">
        <h2>By domain</h2>
        <div class="table">
          <div class="tr th"><span>Domain</span><span>Right</span><span>Score</span><span></span></div>
          @for (d of a.domains; track d.domainId) {
            <div class="tr">
              <span>{{ d.domainId }}. {{ d.name }}</span><span>{{ d.correct }} of {{ d.total }}</span>
              <span><span class="meter" aria-hidden="true"><i [style.width.%]="d.percent"></i></span> {{ d.percent }}%</span>
              <a class="btn sm" [routerLink]="['/exams', a.examId, 'practice', d.domainId]">Practise</a>
            </div>
          }
        </div>

        <h2>Review your answers</h2>
        @for (r of a.answers ?? []; track r.questionId; let i = $index) {
          <section class="rv">
            <p class="qhead"><span>Question {{ i + 1 }} · {{ r.domainName }}</span>
              <span><app-question-label [label]="r.label" />
                @if (r.flagged) {<span class="verdict">Flagged</span>}
                <span class="verdict" [class.ok]="r.correct" [class.no]="!r.correct">{{ r.correct ? 'Right' : 'Wrong' }}</span></span></p>
            @if (!r.stillInBank) {<p class="small">This question has since been taken out of the question bank.</p>}
            @if (r.role; as role) {<p class="small"><strong>Your role: {{ role.title }}.</strong> {{ role.text }}</p>}
            <p class="stem">{{ r.stem }}</p>
            @if (!r.chosenChoiceIds.length) {<p><strong>Not answered.</strong></p>}
            @for (c of r.choices; track c.id) {
              @let picked = r.chosenChoiceIds.includes(c.id);
              @let right = r.correctChoiceIds.includes(c.id);
              @if (picked || right) {
                <div class="ro" [class.ok]="right" [class.no]="picked && !right">
                  <em>{{ picked && right ? 'Your answer · right' : picked ? 'Your answer' : 'Right answer' }}</em>{{ c.text }}
                </div>
              }
            }
            <p class="why">{{ r.explanation }}</p>
            <app-source-line [source]="r.source" [evidenceHeading]="r.evidenceHeading" [evidence]="r.evidence" />
          </section>
        }
      </div>
    }
  `,
})
export class Results implements OnInit {
  readonly attemptId = input.required<string>();
  private readonly api = inject(Api);
  protected readonly attempt = signal<Attempt | null>(null);
  protected readonly auth = inject(Auth);
  protected readonly error = signal('');
  protected readonly missing = signal(false);
  protected readonly time = duration;

  ngOnInit() {
    this.api.attempt(this.attemptId()).subscribe({
      next: a => this.attempt.set(a),
      error: err => {
        this.missing.set(err.status === 404);
        this.error.set(err.status === 404
          ? 'There is no result with that number that you can open. It may not exist, or it was saved by someone else.'
          : err.status === 400 ? 'There is no saved attempt with that number.' : 'Couldn\'t reach the API.');
      },
    });
  }
}
