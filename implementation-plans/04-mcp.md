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

Pending. Record date, commands or manual steps, expected and observed results, and blockers here. Update the tracker and progress report at session end.
