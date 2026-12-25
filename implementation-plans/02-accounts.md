# Identity, profile and tokens

Scope follows R1, R4 and §6 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Application and data foundation](01-foundation.md) and record the evidence before starting.

## Implementation

Implement sign-up, login, logout, password hashing and user-scoped sessions. Persist address, city, diet, allergens and default budget. Normalize synonyms to every possible tracked allergen and explicitly flag untracked allergens. Implement personal token viewing, copying and revocation. Implement POST /api/eval/token with the exact brief payload and fresh-user response.

## Ordered implementation tasks

1. Migrate users, profiles, sessions and bearer credentials with owner foreign keys. Keep the login identifier unique, use a maintained password-hashing implementation and store only a verifier. Eval users need no login password. Ensure a failed profile insert cannot leave a partially created eval identity.
2. Implement sign-up, login and logout with server-managed, expiring sessions and secure HTTP-only cookies on the deployed app. Derive the owner from the verified session on every profile/token operation. Reject unauthenticated requests and cross-origin state-changing browser requests. Logout invalidates the session in storage.
3. Build one validation path for profile forms and eval profiles. Allow the four PRD diets and seven canonical allergens. Expand nuts to peanut and tree_nut, milk to dairy, prawns to shellfish. Surface unsupported names to the user and retain the warning through editing. Never claim an unsupported restriction has been checked.
4. Implement onboarding and profile editing together. Pair a typed delivery address with user-supplied or confirmed coordinates, validate latitude/longitude, and request a new confirmation when the address changes. With city alone, resolve the documented city centre. Keep address, coordinates and restrictions consistent in one save. Verify persistence after logout/login.
5. Issue opaque personal tokens with a revocable server-side credential record. To meet repeat viewing, protect recoverable token material with a server-held key and restrict reveal/copy to the authenticated owner. Keep bearer values out of URLs, traces and logs. Reject revoked tokens on the next lookup.
6. Implement POST /api/eval/token independently of browser login. Validate the brief's JSON, create a fresh profile and credential atomically, return only the token field, and disable caching. Test malformed profiles, two requests with identical inputs and isolation from existing personal accounts.
7. Connect real form submit, error, retry and success states on sign-up, login and profile. On completing onboarding open Genie. Exercise two separate browser sessions and revoked credentials. Record the profile/auth test command and a redacted example of the eval response shape.

## Frontend work in the same phase

Connect account forms, profile editing and personal token controls together. Route completed onboarding to Genie with the user's empty cart. Handle signed-out access, validation and session expiry across pages.

### First hosted deployment

On 2026-12-25 the owner selected direct Production deployment with one Neon database. The initial Preview was already underway. After its checks, remove temporary access and Preview settings, deploy the passing accounts revision to Production, then check persisted profile edits across login sessions. Use disposable PostgreSQL for the local suite.

## Working version and browser walkthrough

On `phase/02-accounts`, start signed out, create an account, complete onboarding and reach Genie. Return to Profile, edit a restriction and delivery location, and reveal or copy your own token. Log out and back in to see the saved values, then revoke the token. Chat and checkout stay visibly unavailable until their phases.

On phone and desktop, submit an invalid profile, correct it, save and reload. Check the same account in a fresh session and confirm a second account sees its own data. Verify token revocation through the credential checks below. Use real sessions and PostgreSQL for this walkthrough.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Record the preview and production URLs, tested revisions, migration/seed results and observed account persistence. Keep secret values and session data out of the evidence. A failed production smoke check keeps the deployment milestone open before Phase 03.

Exercise sign-up through logout and login, persisted edits, all four diets, allergen synonyms and unknown allergens. Verify two identical eval requests create distinct users, bearer lookup and revocation, and cross-user profile isolation.

## Execution evidence

2026-12-25 implementation entry on phase/02-accounts at a409909. Confirmed main and phase/01-foundation match HEAD. Repeated the commands below successfully including both Edge widths. Windows user lookup required running the database check outside the sandbox. Stopped its orphaned postgres child after successful assertions to release the output pipe (exit 0).

2026-12-25 foundation handoff on Windows at a409909. Local main, origin/main, phase/01-foundation and phase/02-accounts resolved to the same commit. Reran npm.cmd run dataset:check, npm.cmd run typecheck and npm.cmd run build successfully. The node scripts/test-database.mjs checks reported migration, seed and verification twice and preserved referencing state. With BROWSER_CHANNEL=msedge, npx.cmd --no-install playwright test passed both 390px and 1440px checks; stopped the test-owned server after assertions. Account implementation and hosted checks are pending.

