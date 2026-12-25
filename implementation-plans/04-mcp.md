# Authenticated remote MCP

Scope follows R4–R5 and §6 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Catalogue, cart and consent](03-commerce.md) and record the evidence before starting.

## Implementation

Expose the official TypeScript SDK over Streamable HTTP at /mcp for 2026-07-28 and 2025-11-25. Bind every call to its bearer principal. Give search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order and cancel_order typed inputs, outputs and standalone descriptions. Map quantity edits and removal into add_to_cart. Return machine-readable refusal reasons and displayable sentences. Delegate writes and confirmation checks to commerce.

## Ordered implementation tasks

1. Mount an App Router handler at /mcp using the official TypeScript SDK and Streamable HTTP. Exercise initialization and tool discovery for both required protocol dates on the selected SDK before wiring mutations. Record negotiated versions. If SDK support is missing, stop and raise the contract issue instead of reporting compatibility from a version string alone.
2. Resolve Authorization bearer credentials before dispatch on every request. Use request-local principal and database-backed state. Write input and output schemas, descriptions, units, limits, edit semantics and refusal examples so an unfamiliar client can discover the full flow.
3. Wire the eight adapters below to the same commerce functions used in phase 03. Input field spellings beyond the brief are implementation choices. Publish the final schemas in discovery and use those same schemas in the Genie client and tests.

| Tool | Inputs and behavior | Successful result |
|---|---|---|
| search_restaurants | Combined search filters and stated constraints | Open matching restaurants with matching dish IDs, prices and ETAs |
| get_menu | Restaurant ID | Sanitized menu with dietary attributes, price and availability |
| add_to_cart | Dish ID and documented add/set quantity operation, including removal | Updated authoritative cart |
| view_cart | Current bearer owner | Current lines, quantities and rupee total |
| preview_order | Current cart and applicable limits | Items, address, ETA, total, warnings and expiring confirmation ID |
| place_order | Preview ID, warning acceptance and second challenge when requested | Order ID/status or a request for a separate confirmation |
| track_order | Owned order ID | Current derived status |
| cancel_order | Owned order ID | Terminal cancellation or reason cancellation is too late |

4. Persist active restrictions on the server and bind relevant restrictions to the cart. Omitting optional arguments or switching clients must not bypass a cart restriction. Validate tool inputs before commerce calls. Test tightening, warning acknowledgement, quantity edits and a duplicate first confirmation directly over HTTP.
5. Deploy the MCP changes to the Vercel project established in Phase 02. Using the README token recipe, perform initialization, discovery and the full purchase flow in Inspector. Use separate orders for timely and late cancellation. Repeat with a personal token, then revoke it. Save redacted transcripts including protocol date, tool names, IDs and final state. Do not include authorization headers.

## Frontend work in the same phase

Connect Genie's cart, preview and status views to tool results. Verify profile token controls by connecting an independent MCP client and observing the same cart after an edit.

## Working version and browser walkthrough

On `phase/04-mcp`, a signed-in user can find the deployed MCP endpoint on the profile/token screen, copy their token and connect Inspector. Use Inspector to edit the cart, refresh the open app and see the same dish, quantity and total. Show preview, placement, tracking and cancellation outcomes in the account’s commerce views. Both clients share one persisted cart and the same consent rules.

Run discovery and the purchase and cancellation checks below without a model. Repeat with a revoked token and confirm rejection. Reopen the browser and verify the owned order and cart match Inspector. The GUI for the external-client walkthrough is Inspector alongside the existing app.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Without an LLM, exercise all eight tools and rerun every commerce guardrail through /mcp. Reject missing, revoked and wrong-user credentials or resource IDs. Exercise both protocol clients. Use MCP Inspector against Vercel with both personal and eval tokens for preview, placement, tracking, eligible cancellation and late refusal. Repeat commerce and tool smoke checks with the model provider unavailable.

## Execution evidence

2026-12-25 entry on phase/04-mcp at 1378efe, matching main and phase/03-commerce. Only handoff documents changed since c530f35. Repeated the Phase 03 commands above the recorded walkthrough in 03-commerce.md. Locked install, typecheck and build passed. Sandbox user lookup failed before PostgreSQL startup (uv_os_get_passwd ENOMEM). Repeated node scripts/test-database.mjs --accounts outside the sandbox with BROWSER_CHANNEL=msedge. Migration, both seeds and comparisons, state preservation and all six tests including guardrails and concurrent consent passed in the disposable environment. With TWIGGY_LIVE_SMOKE=1 and Edge, npx.cmd --no-install playwright test --output=test-results/live03 passed all four Production account and checkout journeys at 390 and 1440 px in 24.4 seconds.

### 2026-12-25 verification on phase/04-mcp

