import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { answeredCount, clearRun, ExamRun, hasRun, loadRun, saveRun, startRun, tick, toAttemptRequest } from '../../core/exam-run';
import { isSignedOut, retiredReason } from '../../core/errors';
import { Auth, ownerOf } from '../../core/auth';
import { clock } from '../../core/format';
import { QuestionLabel } from '../../shared/question-label';
import { QuestionView } from '../../shared/question-view';

/** A timed mock exam. Answers and time left are kept in this browser until the exam is submitted. */
@Component({
  selector: 'app-take-exam',
  imports: [RouterLink, QuestionLabel, QuestionView],
  template: `
    @if (error()) {
      <div class="wrap pad"><p class="banner warn" role="alert">{{ error() }}</p>
        @if (stale()) {
          <p><button type="button" class="main" (click)="startOver()">Start over</button></p>
        } @else if (retired() && run()) {
          <p><button type="button" (click)="discard()">Discard this exam</button></p>
        } @else if (signedOut()) {
          <p><a routerLink="/sign-in" [queryParams]="{ returnUrl: '/exams/' + examId() + '/sets/' + setId() }">Sign in again</a></p>
        } @else if (!run()) {
          <p><a [routerLink]="['/exams', examId()]">Back to the exam</a></p>
        }
      </div>
    }
    @if (run(); as r) {
      @if (!stale()) {
      <div class="runbar">
        <div class="wrap">
          <strong>{{ r.setName }}</strong>
          <span id="clock" role="timer" aria-label="Time left" [class.low]="r.remainingSeconds < 300">{{ clockText() }}</span>
          <button type="button" (click)="view.set('review')">Review answers</button>
        </div>
        <div class="prog"><i [style.width.%]="progress()"></i></div>
      </div>

      <div class="wrap run">
        @if (view() === 'question') {
          @let q = r.questions[r.pos];
          <div class="qhead">
            <span>Question {{ r.pos + 1 }} of {{ r.questions.length }}</span>
            <span><app-question-label [label]="q.label" />
              <button type="button" class="flag" [attr.aria-pressed]="!!r.flags[q.id]" (click)="toggleFlag(q.id)">
                {{ r.flags[q.id] ? 'Flagged' : 'Flag for review' }}</button></span>
          </div>
          @if (timeUp()) {<p class="banner warn">Time is up, so answers can no longer be changed.</p>}
          <app-question-view [question]="q" [selected]="r.answers[q.id] ?? []" [locked]="timeUp()" (selectedChange)="answer(q.id, $event)" />
          <div class="nav">
            <button type="button" [disabled]="r.pos === 0" (click)="go(r.pos - 1)">Previous</button>
            <span class="sp"></span>
            @if (r.pos < r.questions.length - 1) {
              <button type="button" class="main" (click)="go(r.pos + 1)">Next</button>
            } @else {
              <button type="button" class="main" (click)="view.set('review')">Review and submit</button>
            }
          </div>
        } @else {
          <h1>Review your answers</h1>
          <p class="lead">{{ answered() }} of {{ r.questions.length }} answered{{ flagged() ? ', ' + flagged() + ' flagged' : '' }}.
            {{ unanswered() ? unanswered() + ' unanswered will count as wrong.' : 'Every question has an answer.' }}</p>
          <ul class="qgrid">
            @for (q of r.questions; track q.id; let i = $index) {
              @let done = (r.answers[q.id] ?? []).length > 0;
              <li><button type="button" [class.done]="done" [class.fl]="!!r.flags[q.id]"
                      [attr.aria-label]="'Question ' + (i + 1) + (done ? ', answered' : ', not answered') + (r.flags[q.id] ? ', flagged' : '')"
                      (click)="go(i)">{{ i + 1 }}</button></li>
            }
          </ul>
          <p class="legend"><span class="k done"></span> Answered <span class="k fl"></span> Flagged <span class="k"></span> Not answered</p>
          <div class="nav">
            <button type="button" (click)="view.set('question')">Back to questions</button>
            <span class="sp"></span>
            <button type="button" class="main" [disabled]="submitting()" (click)="submit(timeUp())">Submit exam</button>
          </div>
        }
      </div>
      }
    } @else if (!error()) {
      <div class="wrap pad"><p>Loading questions…</p></div>
    }
  `,
})
export class TakeExam implements OnInit, OnDestroy {
  readonly examId = input.required<string>();
  readonly setId = input.required<string>();
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly auth = inject(Auth);

  protected readonly run = signal<ExamRun | null>(null);
  protected readonly view = signal<'question' | 'review'>('question');
  protected readonly error = signal('');
  protected readonly submitting = signal(false);
  /** The saved exam no longer matches the question bank, so it can only be started again. */
  protected readonly stale = signal(false);
  protected readonly timeUp = signal(false);
  /** The exam version retired while this run was open, so it can't be saved, only discarded. */
  protected readonly retired = signal(false);
  /** The sign-in ended before submit, so the API saved nothing; the answers wait for a new sign-in. */
  protected readonly signedOut = signal(false);
  protected readonly answered = computed(() => (this.run() ? answeredCount(this.run()!) : 0));
  protected readonly unanswered = computed(() => (this.run()?.questions.length ?? 0) - this.answered());
  protected readonly flagged = computed(() => Object.values(this.run()?.flags ?? {}).filter(Boolean).length);
  protected readonly progress = computed(() => (this.run() ? (100 * this.answered()) / this.run()!.questions.length : 0));
  protected readonly clockText = computed(() => clock(this.run()?.remainingSeconds ?? 0));