### 2026-12-25 local account checks

Tested phase/02-accounts at `74d69c3` with Node 24, npm 11, PostgreSQL 19 and Edge on Windows. Local checks passed. Phase remains open.

- Ran `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck` and `npm.cmd run build`. The locked install, typecheck and production build succeeded.
- Ran `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts`. This supplies disposable DATABASE_URL, TEST_DATABASE_URL and TOKEN_KEY values, migrates both schemas, seeds and compares the full catalogue twice and starts Next on 127.0.0.1:3174. Both comparisons passed and the referencing row survived. All three Playwright tests passed. Initially signup returned 403 at both widths. Comparing Origin against the request Host with HTTPS required away from loopback fixed the mismatch. Cross-origin writes still returned 403.
- At 390 and 1440 px, opening /profile signed out led to login. Signup at /signup led to onboarding. Zero budget blocked submission. A corrected city-only profile opened Genie with an empty cart and disabled chat and placement. Editing the address reset confirmation. Saved coordinates, nuts, milk, prawns and sesame, revealed the personal token, logged out and signed in from a fresh browser. Reload showed the saved address and sesame warning. The same credential was revealed again. Another account had a blank address and an attempted owner override returned 400. Revocation invalidated lookup and session expiry redirected to login.
- POST /api/eval/token returned only `{"token":"<redacted>"}` with no-store. Two identical inputs resolved to separate owners. Checked all four diets, Delhi centre, nuts expansion and malformed input (400). Following brief.md line 22, unsupported allergens remain on the new profile. A milk and sesame request returned 200 with X-Twiggy-Warning, stored dairy as tracked and sesame as unsupported. The warning header excludes personal details. The browser identifies each unsupported name. MCP transport checks belong to Phase 04.
- City-only coordinates are the fixed latitude/longitude pairs in lib/profile.ts, also displayed in the form. For a standalone run use a separate database, set server-only DATABASE_URL and TOKEN_KEY (32 random bytes as 64 hex characters), run `npm run db:migrate`, `npm run db:seed`, `npm run db:check`, `npm run build`, `npm start` and visit /signup.
- Blocked before first Preview. No connected Neon or Vercel account, local CLI authentication or project database configuration was available. No hosted URL yet. Resume with isolated Preview setup, repeat the preceding migration and walkthrough over HTTPS, then follow the Production milestone. Use distinct keys and databases. Keep main at a409909 until Preview acceptance.

### 2026-12-25 hosted account checks

On phase/02-accounts, linked hd-anna/twiggy-genie with `vercel link --yes --project twiggy-genie --scope hd-anna`. Confirmed an empty Neon schema and pooled TLS connection. Ran `npm.cmd run db:migrate`, `npm.cmd run db:seed`, `npm.cmd run db:check` using DATABASE_URL in ignored .env.local. Both schemas applied, and verification matched all 120 restaurants and 3,000 dishes.

With DATABASE_URL and TOKEN_KEY set via `vercel env add <name> --environment preview --sensitive --yes` using stdin, ran `vercel deploy --target preview --yes --no-wait` at 816e680. The protected https://twiggy-genie-3qav0p88q-hd-anna.vercel.app deployment passed the Edge journeys described above at 390 and 1440 px and the eval credential suite. Used a temporary Playwright base URL and authorized Vercel session. The owner chose to use this database directly in Production. Set both sensitive variables for production via stdin, removed their Preview entries, revoked the automation credential and retired the temporary deployment. The database retains synthetic accounts from verification.

Ran `vercel deploy --prod --yes` at edfde77. The team alias redirected to Vercel sign-in. The canonical public URL returned HTTP 200 at /signup, but a fast form submit reloaded /profile with empty fields. Disabled account forms until React mounts, switched the smoke test to the canonical public domain and included both widths. Repeated `npm.cmd run typecheck`, `npm.cmd run build` and `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts`. Both seed comparisons and all three local tests passed.

**Passed at 1aca00a.** Ran `vercel deploy --prod --yes` and `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='1'; npx.cmd --no-install playwright test`. Both live Edge tests passed on https://twiggy-genie-iota-tawny.vercel.app/signup. At 390 and 1440 px, signed up dedicated identities, saved a veg profile, reached Genie, edited the default budget from ₹500 to ₹575 and entered nuts and sesame. Logged out, authenticated in a fresh session, reopened Profile and verified ₹575, peanut, tree_nut and the unsupported sesame warning. Logged out successfully. Use a new PowerShell session or remove TWIGGY_LIVE_SMOKE before running local tests.
