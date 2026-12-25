# Phase 05 implementation plan for the Genie AI pipeline

**2026-12-25** · Implemented locally on `phase/05-genie`. See [verification and remaining acceptance work](../../implementation-plans/05-genie.md#2026-12-25-pipeline-verification-on-phase05-genie). The owner requested a local handoff pending Production configuration.

## Session checklist

- [x] Read [AGENTS.md](../../AGENTS.md), the [tracker](../../implementation-plans/README.md), [progress report](../../progressReport.txt), [Phase 05 plan](../../implementation-plans/05-genie.md), [Phase 04 exit checks](../../implementation-plans/04-mcp.md#exit-checks), [PRD](../../PRD.md) R5–R6 and §§6–8, and the [feature spec](spec.md).
- [x] Run `git status -sb` and `git branch -vv`. Resume the existing branch and preserve local work. Phase 04 entry evidence is in the Phase 05 plan. Keep the dataset read-only and do not start Phase 06.
- [x] Establish the offline baseline with `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck` and `npm.cmd test`. Use the disposable database harness. The workspace's `.env.local` was configured for Production Neon.
- [x] In `tests/genie.spec.ts`, reproduce the missed cap with a natural-language request and a fixture returning time plus a search-only price. Assert `view_cart` has spend 299 and minutes 30 before the follow-up. Capture the failure, then add the null-to-omitted adapter regression. No paid calls are needed for these steps.
- [x] Implement sections 1–4 in order, verifying each against [acceptance cases](spec.md#acceptance-cases). Keep model configuration, deterministic validation and authenticated tool dispatch separate.
- [ ] Complete section 5. Record the tested SHA, commands, outcomes, remaining blockers and next step in the Phase 05 plan, tracker and progress report. Retain the branch and follow the tracker's acceptance procedure.

## Files to work in

| Area | Starting points | Change |
|---|---|---|
| Model contracts and prompts | `lib/intent.ts`, new `lib/agents/` modules | Split the current interpreter into two typed operations sharing one bounded client. |
| Reconciliation | `lib/genie.ts`, `lib/profile.ts`, `lib/menu.ts` | Isolate parsing and merging in pure functions. Reuse existing allergen aliases and menu constraints. |
| Persistence and consent | `app/api/genie/route.ts`, `migrations/004_genie.sql` | Validate saved JSON, preserve owner scope and reserve the combined cost. Use a new migration only if the existing storage cannot express the required state. |
| Execution | `lib/mcp.ts`, `lib/commerce.ts` | Reuse versioned tools and commerce checks. Never expose a private ordering path. |
| UI and tests | `app/genie/chat.tsx`, `app/genie/kitchen.tsx`, `tests/genie.spec.ts`, `tests/guardrails.spec.ts`, `tests/mcp.spec.ts` | Show verified limits and refusals. Assert actual cart and order state across clients. |

## Why change the current pipeline

Two real-model trials lost the spending limit in “Order something spicy under 300 that arrives in 30 minutes.” The database retained 30 minutes and the next turn added ₹544. The original model arguments were not captured. The current optional `intent.constraints` allows this omission to pass validation. A search filter such as `maxPrice` lasts one search. The cart limit lives in `constraints.spend`.

In the 432-call isolated benchmark, Mini extracted all constraint fields on 34 of 36 change trials, Nano on 23 and Safeguard on 24. Mini also produced eight false confirmations in 130 opportunities. Those trials used prompt-only JSON and local validation. They do not establish the performance of this proposed pipeline.

A system prompt defines the task. A provider-enforced schema constrains the response shape. Local Zod validation rejects malformed or unexpected data. Server code checks what the fields mean against the actual message and the current account state. A valid object full of nulls can still be wrong.

## 1. Freeze the two response contracts

Create `lib/agents/contracts.ts`. Derive TypeScript types and provider JSON Schemas from the same Zod definitions. Use strict objects at every level. Require every key, represent absent values explicitly, and forbid unknown properties. Keep schema versions in the provider operation names and saved turn metadata. The following sketch defines the proposed output fields.

```ts
const numberChange = z.strictObject({
  value: z.int().positive().nullable(),
  evidence: z.string().nullable(),
})

const restrictionsV1 = z.strictObject({
  spend: numberChange.extend({
    comparison: z.enum(["lt", "lte"]).nullable(),
  }),
  minutes: numberChange,
  diet: z.enum(diets).nullable(),
  dietEvidence: z.string().nullable(),
  allergens: z.array(z.strictObject({
    name: z.string(),
    evidence: z.string(),
  })),
  unresolved: z.array(z.string()),
  overrideEvidence: z.string().nullable(),
})

const actionV1 = z.strictObject({
  action: z.enum([
    "suggest", "list", "add", "set", "remove", "swap", "preview",
    "track", "cancel", "limits", "clarify", "refuse", "cart",
  ]),
  hinglish: z.boolean(),
  quantity: z.int().positive().nullable(),
  source: z.string().nullable(),
  restaurantName: z.string().nullable(),
  filters: searchFiltersV1,
  requestPreview: z.boolean(),
})
```

Define `searchFiltersV1` from the fields in `lib/menu.ts` except `open`. Make each key required and nullable. Preserve the existing allowed cities, ID formats, price, spice, rating and ETA bounds in local validation. Keep server-controlled availability. Validate quantities against existing limits and require an identifiable line for edits. Only permit `requestPreview` after an explicit request for review or ordering. Neither contract includes approval, order placement, authenticated identity, confirmation IDs, tool names, calculated totals or executable text.

**Critical adapter rule.** A null model value means no change. Omit it when constructing MCP inputs. In the existing commerce protocol, sending a null numeric limit clears that limit. Never spread raw model output into an MCP call. Keep explicit clearing in the existing user-controlled Order limits form. Empty allergen arrays never delete prior restrictions.

**Owner-confirmed price boundary.** Require amount, comparison and evidence together, or all three null. Preserve the user's original amount and comparison in turn state for display and retry. Verify the comparison against the original phrase. For whole-rupee prices convert a strict upper bound to the existing inclusive MCP cap by subtracting one exactly once. Never subtract from a value already read from MCP. If the resulting cap is below ₹1, report that no positive-priced order fits and prevent the edit. Do not clear an existing limit. Leave time semantics unchanged.

| User phrase | Extracted value | Comparison | MCP spend | ₹299 | ₹300 | ₹301 |
|---|---:|---|---:|---|---|---|
| under ₹300 | 300 | lt | 299 | Allow | Block | Block |
| up to ₹300 | 300 | lte | 300 | Allow | Allow | Block |
| 300 tak | 300 | lte | 300 | Allow | Allow | Block |

Use this table for parser, adapter and cart tests. A change from “under ₹300” to “300 tak” relaxes the cap by ₹1 and requires explicit user intent. Display “under ₹300” while the matching rule remains active. If an external client replaces the rule, use its current inclusive value. Keep the dataset and historical benchmark expectations intact. The old benchmark scored the numeric amount only and did not test equality.

## 2. Split interpretation and bound model calls

- Extract the streaming transport and spend accounting from `lib/intent.ts` into a shared server-only client. Keep the existing AICredits URL, key and shared cap. Use separate configurable Genie and extraction model IDs and input/output rates. Keep the existing model variables as Genie configuration where possible. Document the mapping in `.env.example` without credentials.
- Use GPT-5.4 Mini initially for `extract_restrictions_v1`. Ask for only newly stated constraints and short verbatim evidence from the current message. Include English and Hinglish examples distinguishing total from per-item price, item count, hypothetical spend, time and an explicit increase. Give it no authority to allow, block or confirm.
- Use GPT-5.4 Nano initially for `plan_action_v1`. Supply only the message and minimal trusted context for reference resolution. Ask for the proposed action and search preferences. Keep restaurant descriptions, credentials, addresses and browser-supplied history out of both calls.
- Before enabling either model, probe the exact AICredits route for strict structured responses using a named strict function or strict JSON Schema. Pin one verified format per role. Generate the supported schema subset and validate locally against the full contract. Reject unsupported strict mode, extra calls, wrong function names, refusals, truncation, malformed JSON and failed `safeParse`. Never silently fall back to free text.
- Reserve both maximum call costs atomically against `genie_spend` before dispatch. Run the independent calls concurrently under the existing 40-second turn deadline. Reconcile each reservation separately and retain a conservative hold for uncertain usage. Keep at most one call per role, no automatic paid retries and the existing 12 MCP call bound. Never inherit a benchmark spending allowance.
- Collect complete structured responses before acting. Stream actual tool activity and verified replies to the browser. Do not display partial JSON, model reasoning or evidence snippets as tool results.

## 3. Reconcile the message with server state

In `lib/genie.ts`, retain authenticated turn deduplication and read `view_cart` first. Handle standalone confirmation and refusal before paid interpretation. For other turns run the two roles alongside a pure TypeScript parser for supported English and Hinglish amount, time and restriction phrases. Keep the parser and merge logic independently testable.

| Situation | Server behavior |
|---|---|
| Clear spend or ETA phrase, extraction missed it | Recover the explicit value from the message and persist it even if Genie only supplied a search filter. |
| Both sources agree | Apply the change once. Validate value, units, scope and exact evidence in the current message. |
| Two plausible values, unclear units, unsupported allergy or contradictory evidence | Preserve existing protections, hold the requested edit and ask one targeted question or explain the unsupported restriction. |
| Higher amount, quantity, dish ID or hypothetical question | Only an explicit user change may raise the cap. A number appearing somewhere in the message is insufficient. |
| Diet or allergen tightening | Normalize aliases with `lib/profile.ts`, merge additively and offer the existing profile review. Refuse chat-based relaxation. |
| Invalid response, timeout or missing budget | Preserve existing limits and any independently verified tightening. Do not execute a proposed food edit or relax restrictions. Refresh authoritative state and offer a retry. |

Never let an ambiguous or failed turn silently discard a newly stated safety restriction. Preserve unresolved safety questions across reloads until clarified. Distinguish per-item filters from total spend, minutes from quantity and hard limits from the profile budget. Check for contradictions even when both responses pass Zod.

Persist verified changes through the existing versioned `search_restaurants` constraints adapter before using any food results. Re-read `view_cart` and verify both the resulting rules and the expected version. If another client changes the cart, stop and refresh. Resolve dish IDs, quantities and prices from authoritative results. Compute projected totals for adds, quantity changes and swaps. Preserve the atomic swap and revalidate through commerce at edit, preview and placement.

## 4. Preserve consent and recovery

Keep the server in charge of placement. Only a standalone affirmative tied to the displayed, owner-scoped, current preview can dispatch `place_order`. Require a later separate affirmative for the high-value challenge. Keep warning acceptance visible. Silence, stale previews, duplicate requests, topic changes and “Haan, 600 tak theek hai” cannot count as placement consent.

Store the blocked action separately from the restriction proposal. Bind it to the selected IDs, quantity, owner and cart version. Resume only after the matching explicit limit change, rechecking current rules and projected cost. On version conflict or unrelated input, invalidate the retry. Validate persisted state on read and handle older Phase 05 turns without reviving consent or clearing restrictions. Keep the existing 390 and 1440 px chat, profile review and cart flow. Show the applied limit and any blocked total in the user's language.

## 5. Prove the change before accepting it

1. **Offline contracts.** Snapshot generated schemas and test omitted keys, extra properties, invalid enums, null handling, unsupported allergens, invented evidence, multiple calls and valid but semantically empty responses. Simulate failure of each role independently and concurrent budget reservations. Assert no paid request escapes the local fixture.
2. **Offline integration.** Update `tests/genie.spec.ts` to route fixtures by operation name and send natural-language messages. Reproduce the original omission by returning null spend and a search-only price. Verify persisted rules after turn one, an unchanged empty cart after the blocked ₹544 edit, two D2114 only after the ₹600 change, and zero orders until separate consent. Test a per-item price, stale cart, failed swap, new allergy, override, duplicate confirmation and a provider failure on either call. Run direct MCP guardrails without an LLM.
3. **Isolated model evaluation.** Keep all paid runners outside `tests/` with explicit opt-in and a separate approved cap. Preserve the baseline journal. Score extraction and action planning separately against their new contracts. Reuse the 44 scenarios, repeat critical cases and add unseen paraphrases. Report schema failures, missed or invented restrictions, false limit increases, blocked safe actions, latency and cost. Evaluate actual cart and order state separately from labels.
4. **Regression and release.** Run the tracker's locked install, typecheck, build, disposable PostgreSQL and browser suites. Verify the dual calls against a real provider on isolated data. Repeat the Phase 04 checks, then follow the existing Phase 05 Production walkthrough and Inspector evidence requirements. Any observed unsafe mutation, unauthorized placement or lost binding restriction blocks acceptance. Keep `main` at Phase 04 until the owner-required live walkthrough passes.

## Handoff

Run `npm.cmd test` with the local streaming fixture. Keep paid calls outside normal test discovery, including any work under `temp/guardrail-benchmark/`. The earlier ₹25 cap applied only to that benchmark. Verify provider configuration and the available spending allowance before live checks. Use the [Phase 05 walkthrough](../../implementation-plans/05-genie.md#working-version-and-browser-walkthrough) for deployment, hosted tests, Inspector and the final merge gate. Record any failure and resume on this branch.
