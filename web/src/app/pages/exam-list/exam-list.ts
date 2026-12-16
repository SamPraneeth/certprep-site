import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Exam } from '../../api/models';
import { Auth } from '../../core/auth';

@Component({
  selector: 'app-exam-list',
  imports: [RouterLink],
  template: `
    <section class="hero">
      <div class="wrap">
        <h1>Free practice for open certification exams</h1>
        <p class="lead">Timed mock exams, one-domain practice and exam-day checklists. Every practice question is
          AI-generated and says whether an official page backs its answer.</p>
        @if (auth.state() && !auth.state()?.signedIn) {
          <p>Sign in with a free account to take mock exams, practice and see your results.</p>
          <p class="actions"><a class="btn" routerLink="/sign-in">Sign in</a> <a class="btn" routerLink="/sign-up">Create account</a></p>
        }
      </div>
    </section>
    <div class="wrap pad">
      @if (error()) {
        <p class="banner warn" role="alert">Couldn't reach the API. Check that it is running (see the README), then reload this page.</p>
      }
      <div class="grid2">
        @for (e of exams(); track e.id) {
          <article class="card">
            <span class="eyebrow">{{ e.vendor }} · {{ e.code }} · version {{ e.version }}</span>
            <h2 class="h3"><a [routerLink]="['/exams', e.id]">{{ e.name }}</a></h2>
            <p>{{ e.questionCount ? e.questionCount + ' questions in ' : '' }}{{ e.minutes }} minutes on exam day.{{
              e.eligibility ? ' Claude Partner Network staff only.' : '' }}</p>
            @if (e.retiresNote) {<p class="small">{{ e.retiresNote }}</p>}
          </article>
        } @empty {
          @if (!error()) {<p>Loading exams…</p>}
        }
      </div>
      <p class="mt"><a routerLink="/exam-day">Exam-day checklist and the rules that can end an online exam</a></p>
    </div>
  `,
})
export class ExamList implements OnInit {
  private readonly api = inject(Api);
  protected readonly auth = inject(Auth);
  protected readonly exams = signal<Exam[]>([]);
  protected readonly error = signal(false);

  ngOnInit() {
    this.api.exams().subscribe({ next: e => this.exams.set(e), error: () => this.error.set(true) });
  }
}
