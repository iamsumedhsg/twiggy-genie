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

### Conversational routing

Final checks passed with `npm.cmd run typecheck`, `npm.cmd run build` and the isolated entry command below with TWIGGY_LIVE_SMOKE=0. Both seeds verified and all 23 tests passed in 1.8 minutes including shared cart context, consent, guardrails and both MCP protocols. No deployment.

2026-12-26 on `genie/routed-chat` at `2b4dd28`. The configured Groq model classifies a turn using the last four exchanges. Explicit dietary restrictions and direct confirmation replies retain server checks. Social replies use Groq. Food discussion and clarification use Muse without tools. Invalid classification falls back to clarification. Only the guarded shopping path has an MCP client. Saved limits remain available in the expandable cart.

For live checks used the disposable setup below on ports 3194 and 55439 with ₹149 spend. Owner authorized up to 10 Groq and 8 Muse requests. Through authenticated POST /api/genie sent “hello”, “aaj badi garmi hai”, “nah yeh kya hai”, “kuch thanda peene ka mann hai”, “haan dekh under 150”. Only the final turn ran MCP, but initially returned Rasmalai. Preserved beverage intent and reran the last two messages on another disposable account. Genie offered a search, waited for acceptance and reported no matching drink. No cart items or orders. Used 9 Groq and 8 Muse requests across these checks.

For the local /genie walkthrough use the same messages, interrupt classification, reload before accepting a search, then check no inappropriate Add button appears. With a ₹544 cart ask “Aur batao” and verify clarification without tools. Two runs exposed a missing read-only cart snapshot in clarification and an incomplete test recorder at both widths. Shared the snapshot and recorded non-streamed fixture responses. The final snapshot change was tested with fixtures only.

### Contextual recommendations

2026-12-26 on `genie/routed-chat`. Created checkpoint `98963ac` before implementation. Tested code `1b6b3ae` with the local setup below. Ran `npm.cmd run typecheck`, `npm.cmd run build` and the entry command with TWIGGY_LIVE_SMOKE=0. Fixed initial type errors and updated two English-only assertions after “Aur batao” correctly prompted in Hinglish. All 23 local tests passed with fixture providers, disposable PostgreSQL, both MCP protocol versions and Edge. A separate catalogue check passed all seven preferences after correcting the test to include the Coastal variant of Veg Thali.

For the owner-authorized live check used local Next production on 127.0.0.1:3194 with disposable PostgreSQL on 55439, the same model environment as below and a new Bengaluru vegetarian account with ₹500 default budget. Set spend to ₹149 through the account commerce API. Sent “aaj bohot thand hai”, “toh kuch garam ho jaye” and “nhi kuch aur” through authenticated POST /api/genie within the one Groq and six Muse request allowance. Observed tool-free Hinglish, then D2718 at ₹92, then D1511 at ₹114. Cart and orders remained empty. Afterwards tightened the social prompt to avoid specific drink suggestions, refined language switching and filter inheritance, and reran with fixtures only. The /genie regression test also reloads before rejection, injects an invalid rank and verifies Add to cart uses the displayed eligible ID. Ranking adds at most one Muse call per recommendation. Typical serving styles are inferred from dish names. No hosted changes.

### Muse stream fix

2026-12-26 on `genie/routed-chat` at `b2d78c3`. Owner authorized six Muse requests. Ran three pairs using the configured AICredits models and the protocol payload and decoder with empty history and a synthetic Bengaluru vegetarian cart. The first pair failed parsing despite HTTP 200. The second showed a repeated empty tool finish marker. After the fix both decoded correctly with strict spend below ₹150 and a suggestion at spice level 4 or higher. No live account data or order tools used.

Ran `npm.cmd run typecheck`, `npm.cmd run build` and the isolated entry command below with TWIGGY_LIVE_SMOKE=0. Repeated seeds and all 22 tests passed. At /genie on a new vegetarian Bengaluru account send “hello”, “baaris ho rahi hai”, then “toh kuch chatpata under 150 rupees”. Fixture streams with real MCP returned the expected tool-free first two replies, then a spicy recommendation below ₹150, limit ₹149, empty cart and no orders. Additional tool calls and text after finish still failed validation. Live Groq and hosted journeys unverified.

### Inline chat

2026-12-26 on `genie/routed-chat`, tested `65e9e60`. Follow the local setup below with Framer Motion from the lockfile. Ran `npm.cmd run typecheck`, `npm.cmd run build`, then the entry command with TWIGGY_LIVE_SMOKE=0 and approved local PostgreSQL access. First run passed 17/19. The preview actions fell below the visible thread at both widths. Moved scroll synchronization into the layout effect and included pending confirmation changes. Repeated checks passed all 19 with two seed verifications.

At /genie send the first spicy meal request, check the composer moves down and the dish appears, then follow the saved-cart and checkout journey below. At 390 and 1440 px confirmed the animated transform, inline preview, warning, visible buttons, placement and high-value second prompt. Checked decline on mobile, stale preview invalidation, history, external MCP updates and both protocol versions. Reviewed test-results preview screenshots. Fixture providers only. No deployment.

