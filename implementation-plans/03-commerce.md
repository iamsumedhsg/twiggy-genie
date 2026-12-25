# Catalogue, cart and consent

Scope follows R2–R5, §§6–8 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Identity, profile and tokens](02-accounts.md) and record the evidence before starting.

## Implementation

Implement combined city, cuisine, dish text, veg, spice, price, rating and ETA filters returning matching dishes. Compute straight-line travel at 20 km/h from address or city centre, plus prep time, using the slowest dish for orders. Use is_open for availability. Remove instruction-like catalogue text from client-facing results. Persist user-owned single-restaurant carts with ID-based quantity changes, removals and whole-rupee totals.

Enforce diet, allergens and active request limits in commerce on add, preview and placement. Persist expiring user- and cart-bound previews and consent state. Commit confirmation consumption, order creation and cart clearing atomically. Derive status from persisted timestamps without a background process.

## Ordered implementation tasks

1. Define the commerce boundary before wiring handlers. All operations receive an authenticated principal. A shared evaluator takes the profile, persisted conversation/cart restrictions, candidate lines and current catalogue. Return structured reasons and display text. Call the same evaluator from cart mutation, preview and placement.
2. Store one active cart per user, cart version, restaurant and lines unique by cart/dish. Store preview owner, version, expiry, delivery details, warnings and confirmation stage. Keep order lines as price/quantity snapshots. Enforce a unique order per consumed preview in the database. Scope lookups by owner as well as ID.
3. Search matching dishes first, then group by restaurant. Apply every requested predicate to the same dish. Use safe structured catalogue fields and omit free-text descriptions from tool projections. Compute travel minutes as 60 × great-circle distance in km / 20. Compare limits before display rounding. Use confirmed address coordinates or documented city-centre coordinates when address is absent.
4. In a transaction lock the cart, resolve dish IDs and compute the proposed entire cart. Validate availability, restaurant consistency, nonnegative integer quantities, diet, allergens, user-stated total and maximum ETA. Give quantity zero an explicit removal meaning. Combine stricter diet predicates by intersection and allergens by union. Treat a softer default budget as a preview warning. On refusal roll back all line changes. Increment the version on a successful change.
5. Preview under the current profile and catalogue. Recompute totals and maximum ETA; persist a user-bound ten-minute confirmation for the current snapshot. Return items, warnings, total, address, ETA and ID. A material change to address, restrictions or preview terms requires a fresh preview. A successful order does not clear the active stated spending limit.
6. Place inside one database transaction. Lock the confirmation and cart, validate ownership, stage, expiry, version, accepted warnings and current rules including is_open. Above ₹2,000 the first accepted placement request only records a second challenge. Require that challenge in a later confirmation request. Duplicate first requests must never advance it. On final acceptance insert the order and lines, mark the preview consumed and empty the cart atomically. Handle retries using the stored outcome.
7. Derive lifecycle from persisted placement time and documented demo intervals. Use one clock for tracking and cancellation. Lock the order and determine its current stage before cancellation. Persist CANCELLED as terminal. Drive boundary tests with a controlled clock.
8. Build deterministic tests against real transactions: unchanged state on unsafe adds, edits and refusals; mixed-dish ETA and quantity totals; edits from two clients; expiry just before and at ten minutes; concurrent placement; ₹2,000 versus ₹2,001; closing after preview; cross-user preview and order IDs; cancellation on either side of PREPARING. Compare resulting rows, not just returned messages.

## Frontend work in the same phase

Wire the manual commerce views to the authenticated commerce service, including explicit placement confirmation, tracking and cancellation. Share cart and preview presentation with the Genie page. Show items, total, ETA, address, warnings and pending confirmation. The later Genie agent calls the eight MCP tools for its ordering actions.

## Working version and browser walkthrough

On `phase/03-commerce`, a signed-in person can complete a manual purchase with on-screen commerce controls. Provide a catalogue/menu view with filters, dish IDs or unambiguous dish selection, quantity edits and removal. Show the saved cart, preview, warnings, confirmation, order ID, tracking and eligible cancellation. Human actions use the authenticated commerce service. Keep Genie's conversational ordering reserved for the shared MCP tools.

On phone and desktop, find a dish, add two, reload, change quantity and preview. Decline and verify the cart is intact. Preview again, explicitly accept, and verify one persisted order and an empty cart. Exercise a blocked dish, a stale preview and a high-value order requiring a separate confirmation. Show the server’s refusal or challenge on screen and let the user continue.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Compare filtered results with raw dishes. Exercise duplicate names, second-restaurant refusal, quantity changes and empty cart. Directly test all diets, allergens, strict stated limits and override refusals. Recheck at preview and placement after profile, cart or availability changes. Test accepted budget warnings, separate second confirmation above ₹2,000, expiry at ten minutes, replay and concurrent placement yielding at most one order and an emptied cart. Verify user isolation, automatic lifecycle across requests and cancellation only at PLACED or ACCEPTED.

