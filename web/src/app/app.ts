import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from './core/auth';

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
          <a routerLink="/results" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Results</a>
        </nav>
        <div class="who">
          @if (auth.state()?.signedIn) {
            <span class="small">{{ auth.state()?.email }}</span>
            <button type="button" class="sm" (click)="signOut()">Sign out</button>
          } @else if (auth.state()) {
            <a routerLink="/sign-in">Sign in</a>
            <a class="btn sm" routerLink="/sign-up">Create account</a>
          }
        </div>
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
export class App {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);

  constructor() {
    this.auth.load().subscribe({ error: () => this.auth.state.set({ signedIn: false, guestResults: 0 }) });
  }

  protected signOut() {
    this.auth.signOut().subscribe({ next: () => this.router.navigate(['/']), error: () => this.router.navigate(['/']) });
  }
}
