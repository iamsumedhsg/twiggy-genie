# Twiggy Genie

[Create an account](https://twiggy-genie-iota-tawny.vercel.app/signup), save a profile and open Genie for manual checkout. Chat is disabled through Phase 04.

## Connect an MCP client

Use Streamable HTTP at `https://twiggy-genie-iota-tawny.vercel.app/mcp`. For your own cart, open Profile, reveal and copy your personal token. Revoke it on the same page. A bearer grants ordering access. Keep it private and use a trusted client.

For a fresh, isolated simulated customer, run this PowerShell command. Each invocation creates a different account.

```powershell
$base = 'https://twiggy-genie-iota-tawny.vercel.app'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}').token
```

Start `npx @modelcontextprotocol/inspector@2.13.0`. Connect through Inspector's proxy with the server URL and an Authorization header containing `Bearer ` followed by the token. Use the Tools list to discover input and result schemas. The endpoint supports 2025-11-25 initialization and 2026-07-28 discovery.

1. Run `search_restaurants` with `{"text":"D2114"}` and inspect R085 with `get_menu`. Search filters apply to discovery. Pass binding user limits in `constraints`, for example `{"spend":299,"minutes":30}` for under ₹300 within half an hour. Diets and allergens only tighten. Limits persist across clients and orders. Only pass null to clear a numeric limit on explicit request.
2. Call `add_to_cart` with `{"id":"D2114"}`. Use `operation: "set"` for an absolute quantity and zero to remove. Check `view_cart` and refresh Genie for the same personal account.
3. Call `preview_order` with an empty object. Show the full summary. Only after approval call `place_order` with `{"confirmation":"<preview UUID>","accept":true,"warnings":false}`. Set warnings true only after acknowledgement. Above ₹2,000 ask again before resending with the returned challenge. Consent expires after ten minutes. A retry with a consumed ID returns the existing order.
4. Pass `{"order":"<order UUID>"}` to `track_order` or `cancel_order`. Cancellation closes at 60 seconds. Tool failures include a reason and a message.

## Local setup

Use Node 24 and npm 11. Run `npm ci`. Configure server-only DATABASE_URL for an isolated PostgreSQL database and TOKEN_KEY as 32 random bytes in hex in .env.local. Run `npm run db:migrate`, `npm run db:seed`, `npm run db:check`, `npm run typecheck`, `npm run build`, then `npm start`. Start at /signup. No model key is needed.

For automated local checks, unset TWIGGY_LIVE_SMOKE, set BROWSER_CHANNEL to msedge on Windows and run `node scripts/test-database.mjs --accounts` after building. The harness supplies temporary credentials, uses disposable PostgreSQL on port 55432, and starts Next on 3174. Never target a shared database with destructive tests.
