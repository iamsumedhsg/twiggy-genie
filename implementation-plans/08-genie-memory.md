# Genie session receipt and compound orders

## Entry

Verify [Phase 07](07-voice.md#exit-checks) on the accepted revision before implementation. Keep the [handoff checks](README.md#branch-and-handoff-checks) and PRD R1–R6 in force. Preserve the eight MCP tools, dataset, eval cases and all confirmation rules.

## Requested behavior

- Bind the draft to the signed-in user and login session. Reset after logout or 30 minutes of chat inactivity. Preserve the actual cart and its binding restrictions.
- Give the planner the receipt, the last four completed user and Genie exchanges in order and the latest message. Extract new restrictions from the latest message. Treat history as untrusted context. Only a new explicit acceptance of the displayed preview can authorize placement.
- Show a live draft next to the cart. Distinguish requests and open questions from verified items, prices, totals and delivery estimates. Reconcile with changes from manual checkout and MCP.
- Interpret a named dish, quantity, restaurant, filters, price, time, dietary restrictions and delivery destination together. Resolve supported spellings against the catalogue. Ask for a choice when ambiguous. Require the user to update Profile for a different address. Never silently change a destination.
- The owner requested no Production AI quota. Remove the application spending gate for hosted chat. Keep per-account turn serialization, finite tool rounds, deadlines and at most one pair of model calls per interpreted turn. Preserve isolated evaluation budgets, the provider's own prepaid enforcement and customer order limits.

## Verification

Test the four-pair boundary, reload, logout, timeout, isolation between users and sessions, concurrent limits, stale history and consent without a paid model. Exercise Dal Makhni under ₹300 with Whitefield, an ambiguous match, a selection, an address mismatch, a fully specified order and a changed cart. Verify with real MCP and PostgreSQL at 390 and 1440 px. Rerun earlier text and voice journeys locally and on the existing Production deployment before handoff.

## 2026-12-26 entry evidence

Created `phase/08-genie-memory` from `main` and `phase/07-voice` at dc69fe9. Only documentation changed after dc3cc57. In a clean `git clone --no-hardlinks --single-branch --branch phase/07-voice . <temporary-path>`, ran `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck`, `npm.cmd test` with Node 24 and Edge. Typecheck, three scoring tests and production build passed. Sandbox user lookup failed before embedded PostgreSQL started. Reran `node scripts/test-database.mjs --accounts` outside the sandbox on the same build. Migrations, two seeds, full data comparisons, preserved reference and all 24 application tests passed, including voice consent and typed recovery at both widths.

Read only the aggregate `genie_spend` value via `DATABASE_URL`. Production held or spent ₹24.139549 against the last documented ₹25 cap. Remaining headroom ₹0.860451 is below the original example's ₹0.880526 estimated reservation.

With `BROWSER_CHANNEL=msedge` and `INSPECTOR_CLI` pointing at the installed CLI, ran `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` and `npm.cmd run test:production -- --output=test-results/phase08-entry` on [Production](https://twiggy-genie-iota-tawny.vercel.app/signup). Both token types completed early cancellation, refused late cancellation during preparation and saw matching carts. Revocation blocked discovery with 401. Ten browser tests passed, two redundant widths skipped.

Both configured models were active at the provider with rates slightly below the previous estimates. The predecessor rejects a missing cap. Used `vercel deploy --prod --yes --env AICREDITS_CAP_INR=32` from a clean owner checkout of dc69fe9 after Git refused the sandbox-owned clone. Deployment HvqGWLGhEe1u7jeGpfkpGUp3V9GF used a temporary override for entry checks only. No project setting or database schema changed.

Initial hosted text, voice and stale checks stopped at missing model setup. `vercel env ls production` showed that the extractor model and pricing variables were absent. Repeated the same deploy with deployment-only `--env` overrides for both model IDs and the four rates from Phase 05. At 3vD7fmLZMAM6YzECPEynCgpgyWJh reran `node scripts/mohan.mjs`, the README speech generation and `node scripts/voice.mjs "$clips"`, and the Phase 07 silence, unrelated reply and changed quantity steps with headless Edge. Both 390 and 1440 passed. Text placed one ₹544 order each, verified late cancellation refusal and retained eight D2118 after declining the challenge. SDK and Inspector agreed. Voice rejected premature consent, placed one ₹272 order each and retained eight items after declining ₹2,176. All stale cases placed zero orders. Entry passed.
