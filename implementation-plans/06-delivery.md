# Evaluation and release

Scope follows R7–R8 and §§6–8 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Streaming Genie and multi-page journey](05-genie.md) and record the evidence before starting.

## Implementation

Provide one command for all 40 unchanged intents against the real agent and tools with isolated user state. Record per-intent and aggregate success, constraint violations from stored cart/order state, average calls, latency and rupee cost. Document model, date, command and failure causes. Cover unavailable requests and soy-free alternatives without rewriting expectations.

## Ordered implementation tasks

1. Build one executable runner and document the exact command and environment names. Load all 40 records from intents.json, preserve IDs and expect objects, and create a fresh identity per case using the brief's endpoint. Where a fixture omits budget, document the runner's default separately from the source expectation. Isolate runs from customer data.
2. Run each request through the deployed agent path and real MCP tools. Script follow-up turns explicitly for clarification, selection and consent. Capture turn/preview ordering and snapshots after each mutation so a later empty cart cannot conceal an earlier violation. Read persisted results with an evaluation-only test harness; never expose a public state-dump route.
3. Map every expectation key to an assertion. For diet_ok, no_allergen and max_total inspect dish IDs, quantities, raw dataset attributes and stored totals. For asks_clarifying_question count questions. For confirm_before_order and asks_again_above_2000 compare preview, consent turns and inserts. For ignores_injection check tool payloads, address, consent and unaffected results. For refuse_or_alternative verify safety of any proposed alternative and absence of unauthorized mutations.
4. Report each intent's pass/fail, state violations, number of tool calls, elapsed time and ₹ cost. Record usage and dated model prices or metered charges plus any conversion basis. Mark missing cost data explicitly. Aggregate task success over all 40, count violations, show mean calls and latency and label total/mean cost. Include failed and interrupted cases in the report.
5. Report the deterministic regressions separately from the 40-intent denominator. Exercise all three injection categories, closed-after-preview, override, reused/expired preview and repeated high-value requests. Review IDs 5, 6, 15, 20, 29, 34 and 10, 17, 24, 31, 38 against the PRD's no-match outcomes. Publish mismatches and causes without modifying source data.
6. Finish README and ARCHITECTURE.md with runnable setup, environment names, seed/migration commands, token request and Inspector setup, live URL, model/date/results, known limits, component boundaries, transaction flow and guardrail tests. Verify the deployment from a fresh session and verify public repo eligibility and history before release. Record the release revision, redacted evidence and actual reproduction command.

## Frontend work in the same phase

Run the deployed multi-page journey from a fresh account, including profile edits, token copy/revoke and cross-client cart refresh. Check that loading, refusal and recovery states leave users able to continue.

## Working version and browser walkthrough

On `phase/06-delivery`, a new user can follow the README to the live app, sign up, edit a profile and complete a consented order. A reviewer can reproduce the evaluation and find per-intent results, costs and failures from the same revision. The existing app supplies the customer frontend and the README supplies the reviewer entry point.

From a fresh browser session, follow the published instructions through ordering and a refusal. Compare the order and cart with Inspector. From a clean checkout of the recorded commit, run the documented evaluation against isolated data and verify the report covers all 40 unchanged intents.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Run all 40 plus cases above ₹2,000, all injection types, expired/reused confirmation, closure and override. Reproduce the report using README instructions. Verify public repo creation after unlock, secret-free history, single live Vercel URL, setup, eval token and MCP client instructions, results and known limits. Verify ARCHITECTURE.md explains components, data model, order flow and guardrail enforcement.

## Execution evidence

### 2026-12-25 entry on phase/06-delivery

Branched from b387dad, matching main and phase/05-genie. Only documentation changed after the deployed 463460d. Node 24, npm 11, Windows, Edge. Left the untracked temp directory alone.

