import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { Attempt } from '../../api/models';
import { DayPipe } from '../../shared/day.pipe';

/** Every result the signed-in account owns. */
@Component({
  selector: 'app-my-results',
  imports: [RouterLink, DayPipe],
  template: `
    <div class="wrap pad">
      <h1>Your results</h1>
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
  protected readonly attempts = signal<Attempt[] | null>(null);
  protected readonly error = signal('');

  ngOnInit() {
    this.api.myAttempts().subscribe({
      next: a => this.attempts.set(a),
      error: () => this.error.set('Couldn\'t reach the API.'),
    });
  }
}
