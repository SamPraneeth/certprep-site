import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth, safeReturn } from '../../core/auth';

@Component({
  selector: 'app-sign-up',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="wrap pad">
      <h1>Create an account</h1>
      <p class="lead">Free. Your mock exam and practice results are kept with your account, and only you can see them.</p>
      <form class="form" (ngSubmit)="submit()">
        <label>Email <input type="email" name="email" autocomplete="username" required [(ngModel)]="email" /></label>
        <label>Password <input type="password" name="password" autocomplete="new-password" required minlength="10" [(ngModel)]="password" aria-describedby="pw-rule" />
          <span id="pw-rule" class="small">At least 10 characters. A few unrelated words make a good one.</span></label>
        @if (error()) {<p class="banner warn" role="alert">{{ error() }}</p>}
        <p><button type="submit" class="main" [disabled]="busy()">Create account</button></p>
      </form>
      <p>Already have one? <a routerLink="/sign-in" [queryParams]="{ returnUrl: returnUrl() }">Sign in</a>.</p>
      <p class="small">There is no email check or password reset yet, so keep your password somewhere safe.</p>
    </div>
  `,
})
export class SignUp {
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
    this.auth.signUp(this.email, this.password).subscribe({
      next: () => this.router.navigateByUrl(safeReturn(this.returnUrl())),
      error: err => {
        this.busy.set(false);
        const message = typeof err.error?.message === 'string' ? err.error.message : '';
        this.error.set(err.status === 400 || err.status === 409 ? message || 'Check the email and password.'
          : err.status === 403 ? 'The page is out of date. Reload it and try again.' : 'Couldn\'t reach the API.');
      },
    });
  }
}
