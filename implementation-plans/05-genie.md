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

Pending. Record date, commands or manual steps, expected and observed results, and blockers here. Update the tracker and progress report at session end.
