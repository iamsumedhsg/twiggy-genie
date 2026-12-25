# Twiggy Genie

[Create an account](https://twiggy-genie-iota-tawny.vercel.app/signup), save a profile and open Genie. Ask for a dish in English or Hinglish, follow the tool activity and review the live cart before confirming. Manual checkout is also available.

## Connect an MCP client

Use Streamable HTTP at `https://twiggy-genie-iota-tawny.vercel.app/mcp`. For your own cart, open Profile, reveal and copy your personal token. Revoke it on the same page. A bearer grants ordering access. Keep it private and use a trusted client.

For a fresh, isolated simulated customer, run this PowerShell command. Each invocation creates a different account.

```powershell
$base = 'https://twiggy-genie-iota-tawny.vercel.app'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}').token
```

Start `npx @modelcontextprotocol/inspector@2.13.0`. Connect through Inspector's proxy with the server URL and an Authorization header containing `Bearer ` followed by the token. Use the Tools list to discover input and result schemas. The endpoint supports 2025-11-25 initialization and 2026-07-28 discovery.

1. Run `search_restaurants` with `{"text":"D2114"}` and inspect R085 with `get_menu`. Search filters apply to discovery. Pass binding user limits in `constraints`, for example `{"spend":299,"minutes":30}` for under ₹300 within half an hour. Diets and allergens only tighten. Limits persist across clients and orders. Only pass null to clear a numeric limit on explicit request.
2. Call `add_to_cart` with `{"id":"D2114"}`. Use `operation: "set"` for an absolute quantity and zero to remove. On Phase 05, `{"id":"D2118","replace":"D2114","quantity":1}` swaps one item atomically. Check `view_cart` and the open Genie cart for the same personal account.
3. Call `preview_order` with an empty object. Show the full summary. Only after approval call `place_order` with `{"confirmation":"<preview UUID>","accept":true,"warnings":false}`. Set warnings true only after acknowledgement. Above ₹2,000 ask again before resending with the returned challenge. Consent expires after ten minutes. A retry with a consumed ID returns the existing order.
4. Pass `{"order":"<order UUID>"}` to `track_order` or `cancel_order`. Cancellation closes at 60 seconds. Tool failures include a reason and a message.

## Local setup

Use Node 24 and npm 11. Run `npm ci`. Configure server-only DATABASE_URL for an isolated PostgreSQL database and TOKEN_KEY as 32 random bytes in hex in .env.local. Run `npm run db:migrate`, `npm run db:seed`, `npm run db:check`, `npm run typecheck`, `npm run build`, then `npm start`. Start at /signup. No model key is needed.

## Phase 05 chat

Configure the server in the ignored `.env` file using the names in `.env.example`. Existing `.env.local` values take precedence. The existing workspace points at Production Neon. Use a separate database for local development. Manual checkout and remote MCP work without model credentials.

- Set `AICREDITS_BASE_URL` to the API root ending in `/v1`, `AICREDITS_API_KEY` to the server credential and `AICREDITS_MODEL` to the action model (initially `openai/gpt-5.4-nano`). Use `AICREDITS_EXTRACT_MODEL` for restriction extraction (initially `openai/gpt-5.4-mini`). Both must support streamed, named strict function calls. Set `AICREDITS_EXTRACT_INPUT_INR` and `AICREDITS_EXTRACT_OUTPUT_INR` to the extractor's per-million rates.
- Set `AICREDITS_INPUT_INR` and `AICREDITS_OUTPUT_INR` to the respective rupee rates per million tokens. Set `AICREDITS_CAP_INR` to a positive cumulative rupee cap within the available credits. The shared ledger persists across deploys. Changing the cap does not reset prior usage. The app reserves based on request bytes plus framing and 768 output tokens per role in a single atomic reservation, then reconciles reported usage. Failed requests and missing usage keep the reservation. Check provider billing and rates before increasing the cap.
- Restart Next after editing local settings. Configure the same variables in Vercel Production before deployment. Run the database migration before starting this version.

Open `/genie` and ask for a spicy dish within a budget. Genie runs the two classifiers concurrently once per interpreted turn. Standalone consent stays on the server. The server executes up to twelve calls using the authenticated account and the same MCP server as external clients. Tool activity streams as it happens. Replies use structured results. Review the address, items, warnings and total before saying yes. A second yes is required above ₹2,000. Choose **Save dietary preferences** to review new restrictions before saving them to your profile.

## Tests

Run `npm test` after `npm ci`. It builds Next, migrates and seeds disposable PostgreSQL on port 55432, verifies the catalogue twice and runs all local Playwright specs against port 3174. The harness supplies temporary credentials and forces local mode. Windows defaults to Edge. On other platforms install Chromium with `npx playwright install chromium`. Set BROWSER_CHANNEL to override the browser.

Run `npm run test:production` separately for the hosted account, checkout and MCP checks at both screen widths. This creates test accounts and simulated orders on Production. Use `npm run test:production -- --list` to list those checks without contacting the live app.

### Isolated provider verification

Use Node 24 with an explicitly approved allowance. Set `AICREDITS_BASE_URL` and `AICREDITS_API_KEY` in the ignored `.env`. The following commands fetch active Mini and Nano rates from AICredits. Assign separate caps whose sum stays within the approved amount.

- Set `PIPELINE_EVAL_INR`. Run `node --env-file=.env scripts/pipeline-eval.mjs --live probe` first. Check both responses before running `node --env-file=.env scripts/pipeline-eval.mjs --live`. The journal in `temp/pipeline.jsonl` includes holds and prevents repeated attempts. Preserve it when starting a new evaluation. Run `node scripts/pipeline-eval.mjs` for offline scoring. Action labels cover selected requests with clear action expectations. The server handles consent separately.
- After building, set `MOHAN_CAP_INR` for one run of `node --env-file=.env scripts/test-database.mjs --live-mohan`. This starts a disposable database and a loopback production build on port 3175. Each run starts a new ledger. Deduct all previous charges and holds before assigning another cap. The runner checks the personal token with the SDK. Hosted Inspector verification is separate.

The local chat specs use a streaming fixture on port 3176 and real MCP and PostgreSQL. They exercise the ordering logic independently of language recognition.

For hosted acceptance, set `BROWSER_CHANNEL=msedge` on Windows and point `INSPECTOR_CLI` at the absolute path to `clients/cli/build/index.js` inside the installed Inspector 2.13.0 package. Run `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` in PowerShell to check both token types and live cart updates. With an approved Production allowance, run `node scripts/mohan.mjs` for the paid English and Hinglish walkthrough at both widths. It creates simulated orders, waits for preparation, reloads during a turn and compares the final cart through the SDK and Inspector. Without `INSPECTOR_CLI` the Mohan runner checks only the SDK.
