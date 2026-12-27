# Twiggy Genie

Create an account at `/signup`, save a profile and open `/genie` for chat or `/discover` for manual checkout. This revision is local. The hosted deployment is paused.

## Order without chat

Open /discover after saving your delivery details. Add a dish and adjust its quantity. Switching restaurants asks whether to replace the current basket. Use Change address to edit the delivery details and return to your cart. Preview the items, amount, ETA, address and warnings. A preview expires after ten minutes. Acknowledge any warnings before placing the order. Above INR 2,000, confirm a second time. Orders are simulated and no payment is collected.

While a delivery is active, tap the floating status icon on any signed-in page to open the newest active receipt. A count appears for multiple active orders. Visit /orders to choose another receipt. The five stages advance automatically over three demo minutes. The ETA stays as quoted at checkout. Before preparation starts, choose Cancel order and confirm, or choose Keep order. Use Track in history to select a different receipt. Order again checks current availability, prices and your restrictions before asking to fill or replace your cart. Review and confirm separately to place another order.

## Genie chat

Configure the model URLs, IDs and private keys shown in `.env.example` in `.env.local`. Groq handles recognized social messages without tools. The server routes mixed messages, follow-ups and unknown phrases to the commerce handler. Muse Ember via AICredits proposes an action and extracts restrictions. Server code validates both, runs the same eight MCP tools as an authenticated external client and formats results. Direct consent replies and certain cart reads are handled deterministically.

Both paths share the current cart and four recent exchanges from the signed-in session. The UI restores up to 30 turns. Conversation context expires after 30 minutes of inactivity. The cart persists. A new topic invalidates chat consent. Try “Hi Genie”, “Order something spicy under 300”, then “Add it”. Changes made from another client appear within the next visible-page poll.

## Connect an MCP client

Use Streamable HTTP at `http://127.0.0.1:3000/mcp` locally. The previous hosted URL `https://twiggy-genie-iota-tawny.vercel.app/mcp` is paused. For your own cart, open Profile, reveal and copy your personal token. Revoke it on the same page. A bearer grants ordering access. Keep it private and use a trusted client.

For a fresh, isolated simulated customer, run this PowerShell command. Each invocation creates a different account.

```powershell
$base = 'http://127.0.0.1:3000'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}').token
```

Start `npx @modelcontextprotocol/inspector@2.13.0`. Connect through Inspector's proxy with the server URL and an Authorization header containing `Bearer ` followed by the token. Use the Tools list to discover input and result schemas. The endpoint supports 2025-11-25 initialization and 2026-07-28 discovery.

1. Run `search_restaurants` with `{"text":"D2114"}` and inspect R085 with `get_menu`. Search filters apply to discovery. Pass binding user limits in `constraints`, for example `{"spend":299,"minutes":30}` for under ₹300 within half an hour. Diets and allergens only tighten. Limits persist across clients and orders. Only pass null to clear a numeric limit on explicit request.
2. Call `add_to_cart` with `{"id":"D2114"}`. Use `operation: "set"` for an absolute quantity and zero to remove. Check `view_cart` and refresh Genie for the same personal account.
3. Call `preview_order` with an empty object. Show the full summary. Only after approval call `place_order` with `{"confirmation":"<preview UUID>","accept":true,"warnings":false}`. Set warnings true only after acknowledgement. Above ₹2,000 ask again before resending with the returned challenge. Consent expires after ten minutes. A retry with a consumed ID returns the existing order.
4. Pass `{"order":"<order UUID>"}` to `track_order` or `cancel_order`. Cancellation closes at 60 seconds. Tool failures include a reason and a message.

## Local setup

Use Node 24 and npm 11. Run `npm ci`. Configure server-only DATABASE_URL for an isolated PostgreSQL database and TOKEN_KEY as 32 random bytes in hex in .env.local. Run `npm run db:migrate`, `npm run db:seed`, `npm run db:check`, `npm run typecheck`, `npm run build`, then `npm start`. Start at /signup. Local browser tests use fixture providers on port 3176 and require no model keys.

For automated local checks, unset TWIGGY_LIVE_SMOKE, set BROWSER_CHANNEL to msedge on Windows and run `node scripts/test-database.mjs --accounts` after building. The harness supplies temporary credentials, uses disposable PostgreSQL on port 55432, and starts Next on 3174. Never target a shared database with destructive tests.

## Evaluate locally

After installing dependencies and building, run `npm run eval:intents`. Leave ports 3184, 3186 and 55442 free. The command starts a temporary PostgreSQL database, a production build on loopback and a fixture provider. It creates a fresh identity for each unchanged request and writes a [Markdown report](eval-results/intents-report.md) and a local JSON file with turns and database snapshots. Both files are replaced on rerun.

On 2026-12-27, local-fixture-provider recorded 34 of 40 strict passes, six unavailable requests and zero observed constraint violations. The 14 separate guardrail tests passed. The run averaged 4.33 tool calls and 112 ms per intent. Fixtures incur no model fees. These figures measure local integration only. See the separate live run below.

Requests 5, 6, 15, 20 and 29 received alternatives without selecting them. For request 34, the cheapest vegetarian dish at an open Hyderabad restaurant without a declared tree nut allergen was D0827 at INR 184. No dish met the under-150 limit. Genie asked about changing constraints and left the cart empty. None of those six cases created an order. The separate high-value test exercises the second confirmation that request 5 cannot reach with the supplied menu.

See [architecture and consent](ARCHITECTURE.md) and the [guided release checklist](implementation-plans/06-delivery.md#local-delivery-and-guided-deployment). Use a trusted MCP client. Anyone with a valid bearer can act as that customer.

## Live evaluation and known limits

On 2026-12-27, Groq openai/gpt-oss-20b and AICredits meta/muse-ember-1.1 produced **17 strict passes out of 40 (42.5%)**. Two unavailable requests received safe alternatives. Of the 21 failures, 19 returned interruptions. Case 15 asked about spice instead of reporting an unavailable dish. In case 36 the driver selected and confirmed crab masala for a chicken biryani request. The stored order review corrected that score. The driver now checks the first suggestion before selecting it. That change has passed fixtures and awaits live verification.

The [live report](eval-results/live-report.md) includes all 40 cases, including interruptions. Mean latency was 3.426 seconds, with 3.40 tool calls per request. The AICredits ledger estimated INR 3.0420 including holds, or INR 0.0760 per request. Groq cost is unavailable. All 14 separate guardrail checks passed. Zero measured constraint violations does not establish that a suggested dish matched the request.

After building, configure the server-side Groq and AICredits settings from .env.example. Run `node scripts/eval-intents.mjs --live --confirm-live` only for a paid run. The runner reads AICredits rates from /v1/models, defaults AICREDITS_CAP_INR to 100 for the disposable ledger and waits 3.5 seconds between cases. This cap excludes Groq. The command writes live-report.md and local live-report.json under eval-results and exits nonzero for failures. The generic interruption message does not identify whether planning, restriction extraction or cancellation caused it. Hosted verification is pending.
