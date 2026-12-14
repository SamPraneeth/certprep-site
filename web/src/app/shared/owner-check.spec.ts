import { TestBed } from '@angular/core/testing';
import { OwnerCheck, ownerCheckSummary } from './owner-check';

describe('OwnerCheck', () => {
  function render(checked: boolean) {
    const fixture = TestBed.createComponent(OwnerCheck);
    fixture.componentRef.setInput('checked', checked);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.tag') as HTMLElement;
  }

  it('marks a question the site owner has not checked yet in amber', () => {
    const tag = render(false);
    expect(tag.textContent?.trim()).toBe('Not owner-checked');
    expect(tag.classList.contains('warn')).toBe(true);
    expect(tag.title).toContain('hasn\'t checked this question by hand yet');
  });

  it('marks a question the site owner has checked', () => {
    const tag = render(true);
    expect(tag.textContent?.trim()).toBe('Owner-checked');
    expect(tag.classList.contains('warn')).toBe(false);
  });
});

describe('ownerCheckSummary', () => {
  it('describes how much of a mock exam the site owner has checked', () => {
    expect(ownerCheckSummary(0, 70)).toBe('Not owner-checked yet');
    expect(ownerCheckSummary(12, 70)).toBe('12 of 70 questions owner-checked');
    expect(ownerCheckSummary(70, 70)).toBe('All 70 questions owner-checked');
  });
});
