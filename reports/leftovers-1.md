# granthan-frontend leftovers 1: Google-only accounts

- /forgot-password and /reset-password moved out of PublicOnly into the public routes. Signed in, forgot-password prefills and locks the account's email (read-only) with "We'll email you a link to set your password."; a successful reset when signed in also ends the local session (reset revokes sessions server-side, and /login would otherwise bounce back) and lands on /login with the usual notice.
- Delete account dialog: reads has_password from /auth/me. With a password: unchanged. Without: "Send me a code" -> POST /auth/me/delete-code, a 6-digit field with a resend button that waits 60 s, "Delete my account" sends {code}. Every 401 shows "Couldn't confirm it's you.". While /auth/me is loading the password mode shows.
- authService.deleteAccount takes {password} or {code}; new sendDeleteCode; new deleteCodeSchema (zod).
- Tests: src/test/google-only-account.test.tsx (8). Production `npm run build` fails on the unfilled legal placeholders (pre-existing, by design); the development build (`vite build --mode development`) is clean.
