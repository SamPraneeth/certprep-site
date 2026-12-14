import { Component, computed, input } from '@angular/core';

const LABELS: Record<string, string> = {
  draft: 'AI-generated draft · not yet checked',
  reviewed: 'AI-generated · reviewed, no direct source',
  placeholder: 'Placeholder',
  'needs-review': 'Held for a decision',
};

/**
 * The review state of a study guide article or worked example. Material checked against its official source
 * shows no tag; anything else says it hasn't been checked yet.
 */
@Component({
  selector: 'app-status-tag',
  template: `@if (text(); as t) {<span class="tag warn"
    title="Written with AI to follow the official exam guide. Not yet checked against the official source.">{{ t }}</span>}`,
})
export class StatusTag {
  readonly status = input.required<string>();
  protected readonly text = computed(() => this.status() === 'checked' ? '' : LABELS[this.status()] ?? LABELS['draft']);
}
