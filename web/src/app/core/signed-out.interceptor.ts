import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Auth } from './auth';

/**
 * The API answered 401: the sign-in has ended. Show this browser as signed out, and when a page was
 * only reading its data, send it to the sign-in page and back. Saving or checking (POST) is left to the
 * page, which says what wasn't kept; so is the mock exam page, which keeps the answers and offers a sign-in.
 */
export const signedOutInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  return next(req).pipe(catchError((err: unknown) => {
    if (err instanceof HttpErrorResponse && err.status === 401 && !req.url.startsWith('/api/auth/')) {
      auth.noticeSignedOut();
      const at = router.url;
      if (req.method === 'GET' && !/^\/exams\/[^/]+\/sets\//.test(at)) {
        router.navigateByUrl(router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: at } }));
      }
    }
    return throwError(() => err);
  }));
};
