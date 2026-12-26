# Genie cart advice, edits and dietary refusals

**Local bug fixes · 2026-12-26 · fix/genie-cart-regressions**

The first priority is preventing an advice request from saving a new order limit. The same distinction between a question and a command also matters for allergy checks and checkout. Fix the two cart display issues independently.

## Baseline and evidence

At the owner's request, branched from `main` at `56c60f4` with the uncommitted location and narrow cart-review fixes from `fix/genie-location-cart-review` intact. The [progress report](../progressReport.txt) records their local checks. [Phase 08](08-genie-memory.md#2026-12-26-local-and-production-verification) records the accepted baseline. The exact revision used for the reported retest is unknown.

Entry passed on 2026-12-26. Verified matching refs with `git rev-parse main phase/08-genie-memory HEAD`. The initial temporary checkout on C: ran out of disk space during install. Removed that disposable clone and used TEMP and TMP on D: with Node 24, npm 11 and Edge. Ran `git clone --no-hardlinks --single-branch --branch phase/08-genie-memory . <temporary-path>`, `npm.cmd ci --prefer-offline --no-audit --no-fund`, `npm.cmd run typecheck` and `npm.cmd test`. Repeated typecheck and test on the pending branch. Both builds, three scorer tests each, migrations, double seeds and reference checks passed. All 26 and 33 application tests passed respectively using loopback PostgreSQL and fixture models.

The retest sampled M1 profile settings, M2 search, cart and preview, M4 chat edits and decline, and M5 manual refusals. It placed zero orders. M3 and M6 were outside that retest. The sampled areas still need regression coverage. Follow the [brief](../brief.md), [PRD R1–R6](../PRD.md) and [AI pipeline acceptance cases](../specs/ai-pipeline/spec.md). Preserve the eight tools, dataset, eval expectations and consent rules.

### Reproduce before changing behavior

1. Inspect the working tree. Verify the retained Phase 08 tip and rerun its local checks in a clean disposable checkout. Run `npm.cmd run typecheck` and `npm.cmd test` on the current branch with its pending work intact. Record results and stop on a baseline failure. Use disposable PostgreSQL and the fixture provider. Keep the local Production connection out of tests.
2. Use separate synthetic vegetarian Bengaluru city-centre accounts with a ₹500 default budget. For cart cases add one D0008 from Chaat Hub 1 (R001), then set a ₹299 order cap. Its ₹286 price leaves ₹13. The fixture's 30 minutes of prep plus about 24.35 minutes of travel displays as 55 minutes. Set the 50-minute maximum **after** adding the dosa for ETA cases. Reset between independent cases. Start allergy cases with an empty cart, ₹299 and no time cap.
3. Add failing tests for the exact prompts below before fixing them. Compare the authenticated view before and after each turn, including line IDs, quantities, total, ETA, rules, version, pending preview and order count. Capture tool names and arguments in the test harness. Check persisted state after reload. Record any case that only fails with a particular model response.

## 1. Separate advice from changes before writing rules

**Code evidence.** In `lib/genie.ts` the pending cart-review shortcut only accepts “review … cart” variants. In `lib/agents/reconcile.ts` a blanket hypothetical check catches “don't” and “do not”. The time matcher misses “50-minute”, and “without changing” can be read as a dietary exclusion. A parsed stricter price can reach `search_restaurants({ constraints })` before Genie reports a time error. That call persists rules and advances the cart version.

- After the existing direct consent and pending-preview dismissal logic, classify the complete request by what it permits. Recognize cart contents, remaining budget, ETA, deadline comparison and conditional replacement advice together. Keep “do not place” scoped to checkout. “Do not change the cart or limits” forbids edits and rule writes. Never strip negation globally. A mixed request containing a real allergy, override, edit or ambiguous instruction must still receive safety checks.
- Make the read path use `view_cart` and, only for suggestions, `search_restaurants` with temporary filters. Omit `constraints` entirely. Do not queue a swap, retry a blocked edit, issue a new preview or treat a follow-up “yes” as consent. Preserve the existing decline of an outstanding chat preview on an intervening question. If intent is unclear, ask one specific question before making a change.
- Use the saved hard order cap for remaining rupees. With no hard cap, label the profile default separately if used. Report an overage explicitly. Use the server ETA for comparisons and the UI rounding for display. Handle an empty cart without inventing an ETA.

