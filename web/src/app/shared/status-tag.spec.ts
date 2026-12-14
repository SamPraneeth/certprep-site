import { TestBed } from '@angular/core/testing';
import { StatusTag } from './status-tag';

describe('StatusTag', () => {
  function render(status: string) {
    const fixture = TestBed.createComponent(StatusTag);
    fixture.componentRef.setInput('status', status);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.tag') as HTMLElement | null;
  }

  it('marks draft study material as written with AI and not yet checked', () => {
    const tag = render('draft')!;
    expect(tag.textContent?.trim()).toBe('AI-generated draft · not yet checked');
    expect(tag.classList.contains('warn')).toBe(true);
    expect(tag.title).toContain('official exam guide');
  });

  it('names the other review states the old site used', () => {
    expect(render('reviewed')!.textContent?.trim()).toBe('AI-generated · reviewed, no direct source');
    expect(render('placeholder')!.textContent?.trim()).toBe('Placeholder');
    expect(render('needs-review')!.textContent?.trim()).toBe('Held for a decision');
  });

  it('shows nothing for material checked against its official source', () => {
    expect(render('checked')).toBeNull();
  });
});
