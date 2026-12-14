import { Component, input } from '@angular/core';
import { Eligibility } from '../api/models';

/**
 * Who can take the exam (for Claude: only Claude Partner Network staff), with the link to free
 * Claude Academy courses for everyone else.
 */
@Component({
  selector: 'app-eligibility-banner',
  template: `
    @let el = eligibility();
    <div class="banner info" role="note">
      <strong>Who can take this exam:</strong> {{ el.text }}
      @if (el.url) {<a [href]="el.url" target="_blank" rel="noopener noreferrer">Read Anthropic's eligibility page</a>.}
      @if (el.notEligibleText) {
        <br />{{ el.notEligibleText }}
        @if (el.notEligibleUrl) {<a [href]="el.notEligibleUrl" target="_blank" rel="noopener noreferrer">{{ el.notEligibleLabel }}</a>.}
      }
      Anyone can use the practice questions here.
    </div>
  `,
})
export class EligibilityBanner {
  readonly eligibility = input.required<Eligibility>();
}