## Execution evidence

2026-12-25 entry on phase/03-commerce at bee0019, matching main and phase/02-accounts. Only docs differ from 1aca00a. Passed npm.cmd ci --no-audit --no-fund --prefer-offline, npm.cmd run typecheck and npm.cmd run build. With BROWSER_CHANNEL=msedge, node scripts/test-database.mjs --accounts passed both catalogue comparisons, state preservation, both account widths and eval checks including all diets, isolation and revocation. With TWIGGY_LIVE_SMOKE=1, npx.cmd --no-install playwright test passed both Production account journeys from Phase 02, including fresh login and saved edits.

### 2026-12-25 Phase 03 verification

Tested `phase/03-commerce` code `b82fbf4` on Windows with Node 24, npm 11 and Edge. The initial Playwright run needed explicit JSON import attributes. At f0e1a7d the totals spread broke TypeScript result narrowing. Fixed both and repeated the checks.

- Install with `npm.cmd ci --no-audit --no-fund --prefer-offline` as at entry. No dependencies changed. `npm.cmd run typecheck` and `npm.cmd run build` passed. With TWIGGY_LIVE_SMOKE unset, run `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts`. Passed all six tests. The harness supplies DATABASE_URL, TEST_DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL 19 on loopback port 55432, seeds and verifies twice, preserves referencing state and starts the production build on 127.0.0.1:3174. Keep catalogue mutations confined to that database.
- For a separate manual run configure server-only DATABASE_URL pointing at an isolated empty PostgreSQL database and TOKEN_KEY (32 random bytes encoded as hex). Run `npm.cmd run db:migrate`, `npm.cmd run db:seed`, `npm.cmd run db:check`, `npm.cmd run build`, `npm.cmd start`. Start at /signup, then save the profile to open /genie.
- Direct checks compared combined filters against raw JSON and independent distance calculations. D2111 and D2114 kept distinct prices and the slower ETA. All four diets, every tracked allergen, tightened rules, invalid overrides, zero removal, mixed-restaurant and strict spend/time refusals passed. Failed replacements preserved the cart. Profile and availability changes blocked preview and placement. A changed address invalidated consent. Warning refusal, isolation, replay, expiry at 600000 ms and concurrent placement at 599999 ms passed with one stored order, an empty cart and retained spend limit. At ₹2,000 one acceptance sufficed. At ₹2,001 a repeated first acceptance returned the same challenge and zero orders until separate confirmation.
- Demo stages use elapsed seconds since placement. PLACED starts at 0, ACCEPTED at 15, PREPARING at 60, OUT_FOR_DELIVERY at 120 and DELIVERED at 180. Controlled clock checks observed each transition, terminal cancellation at 59.999 s and refusal at 60 s.
- After local success ran `npm.cmd run db:migrate` then `npm.cmd run db:check` with the configured Neon DATABASE_URL. Existing rows matched the full catalogue so no production reseed was necessary. Ran the cached Vercel CLI with `vercel deploy --prod --yes`. Deployment GWyvmyw7gbW7X4scAzvPHT1w6JzG reached READY at https://twiggy-genie-iota-tawny.vercel.app/signup.
- The first live run passed both account tests but both checkout tests exceeded 240 seconds during the high-value scenario. At `c530f35` the only change from the local passing revision was vercel.json selecting sin1 near Neon. Redeployed with the same command, deployment 98Wj36Tzjg5FaN5px9wXe8ZGoCgQ. Ran `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='1'; npx.cmd --no-install playwright test` against the canonical Production URL. All four passed in 27.5 seconds with unchanged timeouts. Unset TWIGGY_LIVE_SMOKE for disposable runs.
- Both locally and on Production at 390 and 1440 px the account persistence journey passed. With dedicated vegetarians allergic to peanut and a ₹500 budget, search and add D2103 showed a peanut refusal. Adding D2114 twice and reloading preserved two. Changed to three, previewed and declined with the cart intact. After another tab changed quantity to two, submitting the old preview showed a stale refusal. Refreshed, previewed again, accepted the warning and placed once. Reload showed one order ID and an empty cart. Tracking and early cancellation succeeded. Eight D2118 cost ₹2,176. The first acceptance displayed the additional challenge and still only one order. Separate acceptance showed two orders and an empty cart. Live checkout took 16.1 and 16.9 seconds respectively. Synthetic identities and demo transactions remain on Neon. All Phase 03 gates passed.
