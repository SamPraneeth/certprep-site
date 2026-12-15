import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Attempt } from '../../api/models';
import { Auth } from '../../core/auth';
import { DayPipe } from '../../shared/day.pipe';

/** Every result the caller owns: their account's when signed in, otherwise this browser's. */
@Component({
  selector: 'app-my-results',
  imports: [RouterLink, DayPipe],
  template: `
    <div class="wrap pad">
      <h1>{{ signedIn() ? 'Your results' : 'Results saved in this browser' }}</h1>
      @if (!signedIn()) {
        <p class="lead">You're not signed in, so these results are kept for this browser only.
          <a routerLink="/sign-up" [queryParams]="{ returnUrl: '/results' }">Create an account</a> to keep them with you, or
          <a routerLink="/sign-in" [queryParams]="{ returnUrl: '/results' }">sign in</a>.</p>
      }
      @if (error()) {<p class="banner warn" role="alert">{{ error() }}</p>}
      @if (attempts(); as list) {
        @if (list.length) {
          <ul class="links">
            @for (a of list; track a.id) {
              <li><a [routerLink]="['/results', a.id]">{{ a.examName }}: {{ a.setName || a.domainName + ' practice' }}, {{ a.percent }}%</a>
                <span class="small"> · {{ a.finishedAt | day }}</span></li>
            }
          </ul>
          <p class="small">The last 20 are shown.</p>
        } @else {
          <p>No results yet. <a routerLink="/">Pick an exam</a> to take a mock exam or practise a domain.</p>
        }
      }
    </div>
  `,
})
export class MyResults implements OnInit {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  protected readonly signedIn = computed(() => !!this.auth.state()?.signedIn);
  protected readonly attempts = signal<Attempt[] | null>(null);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.myAttempts().subscribe({
      next: a => this.attempts.set(a),
      error: () => this.error.set('Couldn\'t reach the API.'),
    });
  }
}