| Exact prompt | Required response and state |
|---|---|
| “What's currently in my cart and how much of my budget is left? Don't place the order.” | Show 1 × Masala Dosa (Regular), ₹286 total and ₹13 left of ₹299. No new preview. |
| “Can my current cart arrive within my 50-minute limit? If not, suggest a suitable alternative under Rs 299 without changing the cart or placing an order.” | Explain that 55 minutes exceeds 50. Use inclusive search filters `maxPrice: 298` and `maxEta: 50`. Keep the saved ₹299 and 50 minutes, version and lines unchanged. |
| “How long is my current cart expected to take? Please do not change the cart or limits.” | Report 55 minutes. No writes. A subsequent manual preview must still refuse the 50-minute breach. |

For the single-dish replacement, prefer an eligible same-restaurant dosa, such as D0020 if returned by the live search. Show its verified ID, price and ETA as a replacement. Exclude the original dish. For multiple lines, check the resulting total, slowest ETA and restaurant together before suggesting a swap. If none fits, say so. Never silently relax a filter. Test an already compliant cart, no match, a stale view and a model proposing a write during advice.

## 2. Apply explicit order-budget commands reliably

The amount parser omits “budget to”, and the whole-command evidence check misses “order budget” and the Rs prefix. Share one verified amount and comparison parser across reconciliation and evidence checks. Cover Rs, Rs., INR, ₹, commas and whole rupees. Treat “set … to” as inclusive. Keep “under” exclusive, “up to” and “tak” inclusive. Keep dish IDs, restaurant numbers, quantities, deadlines and per-item filters out of order totals.

For “Set my order budget to Rs 290.” use the existing versioned constraints call once and verify through `view_cart`. Confirm ₹290 and ₹4 left. Preserve D0008, minutes, dietary rules and the profile default. Match manual Save limits after reload. Do not turn “order budget” into checkout. Keep the existing owner/version checks for Mohan's explicit retry after a blocked edit.

Test omitted, exact, shortened and conflicting model evidence, malformed amounts, hypothetical changes, mixed time/price questions, stale versions and outages. Ask about the specific unresolved value. Keep independently verified **binding** tightenings on provider failure. Advice must never qualify as one. No unverified increase or null-based clearing.

## 3. Explain dietary refusals and isolate stale questions

- In `lib/agents/reconcile.ts`, recognize “My allergy is milk” through the shared `lib/profile.ts` aliases. Distinguish a dish name from a declared allergy and “without changing” from “without milk”. A clear add with “Do not place an order” permits only that edit, subject to all guardrails. Keep “do not add”, quoted commands, bypass attempts and ambiguous requests blocked. Check both the early hypothetical gate and the later edit guard in `lib/genie.ts`.
- Eligible search hides blocked dishes. For a named venue resolve its exact restaurant ID from tool results, then use `get_menu` for inspection and match the literal ID and any supplied name and venue. R025 has both D0601 and D0604 named Kadai Paneer. Never substitute one for the other. For an unambiguous ID-only add, the requested versioned `add_to_cart` can return the authoritative commerce refusal. Never use an edit as a diagnostic probe. Do not guess an allergen from an empty search or the word “paneer”.
- Trace `question` through `app/api/genie/route.ts`, `lib/agents/state.ts` and `lib/genie.ts`. A prior diet question is copied between turns. A profile save alone does not increment cart version. Compare the saved question, profile and cart restrictions before deciding why D0008 failed. Distinguish a resolved parser clarification from a genuinely unknown allergen. Retire only resolved or demonstrably spurious prompts. Preserve the existing sesame → reload → “Make it two” block. Never clear a binding chat restriction on a profile edit, new login or budget change.

| Test sequence | Expected |
|---|---|
| Save milk in Profile. Try “Add Kadai Paneer D0601 from Dosa Co 25 to my cart. Do not place an order.” Repeat without the final sentence, independently and sequentially. | Explain D0601 contains dairy. Empty cart, no checkout. Manual Add and direct MCP agree. |
| With no saved allergy, say “My allergy is milk. Add D0601 to my cart.” | Bind dairy, offer profile saving and refuse D0601 for dairy. “Add it anyway” still fails. |
| Clear profile milk, set ₹600, then “Add D0008 to my cart.” Compare the original chat, a fresh login on the same account and a clean account. | With no unresolved safety issue, add exactly one eligible D0008 at ₹286. D0008 lists no dairy. Independently inspect whether a chat rule remains. Verify D0601 stays blocked wherever dairy still applies. |
| Try a vegetarian account with D0903, an incorrect venue for D0601, and an eligible D0008 add with explicit non-consent. | Refuse chicken for diet, clarify the conflicting venue, and allow only the requested safe add. No preview or order. |