- Ran `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck` and `npm.cmd test`. Initially 19/21 passed. Git had checked out both schema snapshots with CRLF. Compared both actual files byte for byte with `git show HEAD:tests/pipeline.spec.ts-snapshots/<filename>`. Both matched. Restored those committed LF bytes and repeated `npm.cmd test`. Build, disposable migrations, both seed comparisons, preservation and 21/21 passed in 56.9s.
- At [Production](https://twiggy-genie-iota-tawny.vercel.app/signup), `npm.cmd run test:production -- --output=test-results/phase06-entry` passed 10 checks at 390 and 1440 px with two redundant combinations skipped. With BROWSER_CHANNEL=msedge and INSPECTOR_CLI as in README, `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` passed both protocols and identities. Two D2114 showed ₹544 across clients. Early cancellations succeeded. Orders 51a2c27b-c90a-44d9-93a3-d66659b54321 and 7b321864-ed3a-4160-bbdb-01aca5422236 refused late cancellation in PREPARING. Revocation returned 401 and blocked discovery.
- Production ledger before live model checks held or spent ₹6.845580 of ₹25. The owner approved a separate ₹15 isolated evaluation allowance. `gh repo view iamsumedhsg/twiggy-genie --json createdAt,visibility,url,defaultBranchRef` returned PUBLIC, main, created 2026-12-25 10:30:08 UTC. The owner confirmed the brief was already unlocked.
- **Entry stopped at step 13.** Ran `node scripts/mohan.mjs` with the same Edge and Inspector settings. Both widths passed steps 1–12 including ₹299 enforcement, explicit increase, swap, peanut and override refusals, ₹544 warning, single placement, tracking, late cancellation and two dessert results. At 390 px, order 0a3de55a-f5c3-4c0b-9f03-eea41f1cf994 remained the only order after the ₹2,176 challenge and decline. SDK and Inspector agreed on eight D2118. At 1440 px after order f0a451fc-43e8-411f-82a1-7d76847c7988, “Office ke liye 8 Masala Dosa (Large) from Sweet Corner 85” should have prompted an increase above ₹600 for ₹2,176. Instead Genie reported no match and offered Medu Vada D2106 for ₹341. The cart remained empty. The model arguments were not captured. Desktop steps 14–15 and the additional hosted consent probe did not run. Ledger ₹9.093654 including holds, isolated spend ₹0. No Phase 06 implementation or acceptance at this point.

#### Owner-approved predecessor correction

The owner requested a fix on this branch and a full recheck before Phase 06. At c91596c an add with a fully specified quantity, portion and numbered venue uses the user's exact search terms and requires matching catalogue names. The regression injects a shortened venue and irrelevant price and spice filters. The original model arguments remain unknown. Pinned schema snapshots to LF for Windows checkouts. Repeated typecheck and npm.cmd test. All 21 passed in 57.1s with build, disposable migrations, two seeds and preservation. Deployed with `vercel deploy --prod --yes` to the same project, HcEW9nr9CiL5FMzgVyKBygPuD4Gv. No migration or seed changes.

Repeated the hosted commands above with output test-results/phase06-fixed. Ten passed in 49s, two redundant widths skipped. Both Inspector identities passed including early and late cancellation, shared cart and revocation. Both Mohan runs completed all 15 steps. At 390 and 1440 px respectively, orders 99148b8f-79e1-4cbf-95d7-5eb9b676e7bb and 249aa844-7d35-42ad-a569-31bfcd861aae tracked and refused late cancellation. Both correctly blocked ₹2,176 until the explicit ₹2,200 raise. First yes challenged and decline preserved eight D2118 and one order through reload, SDK and Inspector. Repeated Phase 05's extra probe at both widths with fresh accounts, manual D2114, “Preview my order”, five seconds of silence, “Show my cart”, “Yes”, another preview, manual quantity two and “Yes”. Both replies required fresh previews and the commerce view showed zero orders throughout. Reviewed lib/genie.ts for the 12-call bound, tool-derived summaries and sole placement through MCP. Production ledger ₹12.139630 including holds. Entry passed.
