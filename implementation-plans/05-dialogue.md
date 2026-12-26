# Genie dialogue management

This follow-up stays in Phase 05 on `genie/routed-chat`. Start from the [verified router](05-genie.md#conversational-routing). Preserve the existing eight MCP tools and server checks in PRD R5 and R6.

## Implementation sequence

1. Store the current topic, last question and expected reply in the existing per-login turn state. Reuse the saved language, cart version, restrictions, rejected dishes, options and checkout state. Restore after reload and expire with the session. Handle existing turns without a schema migration.
2. Resolve the reply against the active question before routing. A semantic acceptance of a search offer allows discovery only. A refusal or topic change closes the offer. Keep payment and ordering consent out of classifier decisions. A vague reply to multiple choices selects nothing.
3. Distinguish a request for suggestions from a passing comment. Search immediately on a direct request. Ground quantity and dish references in the catalogue and current selection. For multiple matches ask one question. Never implicitly place an order. If no eligible result remains, explain the active constraints without silently relaxing them.
4. Give casual replies a short conversational style. Use recent turns to avoid repeated check-ins, forced questions and generic filler. Keep casual and clarification turns free of MCP activity.
5. Test English and Hinglish turns, reload, topic changes, stale selections, consent boundaries and provider failures. Verify the original cold-weather conversation with a disposable account. Limit the live check to the authorized 12 Groq and 12 Muse requests, with no order placement.

## Acceptance

At /genie, try “aaj mausam bada thanda”, “mai badhiya”, “me good what about u”, “badhiya mood hai”, “toh kuch chatpata ho jaye” and “ek pav bhaji”. Expect short replies, no repeated check-in, eligible recommendations and either a single unambiguous cart addition or a choice of matching dishes. Separately accept a search offer with “bilkul” after reload. Verify no cart edit or order from that acceptance, including with a malicious model proposal. Rerun typecheck, production build and the Phase 05 isolated suite at both widths. Record evidence here before handoff.
