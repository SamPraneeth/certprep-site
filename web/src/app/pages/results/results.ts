import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Attempt } from '../../api/models';
import { duration } from '../../core/format';
import { DayPipe } from '../../shared/day.pipe';
import { QuestionLabel } from '../../shared/question-label';
import { SourceLine } from '../../shared/source-line';

@Component({
  selector: 'app-results',
  imports: [RouterLink, DayPipe, QuestionLabel, SourceLine],
  template: `
    @if (error()) {
      <div class="wrap pad"><h1>Result not found</h1><p>{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p></div>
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
              <a class="btn main" [routerLink]="['/exams', a.examId, 'practice', a.domainId]">Practice again</a>
            }
            <a class="btn" [routerLink]="['/exams', a.examId]">Back to the exam</a>
          </div>
        </div>
      </div>
      <div class="wrap pad">
        <h2>By domain</h2>
        <div class="card flush">
          <table class="domains">
            <thead><tr><th scope="col">Domain</th><th scope="col">Right</th><th scope="col">Score</th><th scope="col"><span class="sr">Practice</span></th></tr></thead>
            <tbody>
              @for (d of a.domains; track d.domainId) {
                <tr>
                  <th scope="row">{{ d.domainId }}. {{ d.name }}</th>
                  <td class="num">{{ d.correct }} of {{ d.total }}</td>
                  <td class="num"><span class="meter" aria-hidden="true"><i [style.width.%]="d.percent"></i></span>{{ d.percent }}%</td>
                  <td class="act"><a class="btn sm" [routerLink]="['/exams', a.examId, 'practice', d.domainId]">Practice<span class="sr"> {{ d.domainId }}. {{ d.name }}</span></a></td>
                </tr>
              }
            </tbody>
          </table>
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
  protected readonly error = signal('');
  protected readonly time = duration;

  ngOnInit() {
    this.api.attempt(this.attemptId()).subscribe({
      next: a => this.attempt.set(a),
      error: err => this.error.set(err.status === 404 || err.status === 400 ? 'There is no saved attempt with that number.' : 'Couldn\'t reach the API.'),
    });
  }
}
