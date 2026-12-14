import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import { Source } from '../api/models';

/**
 * "Source: <exam guide section>. Supported by: <official pages>" for a sourced question, or
 * "Background: <official pages>" when no official page backs the answer yet. The heading comes from the API.
 */
@Component({
  selector: 'app-source-line',
  template: `
    <p class="src small">
      @if (source(); as s) {Source: <ng-container [ngTemplateOutlet]="link" [ngTemplateOutletContext]="{ $implicit: s }" />}
      @if (evidence().length) {@if (source()) {. }{{ evidenceHeading() }}:
        @for (e of evidence(); track $index) {@if (!$first) {, }<ng-container [ngTemplateOutlet]="link" [ngTemplateOutletContext]="{ $implicit: e }" />}
      }
    </p>
    <ng-template #link let-s>@if (s.url) {<a [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.label }}</a>} @else {{{ s.label }}}</ng-template>
  `,
  imports: [NgTemplateOutlet],
})
export class SourceLine {
  readonly source = input<Source | undefined>();
  readonly evidenceHeading = input.required<string>();
  readonly evidence = input<Source[]>([]);
}
