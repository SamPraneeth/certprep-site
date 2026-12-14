import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <header class="site">
      <div class="wrap bar">
        <a class="brand" routerLink="/">CertPath</a>
        <nav aria-label="Main">
          <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Exams</a>
          <a routerLink="/exam-day" routerLinkActive="on">Exam day</a>
        </nav>
      </div>
    </header>
    <main id="main"><router-outlet /></main>
    <footer class="site">
      <div class="wrap">
        <p>Free practice for certification exams. Practice questions are AI-generated: each one shows whether an official page backs its answer.</p>
        <p>CertPath is not affiliated with Anthropic or AWS. Always confirm exam rules with the exam vendor.</p>
      </div>
    </footer>
  `,
})
export class App {}
