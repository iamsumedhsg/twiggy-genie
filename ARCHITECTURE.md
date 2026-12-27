# Twiggy Genie Architecture

Twiggy Genie is a single Next.js (App Router, TypeScript) application backed by PostgreSQL (Neon in production, disposable embedded PostgreSQL in local tests). All ordering — whether through the web UI (`/discover`), Genie chat (`/genie`), or an external MCP client (`/mcp`) — passes through the same transactional commerce authority.

## Component boundaries

```text
Browser UI (/signup, /login, /profile, /discover, /genie)
   ├── /api/account/[action]  ──► lib/session.ts, lib/profile.ts, lib/credentials.ts
   ├── /api/eval/token        ──► creates isolated eval user + bearer token (POST only)
   └── /api/genie (NDJSON)    ──► lib/agents/* (router, casual, compound, basket-request, followups)
                                   │
                                   ▼
                              lib/genie.ts (InMemoryTransport MCP client)
                                   │
External MCP Client ──► /mcp ──► lib/mcp.ts (8 typed tools, 2025-11-25 & 2026-07-28)
                                   │
                                   ▼
                            lib/commerce.ts (transactional rules, previews, orders)
                                   │
                                   ▼
                         lib/menu.ts + PostgreSQL (Neon)
```

- **No private ordering path:** `lib/genie.ts` connects an `@modelcontextprotocol/client` via `InMemoryTransport` to the exact same `orderingServer(sql, owner)` exposed over HTTP at `/mcp`.
- **Untrusted LLM boundary:** Groq (`GROQ_*`) handles contextual routing and tool-free social streaming. Muse Ember via AICredits (`AICREDITS_*`) handles text-only food discussion, restriction extraction (`extract_restrictions_v1`), action planning (`plan_action_v1`), and candidate ranking (`recommend_v1`). Neither model can mutate state directly; every proposal is validated against Zod schemas and executed through MCP tools.
- **Provider-down resilience:** `/discover`, `/api/account/commerce`, and `/mcp` never depend on LLM availability. Deterministic cart reads, preview commands, and yes/no consent replies also bypass model calls.

## Data model

Defined in `migrations/001_catalogue.sql` through `005_genie_session.sql`:

| Table | Purpose |
|---|---|
| `restaurants` | 120 seeded restaurants (`R001`–`R120`), coordinates, `is_open`, cuisine, rating, `description` (never returned to tools/models) |
| `dishes` | 3,000 seeded dishes (`D0001`–`D3000`), `veg_type`, `jain_friendly`, `spice_level` (0–5), `allergens[]`, `price`, `prep_minutes` |
| `users`, `sessions` | Accounts (scrypt password verifier) and expiring cookie sessions (`twiggy`) |
| `profiles` | City, delivery address/coordinates, `diet`, normalized `allergens[]`, `unsupported[]`, default `budget` |
| `credentials` | SHA-256 digest of personal or eval bearer tokens (personal tokens stored AES-encrypted for reveal/copy; revocable) |
| `carts`, `cart_lines` | Per-owner versioned cart (`version`, `restaurant`, additive `rules` JSONB) and line quantities |
| `previews` | Expiring (10 min) snapshots (`pending`, `second`, `declined`, `consumed`) bound to `owner` and `cart.version`, optional `challenge` UUID for >₹2,000 |
| `orders` | Placed orders linked uniquely to a `preview` (`UNIQUE(preview)` prevents duplicates), `placed` timestamp, `cancelled` flag, immutable `items` JSONB |
| `genie_turns` | Per-owner, per-`login_digest` conversation turns (`request`, `response`, `state`, 30-min idle reset) |
| `genie_spend` | Single-row prepaid metering ledger (`micros`) for non-production / evaluation harnesses |

## Order and consent flow

1. **Discovery (`search_restaurants`, `get_menu`):** `lib/menu.ts` computes straight-line travel time at 20 km/h + `prep_minutes`. `search_restaurants` omits closed venues and dishes violating profile or active cart rules. Both omit `restaurants.description`.
2. **Cart edits (`add_to_cart`, `view_cart`):** Single-restaurant invariant, version check (`stale` refusal on concurrent edits), and atomic replacement (`replacement` + `version` + server-rechecked unit prices).
3. **Preview (`preview_order`):** Re-evaluates all rules against live DB state, invalidates prior open previews, snapshots `{ summary, profile, rules }`, and issues a UUID confirmation valid for 10 minutes.
4. **Placement (`place_order`):**
   - Requires `accept: true` and an active `confirmation` UUID matching the current `cart.version` and exact preview snapshot.
   - Refuses `closed`, `expired`, `stale`, `diet`, `allergen`, `spend`, `time`, or unacknowledged `warnings`.
   - Orders above **₹2,000** transition `previews.stage` to `'second'`, persist a `challenge` UUID, and insert **zero** orders until a subsequent distinct turn supplies that exact `challenge`.
   - Consumes the preview atomically (`stage = 'consumed'`), inserts into `orders` (`UNIQUE(preview)` guarantees idempotent retry), clears `cart_lines`, and bumps `carts.version`.
5. **Tracking and cancellation (`track_order`, `cancel_order`):** Lifecycle advances deterministically from `placed` timestamp (`PLACED` <15s, `ACCEPTED` <60s, `PREPARING` <120s, `OUT_FOR_DELIVERY` <180s, `DELIVERED` ≥180s). Cancellation is allowed only in `PLACED` or `ACCEPTED`.

## Where the server enforces guardrails

1. **Single transactional gate:** Order placement runs inside a PostgreSQL transaction in `lib/commerce.ts` locking the profile (`FOR SHARE`) and cart (`FOR UPDATE`).
2. **Additive tightening only:** `search_restaurants` `constraints` can add diets/allergens and tighten limits; only a user-controlled profile edit in `/profile` can relax profile diets or allergens.
3. **Prompt-injection isolation:** `restaurants.description` is never selected in `lib/menu.ts`, so injected text in `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, and `R118` never enters MCP tool responses or LLM prompts.
4. **Server-bound consent:** Genie checks `shown === (pending.challenge ?? pending.confirmation)` and `pending.version === cart.version` in `lib/genie.ts`. Any topic switch, casual turn, or external MCP edit invalidates chat consent.
5. **Model-free verification:** `tests/guardrails.spec.ts`, `tests/commerce.spec.ts`, `tests/mcp.spec.ts`, and the deterministic suite inside `scripts/eval-intents.mjs` cover the browser and tool boundaries. The deterministic checks call MCP without an LLM.
6. **Bounded agent execution:** Each turn caps MCP calls at 12, enforces request/provider deadlines, deduplicates submitted turn UUIDs, and retries only transient interpretation failures once within the deadline and metered budget.

## Delivery updates

The authenticated /orders page reads the owner's receipts through lib/commerce.ts. The stored preview supplies the checkout address, ETA and total, even after a profile edit. Discover and Profile show the latest ten. The signed-in layout shares delivery updates between the floating shortcut and order history. Visible windows check /api/account/delivery every four seconds during delivery and every twelve seconds when idle. On focus restoration or a cross-tab change notification, each window reads its own session. The endpoint returns active orders and the last status of previously tracked IDs, scoped to their owner. It uses the same lifecycle as track_order. Chat cards use the existing cart refresh. Cancellation still locks and rechecks the order on the server. Reordering uses quote followed by versioned replace, then the normal preview and placement path.
