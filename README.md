# Twiggy Genie

[Open Genie](https://twiggy-genie-v2.vercel.app/genie) · [Sign up](https://twiggy-genie-v2.vercel.app/signup) · [Discover](https://twiggy-genie-v2.vercel.app/discover) · [MCP guide](https://twiggy-genie-v2.vercel.app/docs/mcp) · [Architecture](ARCHITECTURE.md)

Twiggy Genie lets you order food through chat, a menu or an MCP client. All three use the same cart and checkout rules. The catalogue covers 120 restaurants and 3,000 dishes across six cities. **Orders and delivery are simulated. No payment is collected.**

## Test logins

The seed loads the catalogue only. Each reviewer creates a private login so carts, allergies and orders stay separate.

1. [Create an account](https://twiggy-genie-v2.vercel.app/signup) with a unique email such as `reviewer+<unique-id>@example.org` and a private password of 8–256 characters. Replace `<unique-id>` before signing up.
2. Save a Bengaluru profile with a vegetarian diet, peanut allergy and ₹500 default budget. Use fictional delivery details.
3. In [Genie](https://twiggy-genie-v2.vercel.app/genie), try “Find something spicy under ₹300 within 30 minutes.” Or open [Discover](https://twiggy-genie-v2.vercel.app/discover) and search for `D2114`. Review the price and warnings before confirming.
4. Check [Orders](https://twiggy-genie-v2.vercel.app/orders). To test persistence, sign out and [log back in](https://twiggy-genie-v2.vercel.app/login) with the same credentials. For a second customer, use another browser profile and email.

## Feature status

| Area | Available | Limits and verification |
| --- | --- | --- |
| Accounts | Sign up, sign in, edit preferences, reveal and revoke a personal token | Public signup and login pages checked. Hosted account walkthrough pending. |
| Storefront | Search, single-restaurant cart, previews, checkout, cancellation and repeat orders | Tested locally. Delivery advances over three minutes. Cancellation closes after 60 seconds. |
| Genie | Streaming replies, tool activity, follow-ups, comparisons and group baskets | Model calls can be interrupted. See the measured results below. Manual checkout works without model keys. |
| Safety | Diet and allergen checks, explicit spending and time limits, warning acknowledgement, second approval above ₹2,000 | Both recorded runs passed 14 separate guardrail checks. Coverage depends on catalogue labels. |
| MCP | Eight tools, Streamable HTTP, bearer authentication, [tool reference](https://twiggy-genie-v2.vercel.app/docs/mcp) and [llms.txt](https://twiggy-genie-v2.vercel.app/llms.txt) | Local protocol checks passed for 2025-11-25 and 2026-07-28. Hosted authenticated checks remain. OAuth account linking is unavailable. |

## Local setup

Use Node.js 24, npm 11 and an empty development PostgreSQL database. Run commands from the repository root. Keep development separate from the live Neon database.

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The copy step preserves an existing `.env.local`. On macOS or Linux use `cp -n .env.example .env.local`. Check the database target before seeding. If `TOKEN_KEY` is empty, paste the generated value there. Keep it stable so existing personal tokens remain readable.

### Environment variables

[.env.example](.env.example) contains the provider defaults. Keep credentials server-side and out of Git.

| Variable | What to supply |
| --- | --- |
| `DATABASE_URL` | Development PostgreSQL connection string for the app, migrations and seed. Use the pooled Neon URL on Vercel. |
| `TOKEN_KEY` | 32 random bytes encoded as 64 hexadecimal characters. |
| `TEST_DATABASE_URL` | Optional, separate database for explicit `--test-db` catalogue commands. The automated harness creates its own database. |
| `GROQ_API_KEY`, `GROQ_BASE_URL`, `GROQ_MODEL` | Groq credentials and defaults for conversation and routing. |
| `AICREDITS_API_KEY`, `AICREDITS_BASE_URL`, `AICREDITS_MODEL`, `AICREDITS_EXTRACT_MODEL`, `AICREDITS_REASONING_EFFORT` | AICredits credentials and defaults for live interpretation. Both providers are required for the full chat experience. |
| `GENIE_TRACE` | Leave at `0`. Enable verbose diagnostics only during local debugging. |

Once the development database is configured, run these commands in order. Stop if any check fails.

```sh
npm run dataset:check
npm run db:migrate
npm run db:seed
npm run db:check
npm run typecheck
npm run build
npm start
```

Open [local signup](http://localhost:3000/signup). For development with hot reload, use `npm run dev` instead of `npm start`.

### Vercel

Deploy the Next.js app from the **repository root** with Node 24, `npm ci` and `npm run build`. [vercel.json](vercel.json) selects Singapore. Configure production values in Vercel and initialize a new database before first use. The current project is `twiggy-genie-v2`. Check the linked project and run `npx vercel deploy --dry` to inspect files. Run `npx vercel deploy --prod` only when ready to publish.

## Connect an MCP client

Use Streamable HTTP at `https://twiggy-genie-v2.vercel.app/mcp`. Opening the URL in a browser sends GET and returns 405. Clients send POST with `Authorization: Bearer <token>`.

**Your own cart.** Open [Profile](https://twiggy-genie-v2.vercel.app/profile), reveal the personal token under Developer options and copy it into a trusted client. Revoke it there after testing. Anyone with the token can view delivery details and place simulated orders.

**Isolated test customer.** Each invocation creates a fresh profile and bearer token without a browser login. For local testing use `http://127.0.0.1:3000` as the base for both requests.

```powershell
$base = 'https://twiggy-genie-v2.vercel.app'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}').token
$token | Set-Clipboard
npx @modelcontextprotocol/inspector@2.13.0
```

In Inspector, choose Streamable HTTP through the proxy. Enter the server URL and set the Authorization header to `Bearer ` followed by the copied token. Clear the clipboard afterward. Select **List Tools** and check for eight entries.

1. Search with `search_restaurants` using `{"text":"D2114"}` and inspect `R085` with `get_menu`. Use `constraints` for binding limits, such as `{"spend":299,"minutes":30}`. Clear a numeric limit with `null` only when requested.
2. Call `add_to_cart` with `{"id":"D2114","quantity":1}`, then inspect `view_cart`. Use `operation: "set"` to set an absolute quantity, including zero to remove.
3. Call `preview_order` with `{}`. Show the full summary and wait for approval. Only then call `place_order` with `{"confirmation":"<preview UUID>","accept":true,"warnings":false}`. Set `warnings` to true only after acknowledgement. Above ₹2,000 ask again before sending the returned challenge. Previews expire in ten minutes.
4. Use `{"order":"<order UUID>"}` with `track_order`. Call `cancel_order` only if requested and before preparation begins.

## Tests and evaluation

After building, use a disposable local database and fixture models for routine checks. On Windows with Edge installed, run the following in PowerShell.

```powershell
$env:TWIGGY_LIVE_SMOKE = '0'
$env:BROWSER_CHANNEL = 'msedge'
node scripts/test-database.mjs --accounts
npm run eval:intents
```

The browser suite uses ports 3174, 3176 and 55432. The evaluation uses 3184, 3186 and 55442. Each evaluation creates fresh identities for all 40 unchanged intents, using ₹500 when the profile omits a budget. It replaces the corresponding Markdown and local JSON reports. The separate production smoke and Inspector scripts target the live v2 deployment and create test accounts and simulated orders there.

### Recorded results · 27 December 2026

Both runs used a local production build and disposable PostgreSQL. These are historical integration results. They do not measure Vercel latency.

| Run | Strict passes | Stored constraint violations | Mean calls | Mean latency | Provider cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Fixtures](eval-results/intents-report.md) | 34/40 (85%) | 0 | 4.33 | 112 ms | No paid calls |
| [Live models](eval-results/live-report.md) | 17/40 (42.5%) | 0 | 3.40 | 3,426 ms | ₹3.0420 estimated, excluding Groq |

The fixture run left six unavailable requests unfilled. Cases 5, 6, 15, 20 and 29 received alternatives. In case 34 the cheapest qualifying dish cost ₹184 against a limit below ₹150. None of the six created an order.

The live run had two safe no-matches, 19 interruptions, one missed availability disclosure (15) and one incorrect order (36). The evaluation driver selected crab masala for a chicken biryani request. A later selection check passed fixtures and awaits another live run. Zero measured constraint violations therefore does not imply correct dish selection.

## AI usage log

| Date | Tool or model | Use and review |
| --- | --- | --- |
| 2026-12-27 | Groq · `openai/gpt-oss-20b` | Routes messages and streams social replies. Social replies have no ordering tools. Groq cost was unavailable. |
| 2026-12-27 | AICredits · `meta/muse-ember-1.1` | Extracts restrictions, plans actions and ranks candidates. The server validates proposals before calling MCP. The latest run averaged ₹0.0760 per intent including holds. |
| 2026-12-27 | OpenAI Codex | Assisted with deployment configuration, documentation, the favicon and local checks. The evaluation figures above come from the linked reports. |

For a **paid** rerun, configure both providers and run `node scripts/eval-intents.mjs --live --confirm-live` after building. The runner reads AICredits rates from `/v1/models`, waits 3.5 seconds between cases and defaults to a ₹100 AICredits evaluation cap. This excludes Groq and does not cap hosted traffic. Failed cases produce a nonzero exit code.

See [architecture and trade-offs](ARCHITECTURE.md) and the [release checklist](implementation-plans/06-delivery.md#live-deployment).