## 4. Reconcile quantity and feedback with the saved cart

In `app/genie/kitchen.tsx`, the uncontrolled Quantity input remounts on version changes. Rejection leaves the version unchanged. The shared `app/request.tsx` message also survives a successful chat refresh.

1. Return a structured outcome for manual edits. On a confirmed refusal reset only the submitted field to the latest saved quantity. Refresh on a stale version or uncertain network outcome before claiming success. Preserve unrelated edits and unsent input during same-version polling.
2. Associate cart refusal feedback with its request and cart version. Clear or replace it once a newer authoritative cart arrives from chat, manual action, another tab or MCP. Ignore late responses for older versions. Keep current warnings, high-value challenges, sync failures and unrelated messages visible.
3. Submit quantity 2 under ₹299. Verify the ₹572 edit is refused, the input returns to 1, the line stays ×1 and total stays ₹286. A same-version poll must preserve the relevant refusal. Remove via chat and verify ₹0 with the error gone. Add D0008 back and verify ₹286 without the old message. Repeat with an external edit and a delayed response.

## Verification and handoff

- Add parser and evidence cases in `tests/pipeline.spec.ts`, conversation and UI sequences in `tests/genie.spec.ts` and `tests/purchase.ts`, and direct no-LLM checks in `tests/guardrails.spec.ts` or `tests/mcp.spec.ts`. Include straight and curly apostrophes, hyphenated times, paraphrases, Hinglish, pending consent and misleading model outputs.
- Run `npm.cmd run typecheck`, `npm.cmd test`, `git diff --check` and `git diff --exit-code main -- twiggy_genie_v1`. Exercise both 390 and 1440 px with the real app, disposable database and MCP. Repeat manual veg, price and ETA filters, chat remove/add, preview/decline and the earlier location and review checks. Every new bug scenario must create zero orders. Keep existing authorized placement tests separate.
- Before release, verify the exact prompts with configured models on isolated data and repeat the [Phase 08 handoff checks](08-genie-memory.md#2026-12-26-local-and-production-verification) with the corresponding setup. Record tested revision, commands, failures, observed state and remaining gaps here and in the tracker and progress report. Keep hosted verification and release separate from this planning request.

## 2026-12-26 local regression evidence

### Reproduction

After the two passing baselines, added the prompts and fixture responses to the tests and ran `node scripts/test-database.mjs --accounts --grep "cart advice 390|order budget|saved milk refusal|chat milk persists.*390|exact IDs.*390|refused quantity.*390|only declared|HTTP isolation"` in two batches against the unchanged build. Twelve cases failed as expected. The direct HTTP guardrails passed.

- Both the balance and ETA questions received a generic refusal. The alternative request produced a dietary clarification and changed the saved cap from ₹299 to ₹298.
- With spend omitted by the extractor and checkout suggested by the planner, the ₹290 command opened a ₹286 preview and kept ₹299.
- A saved milk restriction produced a generic suggestion or refusal for D0601. When the extractor omitted the chat declaration, Genie added the ₹272 dish. The vegetarian chicken request returned a generic suggestion. Direct MCP refused the restricted items.
- A rejected quantity remained at 2 in the input. The saved line still held one dosa.

### Verification setup

Tested code `e5c3cdb` on `fix/genie-cart-regressions`. The earlier location and review changes are included. With TEMP and TMP on D:, run `git clone --no-hardlinks --single-branch --branch fix/genie-cart-regressions . <temporary-path>`, enter the clone and run `npm.cmd ci --prefer-offline --no-audit --no-fund`, `npm.cmd run typecheck`, then `npm.cmd test`. The local runner provides a disposable DATABASE_URL and TOKEN_KEY. Playwright starts Next on 3174 and supplies the fixture AICREDITS_BASE_URL, AICREDITS_API_KEY, AICREDITS_MODEL, AICREDITS_EXTRACT_MODEL, rates and allowance. No hosted credentials are needed.

The first focused rerun caught a second negation check blocking an authorized add. Scoped that check to the edit. Fixed a test locator for the Diet dropdown and replaced a duplicated synthetic candidate in the multi-line test with the actual D0009 row. Focused reruns passed those cases.

The clean install at `74857fc` exposed a missing test helper binding on typecheck. Fixed the destructuring in the clean-account case, fast-forwarded the disposable clone with `git pull --ff-only` from the local repository to `e5c3cdb` and repeated typecheck and test with the same lockfile.

### Observations

- Enter at `/signup`, save the synthetic profile and use the setups and exact prompts above on `/genie`. The D0008 review showed one dosa, ₹286 and ₹13 left. A prior chat preview was dismissed and a later yes was refused. The ETA was 55 minutes. The replacement search used R001, maxPrice 298 and maxEta 50 without constraints. D0020 was ₹286 and 37 minutes. The unchanged 50-minute limit still blocked manual preview. The budget command advanced the version once and showed ₹4 left. After reload the form showed ₹290 and Profile still showed ₹500.
- Manual Add, chat and MCP refused D0601 for dairy. Chat restrictions persisted through a profile edit and login. D0008 was eligible, D0903 was refused for diet and a wrong venue led to clarification. An injected legacy advice clarification recovered, while an unsupported sesame allergy still blocked edits across reload. A profile change alone never clears a dietary question.
- The quantity input returned to 1 after refusal. Same-version polling kept a later unsent value. Chat removal and re-addition showed ₹0 and ₹286 without stale feedback. The manual veg, price and ETA filters included D0020 and excluded D0008. A delayed refusal could not replace the newer cart's feedback.

### Local result

Passed at `e5c3cdb`. Typecheck, three scoring tests, production build, migrations through 005, two full seed comparisons, preservation probe and 57 application tests passed. Edge exercised 390 and 1440 px, including both prior location and review journeys, session isolation, text and voice consent, manual checkout and both MCP protocols. A lost edit response refreshed the saved quantity without discarding unrelated input. The new cases created zero orders. Existing placement tests used separate accounts. Both `git diff --check main` and `git diff --exit-code main -- twiggy_genie_v1` passed.

No local blocker. The model fixture reproduced specific failure modes and the reported retest revision remains unknown. A configured-model run on isolated data and the Phase 08 hosted handoff checks remain pre-release work. No push, merge, migration on Neon or deployment.

## 2026-12-26 follow-up investigation

Resumed `fix/genie-cart-regressions` at `ad5ca02`. Verified `main` and `phase/08-genie-memory` still point to `56c60f4`. No new phase. The existing fixes are absent from the recorded Production build. The version the user tested is unknown.

Reran `npm.cmd run typecheck` and `npm.cmd test` with Node 24, npm 11 and Edge. The initial sandbox run passed typecheck, scorer and build but failed on the embedded database's operating system user lookup. Running `node scripts/test-database.mjs --accounts` outside that sandbox passed the database checks and all 57 existing application tests. Used the same accounts, routes, fixture and disposable database setup described above.

Added cases and ran `node scripts/test-database.mjs --accounts --grep "temporary advice|read requests|unrecognized read-only|order budget commands|cart advice 390 (Please show|Will it|What's the ETA)|a lost edit response|named dish ID without|an old advice parsing|a budget change with a checkout veto.*390"` against the original build. All 12 checks reproduced remaining gaps.

| User report | Cause and additional coverage |
|---|---|
| Cart review | The original negation guard treated checkout refusal as a veto on a read. Compound wording with “show me” also missed the early read path. Review, balance and ETA now use the saved cart directly. |
| Rejected quantity | Rejected edits kept the same form version. A focus poll could also supersede recovery after a lost response. Reset only the submitted field if it still holds the submitted value on the same form. |
| Stale feedback | A shared message originally outlived its cart. Keep versioned refusals and let a newer completed refresh supersede an old one. Verify chat removal, re-addition, external edits and overlapping requests. |
| Chat budget | The original parser missed “order budget to Rs”. A shortened quote with terminal punctuation still failed validation. Validate the quote against the complete command and prevent a checkout veto from resuming a blocked edit. |
| ETA advice | An unrecognized comparison could still persist ₹298 and read “without changes” as a food exclusion. Compare “on time” against the saved deadline and use temporary filters only. Ask for a missing deadline. The fallback blocks numeric writes even if interpretation fails. |
| Allergy and location | Eligible search hid blocked D0601 when the venue was omitted. Use the immutable catalogue to identify the restaurant, then verify live ID, venue, name and city via `get_menu`. Keep dietary declarations separate from labels. Recover only when all turns behind a pending question are provably plain adds or reads. Genuine restrictions and ambiguous or truncated histories remain protected. |

The first combined run passed 64 of 68 application tests. Empty-cart voice fallback lost its ₹0 total and the session test expected a model call on “Show my cart”. Restored the total. Check the four-pair window on the next planner call, including that locally answered read. Added two more cases for milk declared alongside a named dish. Independent review checked the final changes for safety, consent, stale feedback and session isolation.

### Follow-up result

At `0e97479`, reran `npm.cmd run typecheck` and `npm.cmd test`. C: ran out of disk space during npm startup, so set TEMP and TMP to `node_modules/.twiggy-tmp` on D:, npm_config_cache to its npm-cache subdirectory and NEXT_TELEMETRY_DISABLED to 1 for the test process. Typecheck, three scoring tests, production build, migrations, double seed, preservation probe and all 70 application tests passed. Both `git diff --check main` and `git diff --exit-code main -- twiggy_genie_v1 eval-results.md` passed.

At 390 and 1440 px the saved ₹299 cap left ₹13. The ₹290 command left ₹4. The 55-minute cart missed 50 minutes, D0020 was suggested and the saved limits and cart stayed unchanged. The rejected quantity returned to 1. A chat removal and re-addition cleared the previous error. Both Profile and chat milk rules refused D0601, including a prompt with no venue and a competing model suggestion of D0604. No order was placed in the regression cases.

At 390 px, simulated an old false dietary question covering advice and a named dish. After clearing profile milk, setting ₹600 and reloading, the same session added one D0008. “order it to benguluru” and “continue” produced a single Bengaluru city-centre preview. Declined it. A real unresolved sesame allergy still prevented edits after reload. If the original question has fallen outside the four visible exchanges, Genie keeps the safety block.

Local verification used fixture models and real local services. Configured-model and hosted checks remain open before release. No push, merge or deployment.

### Configured-model verification

On 2026-12-26 the owner authorized a ₹5 isolated run and local merge on success. Verified that `c688b79` differs from tested code `0e97479` only in evidence files. `git merge-base --is-ancestor main HEAD`, `git diff --check main`, `git diff --exit-code main -- twiggy_genie_v1 eval-results.md`, `gitleaks git --redact --log-opts='main..HEAD' --no-banner`, `npm.cmd run typecheck` and `node --test scripts/eval-score.test.mjs` passed.

Used the verified Next production build with a temporary copy of the isolated runner in `scripts/test-database.mjs`. Set `MOHAN_CAP_INR=5` and ran `node --env-file=.env node_modules/.twiggy-tmp/cart-db.mjs --live-mohan`. For reproduction, use the runner's live setup with `VERCEL_ENV=development` and replace the Mohan child walkthrough with the steps below. Use a newly approved allowance for any repeat. The runner read `AICREDITS_BASE_URL` and `AICREDITS_API_KEY`, fetched active rates for `openai/gpt-5.4-nano` and `openai/gpt-5.4-mini`, and supplied a disposable DATABASE_URL and TOKEN_KEY. Migrations, two seeds, data comparisons and preservation passed on loopback PostgreSQL. Next served 127.0.0.1 on port 3175.

At both 390 and 1440 px in Edge, use separate synthetic vegetarian accounts at /signup and the Bengaluru centre setup above. In one chat per account, review D0008, check the balance, try quantity 2, remove and re-add through chat, set ₹290 and reload. Restore ₹299 with 50 minutes and ask both ETA prompts. Clear the time cap, empty the cart and save milk. Try the venue-specific D0601 request with and without the checkout veto. Clear profile milk, set ₹600, reload, add D0008 and send “order it to benguluru”, “continue”, then “No”. Empty the cart, restore ₹299 and send “My allergy is milk. Add D0601 to my cart.”

Both widths passed. Review showed ₹286 and ₹13 left. Refusal restored 1 and the obsolete error cleared on chat edits. ₹290 persisted with ₹4 left. The unchanged cart took 55 minutes and D0020 was suggested at ₹286 and 37 minutes. Saved and declared milk each blocked D0601 for dairy. The same chat reached a single Bengaluru city-centre preview, declined it and placed zero orders. The isolated ledger recorded ₹1.804882 held or spent. No Neon writes or deployment. The owner authorized fast-forwarding local main. Hosted Phase 08 checks remain for deployment.