  private timer?: ReturnType<typeof setInterval>;
  /** This tab has stored the run at least once, so finding it gone means a sign-out cleared it. */
  private stored = false;

  ngOnInit() {
    this.auth.ready().subscribe(me => this.load(ownerOf(me)));
  }

  private load(owner: string) {
    const saved = loadRun(localStorage, owner, this.examId(), this.setId());
    if (saved) {
      this.begin(saved);
      return;
    }
    this.api.setQuestions(this.examId(), this.setId()).subscribe({
      next: data => {
        if (!data.questions.length) {
          this.error.set('No questions are published for this set yet.');
          return;
        }
        this.begin(startRun(this.examId(), data, owner));
      },
      error: err => {
        if (isSignedOut(err)) {
          this.signedOut.set(true);
          this.auth.noticeSignedOut();
          this.error.set('You were signed out. Sign in again to take this mock exam.');
          return;
        }
        this.error.set(retiredReason(err)
          ?? (err.status === 404 ? 'There is no such mock exam.' : 'Couldn\'t reach the API.'));
      },
    });
  }

  ngOnDestroy() {
    clearInterval(this.timer);
  }

  private begin(run: ExamRun) {
    this.update(run);
    this.timer = setInterval(() => this.onTick(), 1000);
    this.onTick();
  }

  private onTick() {
    const run = this.run();
    if (!run || this.submitting()) return;
    this.update(tick(run));
    const now = this.run();
    if (now && now.remainingSeconds <= 0) this.submit(true);
  }

  private update(run: ExamRun) {
    // Someone signed out in this browser: another tab cleared the exam, or this tab now has another owner.
    // (After a sign-in that ended on the server, the page keeps the exam so it can still be submitted.)
    const gone = this.stored && !hasRun(localStorage, run);
    const otherOwner = !this.signedOut() && ownerOf(this.auth.state()) !== run.owner;
    if (gone || otherOwner) {
      this.close();
      return;
    }
    this.run.set(run);
    this.stored = saveRun(localStorage, run) || this.stored;
  }

  private close() {
    clearInterval(this.timer);
    this.run.set(null);
    this.stored = false;
    this.error.set('This exam was closed because someone signed out in this browser. Its answers weren\'t kept.');
  }

  protected answer(questionId: string, choiceIds: string[]) {
    const r = this.run()!;
    if (this.timeUp()) return;
    this.update({ ...r, answers: { ...r.answers, [questionId]: choiceIds } });
  }

  protected toggleFlag(questionId: string) {
    const r = this.run()!;
    this.update({ ...r, flags: { ...r.flags, [questionId]: !r.flags[questionId] } });
  }

  protected startOver() {
    const run = this.run();
    clearInterval(this.timer);
    if (run) clearRun(localStorage, run);
    this.stored = false;
    this.run.set(null);
    this.stale.set(false);
    this.timeUp.set(false);
    this.error.set('');
    this.view.set('question');
    this.load(run?.owner ?? ownerOf(this.auth.state()));
  }

  protected discard() {
    const run = this.run();
    clearInterval(this.timer);
    if (run) clearRun(localStorage, run);
    this.router.navigate(['/exams', this.examId()]);
  }

  protected go(pos: number) {
    this.update({ ...this.run()!, pos });
    this.view.set('question');
    window.scrollTo?.(0, 0);
  }

  protected submit(timeUp: boolean) {
    const current = this.run();
    if (!current || this.submitting()) return;
    // Count the clock up to now, so a retry after a failed save sends the time really used.
    this.update(tick(current));
    const run = this.run();
    if (!run) return;
    timeUp = timeUp || run.remainingSeconds <= 0;
    this.submitting.set(true);
    if (timeUp) this.timeUp.set(true);
    this.error.set('');
    // signedOut stays set until a save works, so a retry that fails another way doesn't close the exam.
    clearInterval(this.timer);
    this.api.saveAttempt(toAttemptRequest(run, timeUp)).subscribe({
      next: attempt => {
        clearRun(localStorage, run);
        this.router.navigate(['/results', attempt.id]);
      },
      error: err => {
        this.submitting.set(false);
        const code = err.error?.code;
        if (err.status === 400 && code === 'stale-questions') {
          // Only this error means the saved exam no longer matches the bank; anything else keeps the answers.
          this.stale.set(true);
          this.error.set('The questions have changed since you started this exam, so it can\'t be saved. Start over to take it with the current questions.');
          return;
        }
        this.view.set('review');
        const retired = retiredReason(err);
        if (retired) {
          this.retired.set(true);
          this.error.set(retired + ' Your answers are still kept in this browser until you discard them.');
          return;
        }
        // Keep the clock running while the person retries; once time is up it stays at zero.
        if (!timeUp) this.timer = setInterval(() => this.onTick(), 1000);
        if (isSignedOut(err)) {
          this.signedOut.set(true);
          this.auth.noticeSignedOut();
          this.error.set('You were signed out, so this exam wasn\'t saved. Your answers are still kept in this browser. Sign in again, then press Submit exam to save it to your account.');
          return;
        }
        this.error.set('Couldn\'t save your exam. Your answers are still kept in this browser. Check that the API is running, then press Submit exam again.');
      },
    });
  }
}
