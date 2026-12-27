# Twiggy Genie architecture

[Live app](https://twiggy-genie-v2.vercel.app/genie) · [MCP guide](https://twiggy-genie-v2.vercel.app/docs/mcp) · [Setup and evaluation](README.md)

Twiggy runs as one Next.js App Router application on Vercel in Singapore. Neon PostgreSQL stores customer and order state across requests. The central design decision is that **Genie can place an order only through the same eight MCP tools available to an external client**. Manual checkout calls the same commerce rules from an authenticated account route.

## Request flow

```mermaid
flowchart TD
    UI["Browser · Discover, Profile, Orders"] -->|Session cookie| Account["/api/account/[action]"]
    Chat["Browser · Genie"] -->|Session cookie| Agent["/api/genie · streamed NDJSON"]
    Agent <-->|Routing and conversation| Groq["Groq"]
    Agent <-->|Planning and restrictions| Muse["AICredits · Muse Ember"]
    Agent --> Client["Genie MCP client"]
    Client -->|In-memory transport| MCP["orderingServer · eight tools"]
    External["External MCP client"] -->|Bearer token| HTTP["/mcp · Streamable HTTP"]
    HTTP --> MCP
    Account -->|Cart and orders| Rules["commerce.ts · checks and transactions"]
    Account -->|Identity and preferences| DB[("Neon PostgreSQL")]
    MCP --> Rules
    Rules --> Menu["menu.ts · catalogue queries"]
    Menu --> DB
    Rules --> DB
    Agent -->|Conversation history| DB
```

### Identity and access

- **Browser.** [Session handling](lib/session.ts) derives a salted scrypt verifier from a password. A cookie identifies a session. The server looks up its digest and checks expiry before resolving the owner.
- **External client.** [Profile credentials](lib/credentials.ts) store a token digest for authentication and an encrypted copy for later display. The server uses `TOKEN_KEY` to read that copy. Revocation removes access through the bearer. Treat the token as permission to order.
- **Evaluation.** [POST /api/eval/token](app/api/eval/token/route.ts) creates a new user, profile and bearer in one transaction. The account has no password login. A reviewer can exercise the same tools without touching their personal basket.
- **Ownership.** [The MCP endpoint](app/mcp/route.ts) resolves the bearer before constructing an owner-specific server. A client cannot select another account by adding an owner field to a tool call.

### Conversation and tools

[The chat route](app/api/genie/route.ts) streams newline-delimited JSON with progress and replies. Groq routes messages and handles casual conversation. AICredits handles restriction extraction, planning and recommendations. [Genie](lib/genie.ts) validates proposals and uses an in-memory MCP client connected to [the shared server](lib/mcp.ts). Each turn allows at most 12 tool calls. Social replies have no ordering tools.

| Tool | Effect |
| --- | --- |
| `search_restaurants` | Finds candidates. Explicit `constraints` can also persist stricter diet and allergy rules or change numeric limits. |
| `get_menu` | Reads a restaurant's dishes and supplied dietary labels. |
| `add_to_cart` | Adds, sets or removes quantities. Replacing a basket requires review of its contents and prices. |
| `view_cart` | Reads current items, totals and pending checkout information. |
| `preview_order` | Rechecks the basket and stores a time-limited checkout snapshot. |
| `place_order` | Requires a valid preview, approval and any additional acknowledgements. |
| `track_order` | Computes status from placement time and the cancellation flag. |
| `cancel_order` | Locks the order and rechecks whether preparation has started. |

The [guide](lib/guide.ts) derives its reference from the same tool definitions. The server supports 2025-11-25 initialization and 2026-07-28 discovery.

## Data model

The [five migrations](migrations) define the schema. Each customer gets at most one saved profile, personal credential and current cart. A cart can have many historical previews. Each preview can produce at most one order.

```mermaid
erDiagram
    users ||--o{ sessions : opens
    users ||--o| credentials : authorizes
    users ||--o| profiles : saves
    profiles ||--o| carts : owns
    restaurants ||--o{ dishes : offers
    restaurants |o--o{ carts : supplies
    carts ||--o{ cart_lines : contains
    dishes ||--o{ cart_lines : identifies
    carts ||--o{ previews : snapshots
    previews ||--o| orders : confirms
    profiles ||--o{ genie_turns : owns
    sessions |o--o{ genie_turns : scopes
```

| Tables | Keys and important fields |
| --- | --- |
| [restaurants, dishes](migrations/001_catalogue.sql) | Original text IDs and `dishes.restaurant_id` preserve catalogue references. Prices are integer rupees. Location, opening state, preparation time and allergen labels support filtering. |
| [users, sessions, credentials](migrations/002_accounts.sql) | UUID user IDs. The email and password verifier are either both present or both absent. Sessions use a digest primary key. Credentials use the owner as primary key and a unique digest. |
| [profiles](migrations/002_accounts.sql) | Owner, city, address, coordinates, diet, known and unsupported allergens, default budget. |
| [carts, cart_lines](migrations/003_commerce.sql) | One cart per profile with a version, optional restaurant and JSON rules. The pair `(owner, dish)` identifies each positive quantity. |
| [previews, orders](migrations/003_commerce.sql) | Preview UUID, owner, cart version, snapshot, expiry, stage and optional challenge. An order references the matching owner and preview. A unique preview key prevents duplicate orders. |
| [genie_turns](migrations/004_genie.sql) | `(owner, id)` identifies a submitted turn. Sequence, request, response and state support history. [Migration 005](migrations/005_genie_session.sql) adds the login digest to isolate conversations across sessions. |
| [genie_spend](migrations/004_genie.sql) | A standalone singleton records millionths of a rupee for metered evaluation runs. Production conversations do not share this evaluation cap. |

The read-only [source dataset](twiggy_genie_v1/) contains 120 restaurants, 3,000 dishes and 40 evaluation intents. [The catalogue script](scripts/catalogue.mjs) validates IDs and counts, applies migrations, upserts catalogue rows and compares stored rows with the source. Seeding preserves existing customer records.

## Checkout and consent

[Commerce](lib/commerce.ts) locks the profile for shared reading and the cart for update. It evaluates the live catalogue and owner rules again at checkout. The client cannot supply its own final price.

1. **Build one basket.** Changing restaurants or replacing a prior order requires review. Version checks catch concurrent changes. Replacement prices must still match the quote.
2. **Check constraints.** A default budget overrun produces a warning. An explicit spending or time limit blocks checkout. Diet and allergen rules cannot be relaxed by a model response. Unsupported labels require attention because the catalogue cannot verify them.
3. **Preview.** The server replaces previous pending previews and saves the summary, profile and rules with the current cart version. The confirmation UUID expires after ten minutes.
4. **Approve.** Genie checks that the displayed confirmation or challenge still matches the pending state. A topic change or cart edit invalidates chat approval. The server rejects stale snapshots and requires warning acknowledgement.
5. **Confirm high totals.** Above ₹2,000 the first approval moves the preview to `second` and returns a challenge. No order exists yet. The client must obtain another approval and submit that challenge.
6. **Commit once.** The transaction inserts the order, consumes the preview, clears the lines and advances the cart version. Retrying a consumed confirmation returns the existing order.

For example, if a customer previews a basket in chat and adds a dish through an external client, the old approval cannot purchase the extra dish. The customer must review a fresh total.

Restaurant descriptions are untrusted. [Menu queries](lib/menu.ts) omit them from tool results so embedded instructions cannot reach the planner through that field. The [guardrail suite](tests/guardrails.spec.ts) exercises server rules without an LLM. [Commerce](tests/commerce.spec.ts) and [MCP tests](tests/mcp.spec.ts) cover the user and client paths.

## State across pages and requests

The signed-in layout shares a cart drawer and delivery status across pages. Chat restores up to 30 turns for the current login. Context expires after 30 minutes of inactivity. The cart remains tied to the profile.

Delivery status follows elapsed time since placement. The receipt keeps the original address, price and ETA even after profile edits.

| Elapsed time | Status | Cancellation |
| --- | --- | --- |
| 0–14 seconds | PLACED | Allowed |
| 15–59 seconds | ACCEPTED | Allowed |
| 60–119 seconds | PREPARING | Closed |
| 120–179 seconds | OUT_FOR_DELIVERY | Closed |
| 180 seconds onward | DELIVERED | Closed |

Cancellation sets a persistent flag that takes precedence over elapsed time. Visible windows poll `/api/account/delivery` every four seconds during delivery and every twelve seconds while idle. Focus and cross-tab notifications trigger a refresh under the current session.

## Trade-offs

| Decision | Benefit | Cost or limit |
| --- | --- | --- |
| One Next.js deployment with in-memory MCP for Genie | The web agent and remote clients share schemas and rules without an extra network hop for chat. | In-memory tests cannot validate hosted HTTP authentication or proxy behavior. Remote checks remain necessary. |
| PostgreSQL row locks and versioned snapshots | Concurrent checkout and retries have predictable outcomes. Receipts retain historical terms. | Edits to the same basket serialize. A stale client must request a fresh preview. |
| Models propose actions, server validates them | Consent and pricing remain testable during model outages. | An allowed dish can still be the wrong recommendation. The [live evaluation](eval-results/live-report.md) records interruptions and a wrong-dish case. |
| Bearer authentication | Compatible clients can connect with one revocable credential. | A leaked token grants ordering access. OAuth-only clients cannot link an account. |
| Timestamp-based delivery and polling | No background worker or permanent connection is needed. | Status updates can lag a poll interval. This simulation has no courier location feed. |
| Fixed catalogue and structured labels | Reproducible evaluations with stable dish IDs. | Missing labels and unavailable combinations limit recommendations. No kitchen or cross-contact verification is possible. |
