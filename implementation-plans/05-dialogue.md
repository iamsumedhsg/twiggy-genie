# Genie dialogue management

This follow-up stays in Phase 05 on `genie/routed-chat`. Start from the [verified router](05-genie.md#conversational-routing). Preserve the existing eight MCP tools and server checks in PRD R5 and R6.

## Implementation sequence

1. Store the current topic, last question and expected reply in the existing per-login turn state. Reuse the saved language, cart version, restrictions, rejected dishes, options and checkout state. Restore after reload and expire with the session. Handle existing turns without a schema migration.
2. Resolve the reply against the active question before routing. A semantic acceptance of a search offer allows discovery only. A refusal or topic change closes the offer. Keep payment and ordering consent out of classifier decisions. A vague reply to multiple choices selects nothing.
3. Distinguish a request for suggestions from a passing comment. Search immediately on a direct request. Ground quantity and dish references in the catalogue and current selection. For multiple matches ask one question. Never implicitly place an order. If no eligible result remains, explain the active constraints without silently relaxing them.
4. Give casual replies a short conversational style. Use recent turns to avoid repeated check-ins, forced questions and generic filler. Keep casual and clarification turns free of MCP activity.
5. Test English and Hinglish turns, reload, topic changes, stale selections, consent boundaries and provider failures. Verify the original cold-weather conversation with a disposable account. Limit the live check to the authorized 12 Groq and 12 Muse requests, with no order placement.

## Acceptance

### Verification on 2026-12-26

On `genie/routed-chat`, ran `npm.cmd run typecheck`, `npm.cmd run build` and the [Phase 05 entry rerun](05-genie.md#entry-rerun) with TWIGGY_LIVE_SMOKE=0. Embedded PostgreSQL could not read the Windows user in the sandbox. The approved rerun outside it passed 27 tests at `4d38527`. After the fix at `6179cda` repeated all three commands successfully. Both seeds verified, all 28 tests passed including Edge journeys at 390 and 1440 px, MCP, consent, provider failures and the reload test with an unsafe fixture proposal. Used installed dependencies with existing package changes. Git diff checks passed.

For live checks used the local production build on loopback port 3185 with disposable PostgreSQL, synthetic vegetarian accounts, ₹500 budget, Edge at 390 px and the Groq and Muse variables in the Phase 05 setup. At /genie the six turns below produced no repeated check-in, though some casual replies included unsolicited advice. The fifth turn asked for spice preference. The sixth offered three Pav Bhaji choices. A separate “kuch garam khaane ka mann hai” searched immediately, so “bilkul” after reload referred to a dish suggestion and left the cart empty.

Reran the two misrouted inputs separately with narrow standalone Hinglish rules. The invitation returned Dabeli (Large) D2718 at ₹92. The craving prompted a search offer. All live turns left carts and orders empty. Used 11 Groq and 10 Muse requests across both runs. Two remaining Muse calls cannot cover a three-call recommendation. With additional authorization, repeat the full sequence and accept the corrected offer after reload live. No deployment.

### Walkthrough

At /genie, try “aaj mausam bada thanda”, “mai badhiya”, “me good what about u”, “badhiya mood hai”, “toh kuch chatpata ho jaye” and “ek pav bhaji”. Expect short replies, no repeated check-in, eligible recommendations and either a single unambiguous cart addition or a choice of matching dishes. Separately accept a search offer with “bilkul” after reload. Verify no cart edit or order from that acceptance, including with a malicious model proposal. Rerun typecheck, production build and the Phase 05 isolated suite at both widths. Record evidence here before handoff.
