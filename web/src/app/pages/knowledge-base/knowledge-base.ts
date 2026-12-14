import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { ArticleSummary, Exam } from '../../api/models';
import { StatusTag } from '../../shared/status-tag';

/** Short articles mapped to each exam domain, with a chip per domain to filter. */
@Component({
  selector: 'app-knowledge-base',
  imports: [RouterLink, StatusTag],
  template: `
    <div class="wrap pad narrow">
      @if (error()) {<h1>Knowledge base</h1><p class="banner warn" role="alert">{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p>}
      @if (exam(); as e) {
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a routerLink="/">Exams</a></li>
          <li><a [routerLink]="['/exams', e.id]">{{ e.shortName }}</a></li><li>Knowledge base</li></ol></nav>
        <h1>{{ e.shortName }} knowledge base</h1>
        <p class="lead">Short articles written with AI to follow the official exam guide, one per domain. Each one says
          whether it has been checked yet.</p>
        <div class="chips" role="group" aria-label="Filter by domain">
          <a class="chip" [routerLink]="['/exams', e.id, 'articles']" [attr.aria-current]="!domain()">All domains</a>
          @for (d of e.domains ?? []; track d.id) {
            <a class="chip" [routerLink]="['/exams', e.id, 'articles']" [queryParams]="{ domain: d.id }"
               [attr.aria-current]="domain() === d.id">{{ d.id }}. {{ d.name }}</a>
          }
        </div>
        <div class="list">
          @for (a of articles(); track a.id) {
            <a class="card row" [routerLink]="['/articles', a.id]">
              <span class="small">Domain {{ a.domainId }}@for (t of a.tasks; track t.id) {{{ $first ? ' · ' : ', ' }}{{ t.name }}} · {{ a.minutes }} min read</span>
              <h3>{{ a.title }} <app-status-tag [status]="a.status" /></h3>
              <p>{{ a.summary }}</p>
            </a>
          } @empty {<p>No articles for this domain yet.</p>}
        </div>
      }
    </div>
  `,
})
export class KnowledgeBase implements OnInit {
  readonly examId = input.required<string>();
  /** From the ?domain= query parameter. */
  readonly domain = input<string>();
  private readonly api = inject(Api);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly articles = signal<ArticleSummary[]>([]);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.exam(this.examId()).subscribe({
      next: e => this.exam.set(e),
      error: err => this.error.set(err.status === 404 ? 'There is no exam with that name.' : 'Couldn\'t reach the API.'),
    });
    this.api.articles(this.examId(), this.domain()).subscribe({ next: a => this.articles.set(a), error: () => this.articles.set([]) });
  }
}
