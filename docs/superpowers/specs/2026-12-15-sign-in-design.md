# Sign-in and result ownership (review finding P1.1)

## Intent

Results from mock exams and practice should belong to the person who took them. Someone with an
account sees only their own results; nobody else can list or open them. People who don't want an
account can still take every exam and practice quiz as a guest, as today. Everything stays free and
runs on the owner's own computer: no paid services, no email sending.

## Goals

- Create an account with an email and a password, sign in, sign out.
- Every new attempt is owned: by the signed-in account, or by the guest browser that took it.
- Listing and opening attempts only ever shows the caller's own.
- Guest results stay separate from every account. After sign-out the browser is a guest again.
- A guest can choose, at sign-up, to move the results taken in this browser into the new account.
- Attempts saved before this change keep working.

## Non-goals

- Email verification, password reset, "remember me", social sign-in, account deletion, admin roles.
- Hosting. The API still listens on 127.0.0.1 only.
- A server-side exam clock (README item 5.2, deadline in the browser). See "5.2" below.

## Anti-goals (would be a failure even if it works)

- One account seeing, or absorbing, another account's or a guest's results without being asked.
- A password, password hash or session id readable by page scripts or written to a log.
- Old results disappearing after the upgrade.

## Approaches considered

1. **Server session cookie (picked).** Spring Security keeps the sign-in in the server's session;
   the browser holds only an HttpOnly session cookie. CSRF protection with Spring's cookie token,
   which Angular's HttpClient already sends back. Sign-out ends the session on the server at once.
   Cost: sessions live in memory, so restarting the API signs everyone out (fine for local use;
   Spring Session JDBC can move them into MySQL when the site is hosted).
2. **Signed token (JWT) in the browser.** Stateless, but the token sits where page scripts can read
   it, sign-out can't revoke it before it expires, and it needs a signing key kept secret. More moving
   parts for no gain while the API and web app share one origin.
3. **Third-party sign-in (Supabase, Auth0, Google).** Ruled out by the brief: local-first, no paid
   services, no outside accounts.

## Design

### Accounts

