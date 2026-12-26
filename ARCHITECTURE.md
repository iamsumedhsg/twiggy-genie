# Twiggy Genie architecture

One Next.js TypeScript application serves the pages, account API, streamed chat and MCP endpoint on Vercel. Neon PostgreSQL stores durable state. A request can run on a different function instance from the previous turn.

```text
Browser /signup, /login, /profile, /genie
  ├─ session → /api/account/[action] → manual checkout ───────────────┐
  └─ session → /api/genie → Genie → SDK in-memory client ─┐           │
                          ↕                              │           │
                   AICredits classifiers                 ↓           ↓
External client → bearer → /mcp → SDK HTTP handler → orderingServer → commerce → PostgreSQL
```

## Identity and storage

- [Accounts](app/api/account/%5Baction%5D/route.ts) store salted scrypt verifiers. An HTTP-only cookie identifies a seven-day session by digest. Browser mutations check the origin. A profile holds city, address, confirmed coordinates or city centre, diet, allergens, untracked restrictions and the warning budget.
- [Personal tokens](lib/credentials.ts) use a digest for lookup and an AES-GCM encrypted copy bound to the owner for later reveal. Revocation deletes the credential. [Eval issuance](app/api/eval/token/route.ts) creates a fresh user, profile and digest atomically. There is no recoverable eval token or login password. Unsupported allergens are preserved and flagged in the warning header.
- [Migrations](migrations) define restaurants and dishes by original ID, a versioned cart per owner, one line per dish, previews and orders. Orders reference an owner and a unique preview. The preview retains the accepted terms and order items retain prices and quantities. Conversation rows are unique per owner and turn ID. Migration 005 links new turns to a login. Legacy turns have no login and stay out of session memory.
- The [catalogue importer](scripts/catalogue.mjs) validates 120 restaurants and 3,000 dishes before transactional upsert. Menu projection omits descriptions, including all eight planted instructions. Travel time uses great-circle distance at 20 km/h. ETA adds preparation time and the slowest line determines the order ETA.

## Session draft

Read and update chat turns by authenticated owner and login digest. Signing out deletes the login and cascades to its turns. After 30 minutes without a new message, history reads return an empty list. The next accepted turn removes the idle rows and starts fresh. Expiry is a visibility boundary. There is no scheduled deletion job. The cart, profile and existing dietary and spending rules persist independently.

The [receipt adapter](lib/agents/receipt.ts) interprets references to a displayed option, a delivery destination and named checkout requests. The server combines verified fields with quantity, filters and the current cart version. A changed cart invalidates the draft. A mismatched destination pauses the request for the user to edit Profile. Selecting a listed dish or resuming after a Profile update reruns discovery under the current rules. The browser displays the draft alongside live totals from commerce. Neither a draft nor a past exchange grants consent.

## From a request to an order

1. The [HTTP MCP route](app/mcp/route.ts) resolves the bearer on each request. Genie takes its owner from the session. Both create the same [eight-tool SDK server](lib/mcp.ts). Genie uses a linked in-memory transport per turn. It has no private order writer. The manual browser API calls [commerce](lib/commerce.ts) under the session owner. Commands cannot supply another owner.
2. The [chat route](app/api/genie/route.ts) claims one pending turn per account under a profile lock and rejects duplicates. The planner receives the current message, a structured draft and cart, dietary context and up to four completed pairs from the current login. The extractor sees only the current message. User text can include a delivery destination. The adapter omits server credentials, checkout tokens, restaurant descriptions and the preview address line. [Reconciliation](lib/agents/reconcile.ts) checks quoted limits and aliases. Verified restrictions persist through MCP. Unresolved safety questions block food actions. A failed model can leave a tighter constraint in force.
3. [Genie](lib/genie.ts) uses at most 12 MCP calls per turn and streams short steps and a response derived from results. A 40-second abort signal bounds normal turn work. Each of the two model requests has a 28-second timeout and 768 output tokens. Vercel Production does not consult the shared spend row. The isolated evaluation harness uses it for atomic reservations and usage reconciliation. Manual checkout and MCP do not depend on the provider.
4. The commerce transaction reads the profile under a shared lock, locks the cart for mutation and rejects stale versions. It validates the proposed final quantities together, including swaps. A failed edit rolls back. Profile and conversation diets intersect, allergens accumulate and chat cannot relax a profile rule. One restaurant, open status, whole-rupee totals, spend and ETA are checked at edit, preview and placement. A profile edit or tighter rule can leave a stale cart visible until corrected. Search filters alone do not create persistent limits.
5. Preview snapshots bind the owner, cart version, lines, address, profile, rules, ETA, total and warnings for ten minutes. Another preview invalidates outstanding previews. Genie accepts a standalone affirmative reply only against the last displayed confirmation and current cart version. An unrelated message dismisses the pending confirmation. Above ₹2,000 the first placement returns a challenge without inserting. A later yes must refer to that challenge. External clients must collect human consent themselves. The server can verify their confirmation and warning fields but cannot observe what another client showed its user.
6. Placement rechecks current catalogue data and compares the snapshot while holding locks. It consumes the preview, inserts one order and empties the cart atomically. Retrying a consumed ID returns the existing order. Spend limits survive. Status is derived from placement time at read time. Accepted, preparing, out for delivery and delivered begin at 15, 60, 120 and 180 seconds respectively. Cancellation is persisted under an order lock and closes at 60 seconds.

## Browser speech and consent

[Voice controls](app/genie/voice.tsx) start one browser recognition session per click. The browser owns microphone access and may use its own remote speech service. Only the final text enters [chat](app/genie/chat.tsx). The client snapshots the last completed reply's confirmation or challenge only when it agrees with the live cart preview. A later preview cannot supply a missing ID to an older recording. The server still verifies the previous turn, exact affirmative response, displayed ID and cart version before calling MCP.

Interim results update the listening indicator. Repeated identical finals collapse into one turn on recognition end. Conflicting results, manual stop, typing, timeout, errors, navigation and logout invalidate the recording. Playback speaks only a completed response, blocks capture and never restarts the microphone. A second yes above ₹2,000 requires a new recording bound to the challenge. Chat stores the transcript in the same turn history as typed messages. No additional ordering API, model or database migration is required.

## Verification boundaries

Run `npm test` for direct commerce and HTTP guardrail checks with disposable PostgreSQL. The tests change prices, availability, profiles and expiry only there. They cover isolation, wrong versions, missing consent, reused IDs, repeated challenges, closure, override and every injected description. The browser tests use a streaming fixture to exercise model failures without paying for language calls.

The [evaluation runner](scripts/evaluate.mjs) runs the production build locally on an empty disposable database. It obtains fresh eval identities over HTTP, adds short test sessions directly to that database and sends the original prompts through the normal chat route. A temporary PostgreSQL trigger captures every cart version before checkout can erase evidence. The [scorer](scripts/eval-score.mjs) checks these snapshots, previews and orders against the original JSON and the sequence of replies. Test instrumentation adds no public endpoint or persistent migration. See [reproduction and results](README.md#evaluation).
