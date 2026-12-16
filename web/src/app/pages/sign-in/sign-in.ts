import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth, safeReturn } from '../../core/auth';

@Component({
  selector: 'app-sign-in',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="wrap pad">
      <h1>Sign in</h1>
      <p class="lead">Your results are kept with your account, and only you can see them.</p>
      <form class="form" (ngSubmit)="submit()">
        <label>Email <input type="email" name="email" autocomplete="username" required [(ngModel)]="email" /></label>
        <label>Password <input type="password" name="password" autocomplete="current-password" required [(ngModel)]="password" /></label>
        @if (error()) {<p class="banner warn" role="alert">{{ error() }}</p>}
        <p><button type="submit" class="main" [disabled]="busy()">Sign in</button></p>
      </form>
      <p>No account yet? <a routerLink="/sign-up" [queryParams]="{ returnUrl: returnUrl() }">Create one</a>. It's free.</p>
      <p class="small">There is no password reset yet, so keep your password somewhere safe.</p>
    </div>
  `,
})
export class SignIn {
  readonly returnUrl = input<string>();
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected email = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.signIn(this.email, this.password).subscribe({
      next: () => this.router.navigateByUrl(safeReturn(this.returnUrl())),
      error: err => {
        this.busy.set(false);
        this.error.set(err.status === 401 ? 'Email or password is wrong.'
          : err.status === 403 ? 'The page is out of date. Reload it and try again.' : 'Couldn\'t reach the API.');
      },
    });
  }
}
