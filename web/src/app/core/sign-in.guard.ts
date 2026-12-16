import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { Auth } from './auth';

/**
 * Every page but home, sign-in and sign-up needs a sign-in. Asks the API each time (a sign-in can end on
 * the server), and sends a signed-out visitor to sign-in with the page to come back to. If the API can't be
 * reached at all, the page opens and shows its own "couldn't reach the API" message.
 */
export const signInGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return inject(Auth).load().pipe(
    map(me => me.signedIn ? true : router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } })),
    catchError(() => of(true)),
  );
};
