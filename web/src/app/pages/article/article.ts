import { Component, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Article, Exam } from '../../api/models';
import { DayPipe } from '../../shared/day.pipe';
import { StatusTag } from '../../shared/status-tag';

/** One knowledge base article: its sections, its review label and its sources. */
@Component({
  selector: 'app-article',
  imports: [RouterLink, DayPipe, StatusTag],
  template: `
    <div class="wrap pad narrow">
      @if (error()) {<h1>Article not found</h1><p>{{ error() }}</p><p><a routerLink="/">Back to all exams</a></p>}
      @if (article(); as a) {
        <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a routerLink="/">Exams</a></li>
          <li><a [routerLink]="['/exams', a.examId]">{{ exam()?.shortName ?? a.examId }}</a></li>
          <li><a [routerLink]="['/exams', a.examId, 'articles']">Knowledge base</a></li><li>{{ a.title }}</li></ol></nav>
        <article>
          <span class="small">{{ a.minutes }} min read · @if (a.reviewedOn) {Last reviewed {{ a.reviewedOn | day }}} @else {Not yet reviewed}</span>
          <h1>{{ a.title }}</h1>
          <app-status-tag [status]="a.status" />
          <p class="lead">{{ a.summary }}</p>
          @for (s of a.sections; track $index) {
            <h2>{{ s.heading }}</h2>
            @for (p of s.paragraphs; track $index) {<p>{{ p }}</p>}
            @if (s.bullets.length) {<ul>@for (b of s.bullets; track $index) {<li>{{ b }}</li>}</ul>}
          }
          <h2>Sources</h2>
          <p>@for (src of a.sources; track $index) {@if (!$first) { · }@if (src.url) {<a [href]="src.url" target="_blank" rel="noopener noreferrer">{{ src.label }}</a>} @else {{{ src.label }}}}</p>
        </article>
        <div class="nav">
          <a class="btn main" [routerLink]="['/exams', a.examId, 'practice', a.domainId]">Practice this domain</a>
          <a class="btn" [routerLink]="['/exams', a.examId, 'articles']">All articles</a>
        </div>
      }
    </div>
  `,
})
export class ArticlePage implements OnInit {
  readonly articleId = input.required<string>();
  private readonly api = inject(Api);
  protected readonly article = signal<Article | null>(null);
  protected readonly exam = signal<Exam | null>(null);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.article(this.articleId()).subscribe({
      next: a => {
        this.article.set(a);
        this.api.exam(a.examId).subscribe({ next: e => this.exam.set(e), error: () => this.exam.set(null) });
      },
      error: err => this.error.set(err.status === 404 ? 'There is no article with that name.' : 'Couldn\'t reach the API.'),
    });
  }
}
