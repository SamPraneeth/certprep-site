import { TestBed } from '@angular/core/testing';
import { QuestionLabel } from './question-label';
import { aiGenerated, sourced } from '../testing/fixtures';

describe('QuestionLabel', () => {
  function render(label: typeof sourced) {
    const fixture = TestBed.createComponent(QuestionLabel);
    fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.tag') as HTMLElement;
  }

  it('marks a sourced question as backed by the linked official page', () => {
    const tag = render(sourced);
    expect(tag.textContent?.trim()).toBe('AI-generated · answer backed by the linked official page');
    expect(tag.classList.contains('warn')).toBe(false);
    expect(tag.title).toContain('backed by the official page');
  });

  it('marks an unsourced question as AI-generated and not yet backed', () => {
    const tag = render(aiGenerated);
    expect(tag.textContent?.trim()).toBe('AI-generated to follow the official exam guide · not yet backed by an official source');
    expect(tag.classList.contains('warn')).toBe(true);
  });
});
