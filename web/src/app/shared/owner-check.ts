import { Component, input } from '@angular/core';

/**
 * Whether the site owner has checked a question by hand. Every question starts "Not owner-checked";
 * the owner marks one with tools/owner-check.mjs.
 */
@Component({
  selector: 'app-owner-check',
  template: `<span class="tag owner" [class.warn]="!checked()"
    [title]="checked() ? 'The site owner has checked this question by hand.' : 'The site owner hasn\\'t checked this question by hand yet.'"
    >{{ checked() ? 'Owner-checked' : 'Not owner-checked' }}</span>`,
})
export class OwnerCheck {
  readonly checked = input.required<boolean>();
}

/** One line for a mock exam: how many of its questions the site owner has checked. */
export function ownerCheckSummary(checked: number, total: number): string {
  if (checked <= 0) return 'Not owner-checked yet';
  if (checked >= total) return `All ${total} questions owner-checked`;
  return `${checked} of ${total} questions owner-checked`;
}