- Used Windows, Node 24, npm 11, Edge and official @modelcontextprotocol/server and client 2.6.0. Before wiring mutations, both clients connected to the authenticated route and listed a temporary view_cart tool. The legacy initialize exchange selected 2025-11-25 and automatic discovery selected 2026-07-28. The initial six tests plus both discovery checks passed.
- Run `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck`, `npm.cmd run build`. With TWIGGY_LIVE_SMOKE unset run `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts`. Locked install, typecheck, build and 11 tests passed at 6317893. No dependency changes afterwards. Repeated typecheck, build and all 11 tests at 87bd2e2 (33.7 seconds). PostgreSQL 19 on 127.0.0.1:55432, two seeds, full verification, preservation probe and production app on port 3174 used temporary credentials. For a separate isolated run configure DATABASE_URL and TOKEN_KEY per project README, run npm.cmd run db:migrate, npm.cmd run db:seed, npm.cmd run db:check, build and npm.cmd start. No new Neon migration or model provider required. Both suites ran without a model client.
- Verified the original account and commerce journeys, then tested both protocols against all eight tools. Tests rejected missing and revoked tokens, foreign confirmations and orders, conflicting diets and allergens, overrides, second restaurants, time and spend violations, stale profiles and carts, closure, expiry and missing consent. Quantity changes and removal passed. Repeated first confirmation left the ₹2,176 cart intact with the same challenge. Concurrent second confirmations returned the same order and emptied the cart. Disposable tests alone changed catalogue rows and timestamps.
- Deployed with `vercel deploy --prod --yes` to the existing project. At 6317893 Inspector rejected late refusals because output schemas only described success. Updated every schema to include reason and message, added regression checks and redeployed 87bd2e2 (GtRULAYqvmDdQ9ocAHkLi2aCqR4F). [Production entry](https://twiggy-genie-iota-tawny.vercel.app/signup) and [Streamable HTTP](https://twiggy-genie-iota-tawny.vercel.app/mcp).
- With Edge set as above run `$env:TWIGGY_LIVE_SMOKE='1'; npx.cmd --no-install playwright test --output=test-results/phase04`. Ten passed in 46.1 seconds. Two duplicate combinations were skipped by design because the personal browser tests already specify their widths. Both 390 and 1440 px passed sign-up, profile persistence, manual checkout and both protocol suites. In Profile reveal a personal token, connect the displayed server and add two D2114. Refresh /genie to see quantity 2 and ₹544. Reload after preview, place and cancel to see the matching warning, order ID, empty cart and CANCELLED. Revocation returned 401. Independently ran Inspector Web 2.13.0 in Edge alongside Genie. Enabled the server, selected Tools then add_to_cart, entered D2114 and quantity 2, executed and reloaded Genie. Inspector and Genie both showed two at ₹544. Revoked that credential.
- Install Inspector using `npx.cmd --yes @modelcontextprotocol/inspector@2.13.0 --cli --help`. With BROWSER_CHANNEL=msedge run `node scripts/inspector.mjs "<Inspector package directory>/clients/cli/build/index.js"`. The script uses the README eval recipe and a new personal account. Both create simulated orders. Initial launcher import needed an explicit runCli call. Inspector reports auth_required after revocation, so the harness checks raw HTTP 401 separately. The latter change only touches the verification script. Synthetic accounts and simulated orders remain on Neon.

### Redacted Production Inspector transcript

A repeat run had an empty CLI response during the second edit. Matched the official launcher exit handling and added subprocess diagnostics. The complete repeat exited 0 with both identities. Each tools/list returned exactly the eight tools. Both called search_restaurants for D2114 and get_menu for R085. Each order used add_to_cart set 2, view_cart ₹544, preview_order, place_order with warning acceptance, track_order and cancel_order.

| Bearer and protocol | Preview | Order | Observed transition |
|---|---|---|---|
| Eval 2026-07-28 | 22090995-b168-4dd7-9cd2-5b946ca8c7d1 | b7762c15-d7a4-4ae0-b0d1-550822bfface | PLACED to CANCELLED |
| Eval 2026-07-28 | 50b571d7-3abe-4836-9b25-56cc93827116 | cb061279-7613-498f-89a8-3db95f819ccb | PREPARING after 61 seconds, late refusal |
| Personal 2025-11-25 | ea1807c2-7634-4a7a-89cc-09f6971d74a8 | 9178997e-2992-4055-babf-31fdca469210 | PLACED to CANCELLED |
| Personal 2025-11-25 | e9b5f401-955e-4c8a-aee4-2006300ce07a | ddf19184-e258-40c5-a768-08f62f247b00 | PREPARING after 61 seconds, late refusal |

Personal browser reloads matched both carts, previews, order IDs, final states and emptied carts. Profile revocation returned HTTP 401 on the next MCP request and Inspector rejected discovery. All Phase 04 gates passed.
