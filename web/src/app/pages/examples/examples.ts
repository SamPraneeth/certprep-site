import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Exam, WorkedExample } from '../../api/models';
import { StatusTag } from '../../shared/status-tag';

/** Worked examples: a common weak approach, a better one, and why. */
@Component({
  selector: 'app-examples',
  imports: [RouterLink, StatusTag],
  template: `
    <div class="wrap pad narrow">
      @if (error()) {<h1>Worked examples</h1><p class="banner warn" role="alert">{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p>}
      @if (exam(); as e) {
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a routerLink="/">Exams</a></li>
          <li><a [routerLink]="['/exams', e.id]">{{ e.shortName }}</a></li><li>Worked examples</li></ol></nav>
        <h1>Worked examples</h1>
        <p class="lead">Each one shows a common weak approach, a better one, and why.</p>
        @for (x of examples(); track x.id) {
          <section class="card ex">
            <span class="small">Domain {{ x.domainId }}@if (x.taskName) { · {{ x.taskName }}}</span>
            <h2 class="h3">{{ x.title }} <app-status-tag [status]="x.status" /></h2>
            <p>{{ x.situation }}</p>
            <div class="ba">
              <div class="before"><b>Weak</b><p>{{ x.weak }}</p></div>
              <div class="after"><b>Better</b><p>{{ x.better }}</p></div>
            </div>
            <p><b>Why:</b> {{ x.why }}</p>
            <a [routerLink]="['/exams', e.id, 'practice', x.domainId]">Practice this domain</a>
          </section>
        } @empty {<p>No worked examples for this exam yet.</p>}
      }
    </div>
  `,
})
export class Examples implements OnInit {
  readonly examId = input.required<string>();
  private readonly api = inject(Api);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly examples = signal<WorkedExample[]>([]);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.exam(this.examId()).subscribe({
      next: e => this.exam.set(e),
      error: err => this.error.set(err.status === 404 ? 'There is no exam with that name.' : 'Couldn\'t reach the API.'),
    });
    this.api.examples(this.examId()).subscribe({ next: x => this.examples.set(x), error: () => this.examples.set([]) });
  }
}
