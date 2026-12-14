import { Component, computed, input } from '@angular/core';
import { Label } from '../api/models';

/** The AI-generated label every question carries. A question not yet backed by an official page shows in amber. */
@Component({
  selector: 'app-question-label',
  template: `<span class="tag" [class.warn]="warn()" [title]="label().description">{{ label().title }}</span>`,
})
export class QuestionLabel {
  readonly label = input.required<Label>();
  protected readonly warn = computed(() => this.label().id !== 'sourced');
}
