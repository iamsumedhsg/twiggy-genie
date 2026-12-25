# Streaming Genie and multi-page journey

Scope follows R5–R6 and §§6–8 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Authenticated remote MCP](04-mcp.md) and record the evidence before starting.

## Implementation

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
