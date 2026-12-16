import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { AnswerInput, CheckResult, Question } from '../../api/models';
import { isSignedOut, retiredReason } from '../../core/errors';
import { Auth } from '../../core/auth';
import { QuestionLabel } from '../../shared/question-label';
import { QuestionView } from '../../shared/question-view';
import { SourceLine } from '../../shared/source-line';

/** "Practice this domain": ten questions, each checked straight away, then saved as one attempt. */
@Component({
  selector: 'app-practice',
  imports: [RouterLink, QuestionLabel, QuestionView, SourceLine],
  template: `
    <div class="wrap run">
      @if (error()) {
        <p class="banner warn" role="alert">{{ error() }}</p>
        @if (signedOut()) {
          <p><a routerLink="/sign-in" [queryParams]="{ returnUrl: '/exams/' + examId() + '/practice/' + domainId() }">Sign in again</a></p>
        } @else {
          <p><a [routerLink]="['/exams', examId()]">Back to the exam</a></p>
        }
      }
      @if (!signedOut() && current(); as q) {
        <span class="eyebrow">Practice this domain</span>
        <h1 class="h2">{{ q.domainId }}. {{ q.domainName }}</h1>
        <div class="qhead">
          <span>Question {{ i() + 1 }} of {{ questions().length }}@if (q.taskName) { · {{ q.taskName }}}</span>
          <app-question-label [label]="q.label" />
        </div>
        <app-question-view [question]="q" [selected]="selected()" [locked]="!!result()"
                           [correctIds]="result()?.correctChoiceIds ?? null" (selectedChange)="selected.set($event)" />
        @if (result(); as r) {
          <div class="feedback" [class.ok]="r.correct" [class.no]="!r.correct" role="status">
            <strong>{{ r.correct ? 'Right.' : 'Not quite.' }}</strong> {{ r.explanation }}
            <app-source-line [source]="r.source" [evidenceHeading]="r.evidenceHeading" [evidence]="r.evidence" />
          </div>
        }
        <div class="nav">
          <span class="sp"></span>
          @if (!result()) {
            <button type="button" class="main" [disabled]="!selected().length || busy()" (click)="check()">Check answer</button>
          } @else {
            <button type="button" class="main" [disabled]="busy()" (click)="next()">
              {{ i() < questions().length - 1 ? 'Next question' : 'See my results' }}</button>
          }
        </div>
      } @else if (loaded() && !error()) {
        <h1>No practice questions here yet</h1>
        <p><a [routerLink]="['/exams', examId()]">Back to the exam</a></p>
      }
    </div>
  `,
})
export class Practice implements OnInit {
  readonly examId = input.required<string>();
  readonly domainId = input.required<string>();
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly auth = inject(Auth);

  protected readonly questions = signal<Question[]>([]);
  protected readonly i = signal(0);
  protected readonly selected = signal<string[]>([]);
  protected readonly result = signal<CheckResult | null>(null);
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly signedOut = signal(false);
  protected readonly current = computed(() => this.questions()[this.i()]);
  private readonly answers: AnswerInput[] = [];
  private started = Date.now();

  ngOnInit() {
    this.api.practice(this.examId(), this.domainId(), 10).subscribe({
      next: qs => {
        this.questions.set(qs);
        this.loaded.set(true);
        this.started = Date.now();
      },
      error: err => this.error.set(retiredReason(err)
        ?? (err.status === 404 ? 'There is no such domain.' : 'Couldn\'t reach the API.')),
    });
  }

  protected check() {
    const q = this.current();
    this.busy.set(true);
    this.api.check(q.id, this.selected()).subscribe({
      next: r => {
        this.answers.push({ questionId: q.id, choiceIds: this.selected(), flagged: false });
        this.result.set(r);
        this.busy.set(false);
      },
      error: err => {
        this.busy.set(false);
        if (isSignedOut(err)) {
          this.signedOutNow('You were signed out, so that answer wasn\'t checked. Sign in again, then take this quiz again.');
          return;
        }
        this.error.set('Couldn\'t check that answer. Check that the API is running, then try again.');
      },
    });
  }

  protected next() {
    if (this.i() < this.questions().length - 1) {
      this.i.update(n => n + 1);
      this.selected.set([]);
      this.result.set(null);
      window.scrollTo?.(0, 0);
      return;
    }
    this.busy.set(true);
    this.api.saveAttempt({
      examId: this.examId(), mode: 'practice', domainId: this.domainId(),
      seconds: Math.round((Date.now() - this.started) / 1000), timeUp: false, answers: this.answers,
    }).subscribe({
      next: a => this.router.navigate(['/results', a.id]),
      error: err => {
        this.busy.set(false);
        if (isSignedOut(err)) {
          this.signedOutNow('You were signed out, so this quiz wasn\'t saved. Sign in again, then take it again.');
          return;
        }
        this.error.set('Couldn\'t save this quiz. Check that the API is running, then press See my results again.');
      },
    });
  }

  private signedOutNow(message: string) {
    this.signedOut.set(true);
    this.auth.noticeSignedOut();
    this.error.set(message);
  }
}
