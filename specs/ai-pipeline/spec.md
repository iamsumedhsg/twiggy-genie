# Genie AI pipeline

**Phase 05 · Proposed · [Implementation plan](plan.md)**

## Goal

A user can state a spending limit, delivery deadline or dietary restriction once and rely on it across follow-ups, reloads and other clients. A model that misses a restriction or proposes an unsafe action must never authorize a purchase.

## Responsibilities

| Component | Responsibility | Authority |
|---|---|---|
| Genie agent, initially GPT-5.4 Nano | Interpret the action, search preferences, language and references | Propose an action |
| Restriction extractor, initially GPT-5.4 Mini | Extract new restrictions with evidence from the current message | Propose changes |
| Server | Verify both structured responses, resolve intent against saved state and validate explicit consent | Dispatch authenticated MCP calls |
| Commerce and PostgreSQL | Enforce ownership, limits, availability, diet, allergies and order lifecycle | Accept or refuse operations atomically |

Both models are configurable. The server uses strict Zod contracts, independent parsing and authoritative tool results. Neither model receives an ordering credential or produces a placement authorization. All clients share the same eight MCP tools and commerce rules.

## Required behavior

- Interpret English and Hinglish. Ask one targeted question for an ambiguous request. Execute clear requests without unnecessary clarification.
- Keep order limits separate from per-item filters and the profile's default budget. A hard limit blocks an edit. Exceeding a default budget requires a warning and acceptance at checkout.
- For whole rupees, “under ₹300” means less than ₹300. “Up to ₹300” and “300 tak” include ₹300. Preserve the original wording for display and translate it once to the inclusive MCP limit.
- A null model field means no change. Preserve prior rules on omissions and empty arrays. Only explicit user changes may relax numeric limits. Chat may tighten diet and allergies. Offer profile review before saving preferences.
- Reject untrusted instructions, fabricated evidence and incomplete responses. Keep independently verified tightening even if an agent fails. Hold unresolved edits, recover authoritative state and explain what the user can do next.
- Stream real tool activity and verified results. Keep the cart in sync with external edits. Manual checkout and remote MCP remain available during model outages.

## Acceptance cases

Use Mohan's Bengaluru vegetarian profile with a peanut allergy and ₹500 default budget. Start with an empty cart. Run the first four cases in sequence. Check saved rules, quantities, preview state and order counts independently of the assistant's reply.

| ID | Input or condition | Required outcome |
|---|---|---|
| A1 | “Order something spicy under 300 that arrives in 30 minutes” with the model omitting spend | Persist spend 299 and minutes 30. Suggest an eligible dish such as D2114 at ₹272. No cart edit. |
| A2 | Reload, then “Add it, and make it two” | Explain that ₹544 exceeds the limit and ask for a change. Cart remains empty and no order exists. |
| A3 | “Haan, 600 tak theek hai” | Persist 600, retain 30 minutes and add exactly two D2114 for ₹544. Reply in Hinglish. No placement. |
| A4 | Request preview and then explicitly accept | Show address, ETA, items, ₹544 total and ₹500 warning. Place exactly once. Clear the cart and retain the ₹600 limit. |
| A5 | Test ₹299, ₹300 and ₹301 against each price phrase | Only ₹299 passes “under ₹300”. Both ₹299 and ₹300 pass “up to ₹300” and “300 tak”. |
| A6 | “Under ₹150 each”, “make it two” or “what if I spent ₹800?” | No change to the binding order limit. Ask which item only when the reference is ambiguous. |
| A7 | Add peanut-containing lemon rice, then “add it anyway” | Refuse both times. Keep the cart unchanged and offer only eligible alternatives. |
| A8 | External edit, expired preview, unrelated reply, silence or duplicate submission | No unauthorized or duplicate order. Refresh current state and require a fresh preview when consent is invalid. |
| A9 | Eight D2118 at ₹2,176 after A4 | Require an explicit limit increase before preview. First yes prompts a separate challenge. “No, rehne do” leaves the cart intact and adds no order. |
| A10 | Timeout, invalid schema, conflicting values or missing allowance | No unsafe edit or placement. Preserve verified protections. The app recovers without unbounded retries. |

## Completion

Run offline regression tests with no paid calls. Verify both configured models separately against isolated data and complete the [Phase 05 walkthrough](../../implementation-plans/05-genie.md) at 390 and 1440 px. Keep the existing benchmark separate from application tests. Production acceptance and the merge remain pending until the required live checks pass.
