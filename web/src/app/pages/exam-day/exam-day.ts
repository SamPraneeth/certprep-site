import { Component, inject, OnInit, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Api } from '../../api/api';
import { ExamDay } from '../../api/models';
import { DayPipe } from '../../shared/day.pipe';

const EXAM_NAMES: Record<string, string> = { 'ccao-f': 'Claude', 'clf-c02': 'AWS' };

/** Exam-day checklist and the rules that can end an online exam. Every item links the vendor's own policy page. */
@Component({
  selector: 'app-exam-day',
  imports: [DayPipe, NgTemplateOutlet],
  template: `
    <div class="wrap pad narrow">
      <h1>Exam day</h1>
      <p class="lead">Every item links to the vendor's own policy page and shows when it was last checked.
        Rules change, so confirm each one with the vendor before your exam.</p>
      @if (error()) {<p class="banner warn" role="alert">{{ error() }}</p>}
      @if (day(); as d) {
        <h2>Checklist</h2>
        @for (s of d.checklist; track s.section) {
          <h3>{{ s.section }}</h3>
          <ul class="ticks" role="list">
            @for (item of s.items; track item.id) {
              <li><div>{{ item.text }}<ng-container [ngTemplateOutlet]="meta" [ngTemplateOutletContext]="{ $implicit: item }" /></div></li>
            }
          </ul>
        }

        <h2>Things that can end an online exam</h2>
        <ol class="rules" role="list">
          @for (item of d.endRules; track item.id) {
            <li><h3>{{ item.title }}</h3><p>{{ item.text }}</p><ng-container [ngTemplateOutlet]="meta" [ngTemplateOutletContext]="{ $implicit: item }" /></li>
          }
        </ol>

        @if (d.ifItHappens.length) {
          <h2>If something goes wrong</h2>
          <ul class="ticks" role="list">
            @for (item of d.ifItHappens; track item.id) {
              <li><div>{{ item.text }}<ng-container [ngTemplateOutlet]="meta" [ngTemplateOutletContext]="{ $implicit: item }" /></div></li>
            }
          </ul>
        }
      }
    </div>

    <ng-template #meta let-item>
      <p class="small">
        @if (item.exams.length) {{{ examNames(item.exams) }} · }
        Source: @for (s of item.sources; track $index) {@if (!$first) {, }<a [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }}</a>}
        · Last checked {{ item.checkedOn | day }} · confirm with the vendor
      </p>
    </ng-template>
  `,
})
export class ExamDayPage implements OnInit {
  private readonly api = inject(Api);
  protected readonly day = signal<ExamDay | null>(null);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.examDay().subscribe({ next: d => this.day.set(d), error: () => this.error.set('Couldn\'t reach the API.') });
  }

  protected examNames(ids: string[]): string {
    return ids.map(id => EXAM_NAMES[id] ?? id).join(' and ') + ' exams';
  }
}
