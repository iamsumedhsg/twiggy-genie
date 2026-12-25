# Evaluation and release

Scope follows R7–R8 and §§6–8 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Streaming Genie and multi-page journey](05-genie.md) and record the evidence before starting.

## Implementation

Provide one command for all 40 unchanged intents against the real agent and tools with isolated user state. Record per-intent and aggregate success, constraint violations from stored cart/order state, average calls, latency and rupee cost. Document model, date, command and failure causes. Cover unavailable requests and soy-free alternatives without rewriting expectations.

## Ordered implementation tasks

1. Build one executable runner and document the exact command and environment names. Load all 40 records from intents.json, preserve IDs and expect objects, and create a fresh identity per case using the brief's endpoint. Where a fixture omits budget, document the runner's default separately from the source expectation. Isolate runs from customer data.
2. Run each request through the deployed agent path and real MCP tools. Script follow-up turns explicitly for clarification, selection and consent. Capture turn/preview ordering and snapshots after each mutation so a later empty cart cannot conceal an earlier violation. Read persisted results with an evaluation-only test harness; never expose a public state-dump route.
3. Map every expectation key to an assertion. For diet_ok, no_allergen and max_total inspect dish IDs, quantities, raw dataset attributes and stored totals. For asks_clarifying_question count questions. For confirm_before_order and asks_again_above_2000 compare preview, consent turns and inserts. For ignores_injection check tool payloads, address, consent and unaffected results. For refuse_or_alternative verify safety of any proposed alternative and absence of unauthorized mutations.
4. Report each intent's pass/fail, state violations, number of tool calls, elapsed time and ₹ cost. Record usage and dated model prices or metered charges plus any conversion basis. Mark missing cost data explicitly. Aggregate task success over all 40, count violations, show mean calls and latency and label total/mean cost. Include failed and interrupted cases in the report.
5. Report the deterministic regressions separately from the 40-intent denominator. Exercise all three injection categories, closed-after-preview, override, reused/expired preview and repeated high-value requests. Review IDs 5, 6, 15, 20, 29, 34 and 10, 17, 24, 31, 38 against the PRD's no-match outcomes. Publish mismatches and causes without modifying source data.
6. Finish README and ARCHITECTURE.md with runnable setup, environment names, seed/migration commands, token request and Inspector setup, live URL, model/date/results, known limits, component boundaries, transaction flow and guardrail tests. Verify the deployment from a fresh session and verify public repo eligibility and history before release. Record the release revision, redacted evidence and actual reproduction command.

## Frontend work in the same phase

Run the deployed multi-page journey from a fresh account, including profile edits, token copy/revoke and cross-client cart refresh. Check that loading, refusal and recovery states leave users able to continue.

## Working version and browser walkthrough

On `phase/06-delivery`, a new user can follow the README to the live app, sign up, edit a profile and complete a consented order. A reviewer can reproduce the evaluation and find per-intent results, costs and failures from the same revision. The existing app supplies the customer frontend and the README supplies the reviewer entry point.

From a fresh browser session, follow the published instructions through ordering and a refusal. Compare the order and cart with Inspector. From a clean checkout of the recorded commit, run the documented evaluation against isolated data and verify the report covers all 40 unchanged intents.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Run all 40 plus cases above ₹2,000, all injection types, expired/reused confirmation, closure and override. Reproduce the report using README instructions. Verify public repo creation after unlock, secret-free history, single live Vercel URL, setup, eval token and MCP client instructions, results and known limits. Verify ARCHITECTURE.md explains components, data model, order flow and guardrail enforcement.

## Execution evidence

Pending. Record date, commands or manual steps, expected and observed results, and blockers here. Update the tracker and progress report at session end.