- Table `users`: id, email (unique, stored trimmed and lower-cased), password_hash, created_at.
- Passwords hashed with **BCrypt** (cost 12) through Spring's `DelegatingPasswordEncoder`, so the
  stored hash starts with `{bcrypt}`. Nothing re-hashes passwords: there is no move to Argon2 and no
  re-hash at sign-in in this version. The prefix only means a later change could add one (it would need
  Spring's `UserDetailsPasswordService` and the Bouncy Castle library). BCrypt is built into Spring Security.
- Rules: email must look like an email (max 254); password 10 or more characters and at most 72 bytes
  (BCrypt reads no further than 72 bytes, so longer ones are refused rather than silently cut).
  No other composition rules (NIST 800-63B style).
- Sign-up with an email already taken answers 409. This tells someone the email has an account;
  without email sending there is no way to hide that, and the API is local-only.
- Sign-in failure says "Email or password is wrong." for both cases. Spring's
  `DaoAuthenticationProvider` hashes a dummy password for unknown emails to keep timing similar.
- On sign-in and sign-up the session id is changed (session fixation) and the CSRF token is renewed.

### API

| Call | What it does |
|---|---|
| `GET /api/auth/me` | `{signedIn, email, guestResults}`; also sets the `XSRF-TOKEN` cookie |
| `POST /api/auth/sign-up` | `{email, password, moveGuestResults}` → 201, signed in, `{..., moved}` |
| `POST /api/auth/sign-in` | `{email, password}` → 200 signed in, or 401 |
| `POST /api/auth/sign-out` | ends the session → 204 |

Every other endpoint stays open to guests. All POSTs need the CSRF header.

### Who owns an attempt

- `attempts.user_id` (nullable, foreign key to users) and `attempts.guest_key` (nullable, SHA-256 hex
  of a random guest token).
- Signed in: the attempt gets `user_id`.
- Guest: the API sets an HttpOnly cookie `certprep_guest` (random 256-bit token, one year, path
  `/api`, SameSite=Lax) on the first saved guest attempt, and stores only its hash. The browser's
  JavaScript never sees it.
- `GET /api/attempts` lists the caller's own: the account's when signed in, otherwise the guest
  cookie's. No cookie, no results.
- `GET /api/attempts/{id}` answers 404 unless the caller owns it (404, not 403, so ids can't be
  probed).
- **Attempts saved before this change** (no user, no guest key) can still be opened by their
  address, as before, by anyone using the API. They aren't listed for anyone. The README gives the
  one SQL line to give them to an account.

### Moving guest results at sign-up (picked: opt-in)

The sign-up page asks, only when this browser has guest results: "Move the N results taken in this
browser into the new account" — a checkbox, **off** by default. A shared computer's guest results may
be someone else's, so the person has to say yes (the review asks for an explicit, user-approved move).
Only sign-up offers this; signing in to an existing account never moves anything, so account B can't
absorb what a guest or account A left behind. Moved attempts get the user id, lose the guest key, and
the guest cookie is cleared.

### Web app

- `AuthService`: a signal with the current state, loaded from `/api/auth/me` at start-up.
- Pages: `/sign-up`, `/sign-in` (both return to the page they came from), sign-out button in the header.
- Header: "Sign in · Create account" for guests; "email · Sign out" when signed in.
- `/results` page: "Your results" (account) or "Results saved in this browser" (guest, with a note that
  creating an account keeps them). The exam page's recent-attempts list uses the same wording.
- Results page: a 404 says the result doesn't exist or belongs to someone else, with a sign-in link.
- A mock exam in progress is kept in local storage per browser. On sign-out it is cleared, so the next
  person on the browser can't pick up the last person's open exam.

### 5.2 (looking up answers during a mock)

Sign-in doesn't close this. `POST /api/questions/{id}/check` has to stay open to guests for practice,
and anyone can call it signed out or from another browser, so blocking it for a signed-in person's
open mock would only slow down someone who wants to cheat. What would close it: keep mock-only
questions out of practice, or move mocks to a server-side session that hands out questions one at a
time. The README line is reworded to say this.

## Migration

`V6__users_and_attempt_owners.sql` (V4 and V5 are used by the unmerged study-guide-1 branch; merging
that branch first keeps Flyway's order). Adds `users`, the two columns, a foreign key and two indexes.
Existing rows keep NULL owners. Checked on H2 in MySQL mode in the tests and on a real MySQL 8.0 by
hand.

## Left to the builder

Class names, the exact wording on the pages, test layout.

## Change 2026-12-16: sign-in required first (replaces guest mode)

The site owner chose "Require sign-in first": a visitor who isn't signed in is sent to the sign-in page
for every exam, practice, question, result and study screen, and the API answers 401 to them. This
replaces the guest design above; where the sections above talk about guests, this section wins.

- **Open without sign-in:** the home page (list of exams, with Sign in and Create account buttons), the
  sign-in and sign-up pages, and in the API `GET /api/health`, `/api/auth/*` and `GET /api/exams` (the
  list the home page shows). Every other API path answers 401 `{"code":"sign-in-needed"}` when signed
  out, including exam details, sets, questions, practice, `check`, attempts and exam-day. Deny by default
  means a new endpoint is closed until someone opens it on purpose.
- **Web:** one route guard on every other page asks `/api/auth/me` and sends a signed-out visitor to
  `/sign-in?returnUrl=<the page>`. If the API can't be reached at all, the page opens and shows its own
  "couldn't reach the API" message (nothing can leak from an API that doesn't answer).
- **Guests removed:** no guest cookie, no guest key on new attempts, no guest move at sign-up, no guest
  wording. `/me` answers `{signedIn, email, owner}`; `owner` is `user:<id>` while signed in and is still
  what mock exams in progress are saved under, so two accounts on one browser keep theirs apart.
- **Old attempts:** attempts saved before V6 (no owner) still open by address for anyone signed in,
  are listed for no one, and the README's SQL line still gives them to an account. Attempts that a
  development build of this branch saved for a guest (guest key set) stay in the table but no one can
  open them, since no one can prove they are that guest any more. The site was never released with
  guests, so none should exist outside test databases.
- **V6 unchanged:** the `guest_key` column and its index stay, unused, so V6 is the same file that
  was reviewed. A later migration can drop them.
- **Signed out mid-exam:** any 401 from the API means the sign-in ended. The exam page keeps the
  answers and offers "Sign in again", as before; the "save in this browser instead" choice goes.
  On every other page, one HTTP interceptor shows the browser as signed out and, when a page was
  only reading (GET), sends it to `/sign-in?returnUrl=<the page>`. A failed save or check (POST) is
  left to its page, which says what wasn't kept. (A POST without the XSRF header gets 403 before the
  401 check.)

### 5.2 with sign-in required

Still open. `check` now needs a sign-in, so looking up answers is no longer anonymous, but anyone signed
in can still call it for a mock exam's questions while the mock is running: the server still doesn't
know a mock is running. Accounts are free and need no email check, so this raises the bar only a little.
Closing it still needs the server-side exam session (record the start, refuse `check` for that exam's
questions until the attempt is submitted, enforce the time limit), which sign-in now makes possible,
because there is an account to tie the session to.