### Contextual routing

2026-12-26 on `genie/routed-chat` from local main `0f457c0`, tested `b5c60bf`. Owner confirmed Groq with the configured model. Reused the local setup and fixture environment below. Ran `npm.cmd run typecheck`, `npm.cmd run build` and the entry rerun command with TWIGGY_LIVE_SMOKE=0. Embedded PostgreSQL failed to read the Windows user in the sandbox. Reran with approval outside it. Migration, two seeds and verifications, and all 19 tests passed.

In the shared history walkthrough at 390 and 1440 px, send “Aur batao” after “Make it two”. Muse received the expected ₹544 cart and returned a clarification. The router tests also covered a zero cart version, mixed messages and unknown input. Tool-free greetings, interrupted consent, externally edited carts, both MCP protocols and direct guardrail checks passed. No live models or deployment. This follow-up stays on its own branch.

### Entry rerun

2026-12-26 on `phase/05-genie` from local main `e99cc0e`, with existing local package changes. The shared ancestor `87bd2e2` has passing Phase 04 production evidence in `git show 2ee22a4:implementation-plans/04-mcp.md`.

Ran `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; $env:TEMP=(Resolve-Path temp).Path; $env:TMP=$env:TEMP; node scripts/test-database.mjs --accounts`. All passed. The runner supplied DATABASE_URL and TOKEN_KEY, migrated disposable PostgreSQL, seeded and verified twice, preserved referencing state and served Next on port 3174. All 13 tests passed in 51s including signup, profile, Discover, checkout, guardrails, token isolation and both MCP protocols at the applicable widths of 390 and 1440.

Fresh GET requests to https://twiggy-genie-iota-tawny.vercel.app/signup, /login and /mcp returned HTTP 503 DEPLOYMENT_PAUSED. Expected available account pages and an authenticated MCP service. Inspector and hosted journeys cannot run while paused. No hosted data changed. Owner requested fixture models only.

On 2026-12-26 the owner approved local-only implementation and merge using fixture models, real disposable PostgreSQL and MCP. Keep Production paused. Local entry passed. Hosted acceptance remains unverified.

### Routed chat on local main

2026-12-26 on `phase/05-genie`, tested code `79dc23d`. Typecheck initially caught an optional cart result. Added a missing-cart guard. The first browser suite exposed encoding errors in the rupee labels. Restored UTF-8 and reran successfully. After adding Groq streaming, late cancellation and external MCP sync checks, repeated the typecheck, production build and isolated suite from the entry commands. All 17 passed in 1.5 minutes, including the walkthrough below and both protocol versions. Reviewed mobile and desktop screenshots. Rejected fixture tool output on the social route, verified shared history after reload, and observed zero orders after a topic switch. Used installed dependencies and checked the committed manifests separately with `npm.cmd ci --dry-run --no-audit --no-fund --offline`. Git diff checks passed and the dataset is unchanged. No deployment, paid model call or hosted migration.

The 2026-12-26 owner decision supersedes the single-provider setup. Recognized social utterances stream via GROQ_BASE_URL, GROQ_API_KEY and GROQ_MODEL without tools. All other input enters the guarded commerce handler. Muse Ember uses AICREDITS_BASE_URL, AICREDITS_API_KEY, AICREDITS_MODEL, AICREDITS_EXTRACT_MODEL and AICREDITS_REASONING_EFFORT. Server checks handle consent, direct cart advice and dispatch through the owner-scoped MCP server. The new router and chat page reuse the repository's existing commerce interpreter and session persistence from 2ee22a4. No live model usage was authorized.

For a clean checkout of `phase/05-genie` use Node 24, npm 11, PostgreSQL and Edge. Run `npm.cmd ci`, configure .env.local from .env.example for manual use, then `npm.cmd run db:migrate`, `npm.cmd run db:seed`, `npm.cmd run db:check`, `npm.cmd run typecheck`, `npm.cmd run build` and `npm.cmd start`. Use an isolated database. Migrations 004 and 005 are required. For automated verification replace manual database setup and start with the disposable runner from the entry rerun after building. Leave TWIGGY_LIVE_SMOKE unset. The harness supplies model fixtures on loopback port 3176.

At /signup save a vegetarian Bengaluru profile with a ₹500 budget and peanut allergy. In /genie greet Genie, add D2114, thank Genie, reload and ask “Make it two”. Check for ₹544 and a tool trace on commerce only. Preview, ask for a joke and reply yes. Expect no placement. In another account follow the spicy meal journey in tests/genie.spec.ts. Check ₹299 as the inclusive cap for “under 300”, the ₹600 increase, swap, peanut refusal, preview warning, stale and duplicate replies, tracking, cancellation, dessert search and declined second confirmation above ₹2,000. In tests/mcp.spec.ts use a personal token to add two D2114 while chat stays open. Expect the same cart before sending any message.
