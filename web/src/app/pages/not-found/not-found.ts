import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `<div class="wrap pad"><h1>Page not found</h1><p><a routerLink="/">See all exams</a></p></div>`,
})
export class NotFound {}
