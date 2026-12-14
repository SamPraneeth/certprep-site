import { TestBed } from '@angular/core/testing';
import { SourceLine } from './source-line';

describe('SourceLine', () => {
  function render(heading: string) {
    const fixture = TestBed.createComponent(SourceLine);
    fixture.componentRef.setInput('source', { label: 'CCAO-F exam guide v1.1, Domain 1' });
    fixture.componentRef.setInput('evidenceHeading', heading);
    fixture.componentRef.setInput('evidence', [{ label: 'Prompting best practices', url: 'https://platform.claude.com/docs/x' }]);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('says "Supported by" for a sourced question and links the page', () => {
    const el = render('Supported by');
    expect(el.textContent).toContain('Source: CCAO-F exam guide v1.1, Domain 1');
    expect(el.textContent).toContain('Supported by:');
    const link = el.querySelector('a') as HTMLAnchorElement;
    expect(link.href).toBe('https://platform.claude.com/docs/x');
    expect(link.rel).toContain('noopener');
  });

  it('says "Background" for a question not yet backed by an official page', () => {
    const el = render('Background');
    expect(el.textContent).toContain('Background:');
    expect(el.textContent).not.toContain('Supported by');
  });
});
