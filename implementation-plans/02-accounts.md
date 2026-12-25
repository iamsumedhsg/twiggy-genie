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

1. After the foundation entry checks pass, configure Vercel Preview with a server-only `DATABASE_URL` for an isolated Neon database and the Phase 02 authentication secrets. Against that database, explicitly run the catalogue and identity migrations, seed the supplied catalogue and verify its rows. Record the actual commands.
2. As soon as sign-up and login work locally, deploy `phase/02-accounts` to Preview. Create a throwaway account over HTTPS, log out, and log back in using a fresh browser session. This checks a database write and a subsequent authenticated read through the deployed app. Continue profile and token work on that preview.
3. Run the full account walkthrough and identity checks against the finished preview. Prepare the separate Production Neon database with its own server-only settings, migrations and catalogue seed. After preview acceptance, deploy the accepted `main` revision to Production. Using a dedicated smoke-test account on the production URL, save a profile edit, log out, log in again and verify the saved value.

## Working version and browser walkthrough

On `phase/02-accounts`, start signed out, create an account, complete onboarding and reach Genie. Return to Profile, edit a restriction and delivery location, and reveal or copy your own token. Log out and back in to see the saved values, then revoke the token. Chat and checkout stay visibly unavailable until their phases.

On phone and desktop, submit an invalid profile, correct it, save and reload. Check the same account in a fresh session and confirm a second account sees its own data. Verify token revocation through the credential checks below. Use real sessions and PostgreSQL for this walkthrough.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Record the preview and production URLs, tested revisions, migration/seed results and observed account persistence. Keep secret values and session data out of the evidence. A failed production smoke check keeps the deployment milestone open before Phase 03.

Exercise sign-up through logout and login, persisted edits, all four diets, allergen synonyms and unknown allergens. Verify two identical eval requests create distinct users, bearer lookup and revocation, and cross-user profile isolation.

## Execution evidence

Pending. Record date, commands or manual steps, expected and observed results, and blockers here. Update the tracker and progress report at session end.
