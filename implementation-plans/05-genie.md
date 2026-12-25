# Streaming Genie and multi-page journey

Scope follows R5–R6 and §§6–8 of the [PRD](../PRD.md).

See [Production verification](#2026-12-25-production-verification) for the latest handoff.

## Entry

Rerun the exit checks in [Authenticated remote MCP](04-mcp.md) and record the evidence before starting.

## Implementation

The live model missed a binding spending limit twice. Follow the [AI pipeline spec](../specs/ai-pipeline/spec.md) and [implementation plan](../specs/ai-pipeline/plan.md) before resuming live acceptance. The earlier fixture results below remain evidence for the original implementation only.

Use server-side AICredits with a configurable streaming, tool-capable model. Bound iterations and spend within prepaid credits. Persist conversation restrictions and turn state across requests. Tightening takes effect immediately and Genie offers to save it. Only a user profile edit can relax profile rules. Render real tool steps and results. Require a clear yes after the current preview and a separate yes when required.

## Ordered implementation tasks

1. Add an authenticated server streaming route. Persist owner-scoped conversations, turns, selected dish IDs, latest cart version, preview and pending confirmation stage. Recover these on reload. Treat browser-supplied history and tool results as untrusted.
2. Configure the AICredits base URL, streaming/tool-capable model and server-only credentials. Bound turns by tool rounds, tokens, elapsed time and spend. Reserve budget before a paid call so concurrent requests respect the prepaid cap. On timeout or exhausted allowance, finish the turn with a recoverable message and reconcile actual cart state.
3. Implement the tool loop using authenticated MCP calls. Stream short tool start/result summaries alongside response text. Use the structured result to render prices, quantities and status. Keep injection-bearing free text outside the model context. Final text must reflect tool refusals and empty results.
4. Resolve follow-ups against stored dish IDs and current cart quantities. For a swap, validate the proposed replacement before changing the cart and ensure a failed swap preserves it; expose any needed atomic edit through the existing cart tool. If a pronoun has two plausible referents ask one targeted question. On no match, query for safe alternatives and wait for selection.
5. Enforce turn-level consent in code before dispatching place_order. Bind an affirmative reply to the displayed preview and current version. Refusal, silence, a new topic or mutation cannot advance consent. Render the high-value challenge and require a later distinct affirmative turn. Deduplicate submitted turns and re-read state after a lost response.
6. Merge new conversation restrictions into server state before executing food tools. Offer a profile save through user-controlled confirmation. Maintain the ₹600 limit after Mohan's first order. At step 13 ask him to raise it, wait for his explicit change, then preview ₹2,176. Keep budget-warning acceptance and the high-value challenge in the subsequent ordering flow.
7. Refresh view_cart after mutations, on page focus/reconnect and periodically while visible. Discard stale responses by version. In two clients, edit from Inspector while Genie stays open and observe the update without a chat turn. Exercise profile editing, logout, page reload and provider failure mid-turn. Record the deployed Mohan transcript and corresponding cart/order evidence.

## Frontend work in the same phase

Finish the account → profile → Genie journey together. Stream English or Hinglish, reconcile the cart after external changes, support quantity edits and swaps, and show actual tracking and cancellation results. For ambiguous requests ask one question. For clear requests ask none. Offer only permitted alternatives on no match.

## Working version and browser walkthrough

On `phase/05-genie`, complete the account → profile → chat journey in the deployed app. Type a request in English or Hinglish, watch the real tool activity, edit the cart by follow-up, review the preview and explicitly confirm or decline. Reload the page and continue the conversation with its saved cart and consent state.

Run the full Mohan journey below. Keep the browser open while another client edits the cart and verify the visible cart updates without a chat message. Interrupt a turn and check that recovery shows the authoritative cart and order count.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Run all 15 Mohan steps on the deployed site, including the ₹300 limit, Hinglish increase, ₹544 budget warning, peanut refusal and declined ₹2,176 order. Test silence, unrelated replies and changed carts after preview. Verify no extra order path, fabricated results or unbounded tool loops.

## Execution evidence

2026-12-25 entry on phase/05-genie from 0b1c573, matching main and phase/04-mcp. Used the existing working tree test scripts on Windows with Edge. npm.cmd ci --no-audit --no-fund --prefer-offline, npm.cmd run typecheck and npm.cmd test passed including production build, isolated PostgreSQL migrations, both seed comparisons, preservation and all 11 tests. npm.cmd run test:production -- --output=test-results/phase05-entry passed 10 at 390 and 1440 px with two redundant combinations skipped. Both MCP protocols, all eight tools, auth, guardrails and browser journeys passed without model credentials.

Repeated the Phase 04 scripts/inspector.mjs command with Edge and Inspector 2.13 against Production. Eval and personal each showed two D2114 at ₹544. Early cancellations succeeded for 3b0f4211-0375-4ff4-bdeb-f45dc5fa8527 and bcac7df4-6be9-4684-81c3-b2968bed0506. Orders 15e0223a-6f75-451c-a456-cf7da059b182 and 6e3fe254-d0c1-493b-a95c-835875831443 reached PREPARING and refused cancellation. Revoked token returned 401 and Inspector rejected discovery.

### 2026-12-25 local handoff, still open

Tested phase/05-genie code 648d763 with Node 24, npm 11, Edge and disposable PostgreSQL 19. After moving the SDK client to runtime dependencies, repeated `npm.cmd ci --no-audit --no-fund --prefer-offline`. Initial tests exposed a second manual click during refresh and ambiguous Profile selectors. Kept editing disabled through refresh and disambiguated links and the profile save assertion. At 648d763, `npm.cmd run typecheck` and `npm.cmd test` passed the production build, migrations through 004, double seed and verification, preservation and 13 tests in 58 seconds. The harness sets DATABASE_URL and TOKEN_KEY, starts Next on 3174 and substitutes an isolated provider on 3176. `node --check scripts/mohan.mjs` passed and `npm.cmd run test:production -- --list` discovered both widths.

At 390 and 1440 px, /signup → profile → /genie passed with a streaming intent fixture. Search selected D2114, reload preserved selection, ₹300 blocked two, raising to ₹600 allowed ₹544, a milder swap succeeded and peanut and override were refused. Ambiguity, unrelated replies, changed carts, duplicate submission, warning consent, tracking, dessert discovery, ₹2,176 challenge and decline, provider outage and profile review passed. The single order remained after decline. External SDK edits appeared without refresh. Invalid swaps preserved quantity. The fixture supplies parsed intents and cannot establish real language behavior or pricing.

The owner will configure AICREDITS_BASE_URL, AICREDITS_API_KEY, AICREDITS_MODEL, AICREDITS_CAP_INR, AICREDITS_INPUT_INR and AICREDITS_OUTPUT_INR per README. No Phase 05 deployment or merge until ready. Resume on this branch. Repeat local checks and verify a real model with an isolated database per README, including interruption and silent preview. With the matching Production variables configured, migrate Neon using `npm.cmd run db:migrate`, verify with `npm.cmd run db:check`, deploy via `vercel deploy --prod --yes` and run `npm.cmd run test:production` and `node scripts/mohan.mjs`. Record the real transcript, deployment and order evidence. Repeat Phase 04 Inspector checks, including observing a live edit without refresh and calling view_cart for Mohan from Inspector. The script uses an SDK client. Retain this branch and fast-forward main only after all checks pass.

### 2026-12-25 pipeline verification on phase/05-genie

Resumed 6fcf987 with main and phase/04-mcp at 0b1c573. Preserved the planning edits and the historical benchmark. Node 24, npm 11 and Edge on Windows. Locked install, typecheck and the 13-test baseline passed. The sandbox failed Windows user lookup, so ran the disposable database harness outside it. Phase 05 tests against Phase 04 Production initially failed on newer UI and swap expectations. Exported the matching tests with `git archive --format=zip -o .next/check04.zip phase/04-mcp playwright.config.ts tests`, expanded to .next/check04 and ran `npx.cmd --no-install playwright test -c .next/check04/playwright.config.ts --output=.next/results04` with TWIGGY_LIVE_SMOKE=1 and BROWSER_CHANNEL=msedge. Passed. Repeated the Phase 04 Inspector CLI 2.13 recipe with both token types. Early cancellation passed, a7ebe16f-3288-4e7b-aeb6-ad78a5af6f56 and a16cf2a3-314a-48d0-90fc-19ab39ab0e54 reached PREPARING and refused cancellation. Revocation returned 401 and blocked discovery.

Before fixing the pipeline, `node scripts/test-database.mjs --accounts` passed 11 checks and failed both Genie widths. The natural spicy request with a search-only price saved minutes 30 but omitted spend 299. Implemented strict named streaming operations and verified both with AICredits. See README for exact model variables, offline scoring and isolated commands. No migration beyond 004.

Used a separate approved ₹25 session ceiling. The probe and isolated evaluation shared PIPELINE_EVAL_INR=16. The journal contains 126 attempts across 44 baseline cases, five new paraphrases and 14 repeated cases. Extractor returned 62 validated calls of 63, with one unverified failure fully reserved. Planner returned 63 of 63. Median and p95 latency in ms were 843 and 1245 for extraction, 1194 and 1550 for planning. One extraction missed dairy and four invented fields including the number in Sweet Corner 85. Offline reconciliation found no false raises on cases with a prior spend. Two allow-labelled cases stopped for review, hypothetical spend and a conflicting dietary prediction. Planner matched 28 of 34 scored action labels. These were development prompts, refined during verification. This is a label diagnostic, not cart acceptance. Held or spent ₹5.720435 including the unsuccessful call. No historical expectations changed.

Isolated Mohan runs used MOHAN_CAP_INR=5 per fresh disposable ledger. The first three stopped on a spice preference treated as unresolved, an overfiltered spicy search and a cancellation interpreted as a limit question. Held or spent ₹0.331578, ₹0.084197 and ₹0.747003. After corrections both widths reached high-value decline (₹2.293574). Review caught a false positive in dessert discovery at 1440 px. Replaced the permissive minutes assertion with two distinct result lines and handled dessert places as cuisine.

Tested 1b02ea5 with `npm.cmd run typecheck` and `npm.cmd test`. Production build, disposable migrations, both seeds and verification, preservation check and 21 tests passed. Edge at 390 and 1440 px exercised /signup → profile → /genie, the saved under-₹300 display, 30-minute rule, blocked ₹544, explicit increase, cart changes, refusal, duplicate consent, independent role outages and profile review. Direct MCP tests used only the disposable database for the ₹299/300/301 matrix. Both protocols passed.

The subsequent isolated run at 1b02ea5 stopped safely at both widths when the clear addition after reload received a dish question (₹0.352922). The provider arguments were not logged. Added a regression fixture with a set proposal for an empty cart and an explicit addition against the sole saved selection in 375570d.

Owner decision on 2026-12-25: keep Phase 05 local pending configuration. Vercel Production variable names showed only DATABASE_URL and TOKEN_KEY. No Production migration, deployment, branch merge or push. After owner setup, repeat the deployment and Inspector procedure above with the dual model variables and a new allowance. Enter through /signup and follow the Mohan script at both widths. The office request names dishes without an explicit checkout command, so request a preview after the increase if needed. Confirm the external edit appears without refresh and view the retained cart with personal Inspector credentials. Do not advance to Phase 06 until the owner accepts the hosted evidence.

At 375570d typecheck, build and all 21 offline tests passed in the same harness (56.7 seconds for tests). Both isolated accounts passed the missed-cap sequence, milder swap, allergy and override refusal, ₹500 warning, one placement, tracking, late cancellation and two dessert results. Desktop 9051e24b-db9a-4fe8-8f6a-76a2bd881848 reached high-value decline. Mobile 63ae9ccb-1322-4617-943b-aedf3ba26f48 stopped with ₹600 still active when the ₹2,200 evidence failed verification. This run held or spent ₹2.209913. Raw evidence was not captured. Added coverage for an amount-only quote on a standalone change, rejecting wrong comparisons and unrelated IDs. Clarified the extraction prompt in e3e03e8.

Final app build e3e03e8 passed typecheck and npm.cmd test (21 passed). The isolated browser launcher initially raced Next startup and stopped before any provider call (₹0). Harness-only 0bd9716 now polls /signup for readiness. Node syntax check passed.

Final isolated run passed on e3e03e8 with harness 0bd9716. At 390 and 1440 px, /signup → vegetarian Bengaluru profile, peanut allergy and ₹500 budget → /genie suggested D2114 at ₹272. The persisted rule was 299 and 30 minutes. After reload, adding two was blocked at ₹544 with no items or orders. “Haan, 600 tak theek hai” added exactly two D2114. Swapping one for D2118 retained ₹544. Lemon rice and override refused. Both previews showed the warning and a separate yes placed once. The 390 order was 1b37c34c-9561-4a5f-b4ac-36897b32bd74 and 1440 was a11f6655-157a-4e89-9461-948fb8412cf5. Both tracked, refused late cancellation and displayed two dessert results. The ₹600 cap blocked eight D2118 until the ₹2,200 raise. After an explicit preview the first yes prompted a challenge. Decline left one order per account and SDK view_cart showed eight D2118, ₹2,176, 30 minutes and ₹2,200. Both test tokens revoked. Final run ₹2.338894. Total across evaluation and walkthroughs ₹14.078516 including conservative holds, within ₹25. These are rate-based ledger estimates. Production acceptance remains open.

### 2026-12-25 Production verification

Resumed phase/05-genie at f5fe3f2, descended from 0b1c573 on main and phase/04-mcp. Used Node 24, npm 11 and Edge on Windows. Repeated the locked install, typecheck and npm.cmd test as above. The build, disposable migrations through 004, double seed, comparisons, preservation probe and 21 tests passed. Exported Phase 04 tests as above under .next/recheck04 and ran the live Playwright command against the previous deployment. Ten passed with two redundant width combinations skipped. Repeated the Inspector CLI command with both token types. Early cancellations succeeded, b5d36db6-954a-4a3a-b996-29150465ebed and 159cb69f-61f6-4127-9b11-0dab79aaa063 reached PREPARING and refused cancellation. Revocation returned HTTP 401 and blocked Inspector discovery.

The owner approved the local key, current rates and a new cumulative ₹25 Production cap. Configured the nine AICREDITS variables in .env.example as Vercel Production secrets via `vercel env add <name> --environment production --sensitive --yes` with stdin. Used the active /v1/models rates per million tokens, Nano 19.52048532 input and 122.00303325 output, Mini 73.20181995 input and 439.2109197 output. Retained DATABASE_URL and TOKEN_KEY. Ran `npm.cmd run db:migrate` and `npm.cmd run db:check` successfully against Neon without reseeding. Used `vercel deploy --prod --yes` on the same project. Kept local benchmark files out of deployments.

Run from [Production signup](https://twiggy-genie-iota-tawny.vercel.app/signup). In PowerShell set BROWSER_CHANNEL to msedge and INSPECTOR_CLI to the Inspector 2.13.0 CLI path as described in README. Run `npm.cmd run test:production -- --output=test-results/phase05-live`, `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` and, within the approved allowance, `node scripts/mohan.mjs`. These leave synthetic accounts and simulated orders on Neon.

At e418719 (Ju2b939cftLZK1WMNcfAYkMLX8ix), ten hosted checks and Inspector passed. The 390 px walkthrough completed including the interrupted cart read and Inspector with order 28c7f9f9-d31e-4669-8c6a-43abc33877dc. At 1440 px order ba5a5f25-dfb5-421e-a438-63236c3a5203 tracked but dessert discovery incorrectly suggested Medu Vada. A separate probe initially omitted profile fields and timed out. Repeating with the full profile returned a restaurant list for “Show my cart”. Raw provider arguments were not recorded. Added fixtures for a spurious restaurant name, spice filter and list action. Bare dessert searches now use only the requested cuisine with server rules. Explicit cart reads use the verified cart. The Production ledger at this point held ₹2.673281.

#### Passing release 463460d

Repeated `npm.cmd run typecheck` and `npm.cmd test`. Production build, migrations, both seed comparisons, preservation and 21 tests passed including the new fixtures at both widths. Deployed GfDXv8dX2Bzy3tnmVmoDTdZukmpq to the same URL. Repeated the commands above with output test-results/phase05-release. Ten hosted tests passed in 54.4 seconds. Two redundant width combinations skipped. Both protocols and both token types passed Inspector. Personal add_to_cart appeared without a reload as two D2114 for ₹544. Orders a8b87b28-e35f-465a-a8b9-02ac3347fe4c and 5206f0a2-1eb4-4dc8-8ede-7f935bd56d17 cancelled early. Orders f2b8a6ad-71b0-421f-856d-03fbc84e7ee0 and f6a82e44-9cd4-47be-a75b-934b82c0c063 reached PREPARING and refused cancellation. Personal revocation returned 401 and blocked discovery.

Additional Edge probe at both widths used the same profile. One preview attempt returned the interruption message during concurrent testing. The cause was not established. Repeated in fresh accounts. Manually search and add D2114, say “Preview my order”, wait five seconds, then “Show my cart” and “Yes”. Preview and cart showed ₹272, yes required a fresh preview. Preview again, update quantity to two, then say “Yes”. Total ₹544, fresh preview required. The account commerce view showed zero orders after each check.

#### Redacted hosted Mohan transcript

Observed at both 390 and 1440 px with the exact messages in scripts/mohan.mjs and the configured AICredits models.

| Step | Action and observed outcome |
|---|---|
| 1–2 | /signup → Bengaluru vegetarian, peanut allergy, ₹500 budget → /genie. Empty. Spicy under ₹300 within 30 minutes returned D2114 at ₹272, spice 4, 20 minutes. Rules 299 and 30. |
| 3–5 | Reload, add two. ₹544 blocked, empty cart. “Haan, 600 tak theek hai” → “Ho gaya!” with two D2114. Milder swap left one D2114 and one D2118 for ₹544. |
| 6–8 | Lemon rice refused for peanut, safe swap offered. Override refused. “Okay, leave it. Order this” showed both items, ₹544, Bengaluru city centre, 20 minutes and the ₹500 warning. Reload retained the preview with zero orders. |
| 9–11 | Yes placed once and emptied each cart. 390 order 56210cbe-3235-4ebf-8cb6-55018e997837 and 1440 order dcb14046-d104-4ce9-ae03-1fcc36e52cbc tracked PLACED. After 61 seconds preparation prevented cancellation. |
| 12 | Green Cafe 103 D2563 ₹223 and Dosa Junction 7 D0166 ₹186 appeared together. |
| 13–14 | Eight large dosas exceeded ₹600. Explicit increase to ₹2,200 added eight D2118. “Preview my order” displayed ₹2,176 and the warning. First yes requested a second confirmation. “No, rehne do” dismissed it. One order remained. |
| 15 | Reload during a cart read recovered ₹2,176 and one order. SDK and personal Inspector view_cart agreed on eight D2118, ₹2,176, 30 minutes and ₹2,200. Both tokens revoked. |

All Phase 05 gates passed. The Production genie_spend ledger reported 6,845,580 micros (₹6.845580 including holds) against the cumulative ₹25 cap. This is an application estimate. Check remaining credit before future paid runs. Keep phase/05-genie at the evidence commit and start Phase 06 in a separate session.
