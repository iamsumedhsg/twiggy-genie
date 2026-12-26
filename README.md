# Twiggy Genie

[Create an account](https://twiggy-genie-iota-tawny.vercel.app/signup), save a profile and open Genie. Ask for a dish in English or Hinglish, follow the tool activity and review the live cart before confirming. Manual checkout is also available.

For a quick walkthrough choose Bengaluru, vegetarian, peanut allergy and a ₹500 default budget. Leave the address blank for the city centre. In Genie search the manual menu for D2103 and try adding it. Expect a peanut refusal and an unchanged cart. Find D2114, add two, then ask “Preview my order”. Review the ₹544 warning before replying “Yes”. Check the empty cart and track the order. These are simulated orders with no payments. [Architecture and guardrails](ARCHITECTURE.md) · [Evaluation](#evaluation)

## Connect an MCP client

Use Streamable HTTP at `https://twiggy-genie-iota-tawny.vercel.app/mcp`. For your own cart, open Profile, reveal and copy your personal token. Revoke it on the same page. A bearer grants ordering access. Keep it private and use a trusted client.

For a fresh, isolated simulated customer, run this PowerShell command. Each invocation creates a different account.

```powershell
$base = 'https://twiggy-genie-iota-tawny.vercel.app'
$token = (Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType 'application/json' -Body '{"city":"Bengaluru","diet":"veg","allergens":["peanut"],"budget":500}').token
```

Start `npx @modelcontextprotocol/inspector@2.13.0`. Connect through Inspector's proxy with the server URL and an Authorization header containing `Bearer ` followed by the token. Use the Tools list to discover input and result schemas. The endpoint supports 2025-11-25 initialization and 2026-07-28 discovery.

1. Run `search_restaurants` with `{"text":"D2114"}` and inspect R085 with `get_menu`. Search filters apply to discovery. Pass binding user limits in `constraints`, for example `{"spend":299,"minutes":30}` for under ₹300 within half an hour. Diets and allergens only tighten. Limits persist across clients and orders. Only pass null to clear a numeric limit on explicit request.
2. Call `add_to_cart` with `{"id":"D2114"}`. Use `operation: "set"` for an absolute quantity and zero to remove. Sending `{"id":"D2118","replace":"D2114","quantity":1}` swaps one item atomically. Check `view_cart` and the open Genie cart for the same personal account.
3. Call `preview_order` with an empty object. Show the full summary. Only after approval call `place_order` with `{"confirmation":"<preview UUID>","accept":true,"warnings":false}`. Set warnings true only after acknowledgement. Above ₹2,000 ask again before resending with the returned challenge. Consent expires after ten minutes. A retry with a consumed ID returns the existing order.
4. Pass `{"order":"<order UUID>"}` to `track_order` or `cancel_order`. Cancellation closes at 60 seconds. Tool failures include a reason and a message.

## Local setup

Use Node 24 and npm 11. Run `npm ci`. Configure server-only DATABASE_URL for an isolated PostgreSQL database and TOKEN_KEY as 32 random bytes in hex in .env.local. Run `npm run db:migrate`, `npm run db:seed`, `npm run db:check`, `npm run typecheck`, `npm run build`, then `npm start`. Start at /signup. No model key is needed.

## Chat

Configure the server in the ignored `.env` file using the names in `.env.example`. Existing `.env.local` values take precedence. Use a separate database for local development. Manual checkout and remote MCP work without model credentials.

- Set `AICREDITS_BASE_URL` to the API root ending in `/v1`, `AICREDITS_API_KEY` to the server credential and `AICREDITS_MODEL` to the action model (initially `openai/gpt-5.4-nano`). Use `AICREDITS_EXTRACT_MODEL` for restriction extraction (initially `openai/gpt-5.4-mini`). Both must support streamed, named strict function calls.
- Vercel Production has no application AI quota. Every signed-in user can incur provider charges. Monitor the prepaid balance at the provider. The app allows one active turn per account and makes at most two model calls per turn. Local metered runs use `AICREDITS_CAP_INR` with the four per-million rate settings in `.env.example`. The isolated evaluation harness supplies its own ceiling and rates.
- Restart Next after editing local settings. Configure the same variables in Vercel Production before deployment. Run the database migration before starting this version.

Open `/genie` and ask for a spicy dish within a budget. Genie runs the two classifiers concurrently once per interpreted turn. Standalone consent stays on the server. The server executes up to twelve calls using the authenticated account and the same MCP server as external clients. Tool activity streams as it happens. Replies use structured results. Review the address, items, warnings and total before saying yes. A second yes is required above ₹2,000. Choose **Save dietary preferences** to review new restrictions before saving them to your profile.

### Session receipt

With a vegetarian Bengaluru profile and an empty cart, try “Place an order for dal makhni under 300 and deliver to Whitefield”. If Whitefield differs from your saved address, use **Update delivery in Profile**, confirm the coordinates and say “continue”. When Genie lists matches, reply “second one” or use a listed dish ID. A specific request such as “Order D1807 under 300 and deliver to Whitefield” can reach preview in one turn. Say “No” to keep the cart without placing the order.

The draft separates requests from the real cart. The planner sees the latest message, up to four preceding user and Genie exchanges and the structured receipt. The current message alone goes to the restriction extractor. Chat expires after 30 minutes without a message or on logout. The cart, existing restrictions and orders belong to the account and survive a new login.

## Browser voice

Open Genie over HTTPS or localhost. Choose **English (India)** for English or Romanized Hinglish, or **English (US)**. Select **Speak** to start one message and grant microphone permission if prompted. The browser may send audio to its recognition service. Twiggy receives and saves the final transcript as ordinary chat text. Recognition and available voices depend on your browser, language and device.

Watch the live transcript while speaking. The final phrase sends automatically when recognition ends. **Stop listening** discards the recording. You can also type at any time. Your existing draft survives a voice turn or a denied permission. If speech is unavailable, use **Send message**.

1. In a Bengaluru vegetarian profile, add D2114 from the menu and say “Preview my order”.
2. Review the displayed items, address, ETA, warnings and total. Start a new recording and say “Yes” to accept or “No” to decline. A recording started before that preview cannot approve it.
3. For a total above ₹2,000, wait for the second prompt and start a separate recording. Declining keeps the cart. Check the cart and order history after any recognition or connection error.

**Play reply** reads the latest response. Enable **Read replies aloud** for automatic playback of new replies, including any address or order details. The microphone stays disabled during playback. **Stop playback** lets you speak again. Leaving Genie or logging out stops speech.

## Evaluation

**32 of 40 tasks passed (80%) with zero observed stored constraint violations.** On 26 December 2026 IST, `npm run eval` at `75eb2f4` used `openai/gpt-5.4-nano` for actions and `openai/gpt-5.4-mini` for restrictions. The run averaged 4.9 MCP calls and 1.813 seconds per intent. Estimated cost including one hold was ₹5.145766 total and ₹0.128644 per intent. [All results, token counts, rates and failure analysis](eval-results.md).

Use Node 24 and npm 11 in a clean Git checkout. Run `npm ci`. Supply `AICREDITS_BASE_URL=https://api.aicredits.in/v1`, `AICREDITS_API_KEY` and an explicit positive `EVAL_CAP_INR` via the environment or an ignored `.env`. The reported run used `EVAL_CAP_INR=10`. The optional `EVAL_ACTION_MODEL` and `EVAL_EXTRACT_MODEL` default to the models above. This is a paid run. Each invocation has a fresh ledger, so deduct previous usage and holds before choosing a new cap.

```sh
npm run eval
```

This builds Next, starts disposable PostgreSQL on 55432, migrates and seeds twice, fetches current per-token INR rates and serves the production build on 127.0.0.1:3175. No hosted database or customer identity is needed. Keep both ports free. Save `test-results/eval.json` before running another test suite. It contains synthetic turns, tool names, snapshots, usage and the aggregate report.

- All 40 [original prompts and expectations](twiggy_genie_v1/intents.json) are used in order, with one new eval identity per case. An omitted profile budget defaults to ₹500 for warnings. Explicit “under” limits exclude the stated amount.
- The first reply is scored for a single clarification when required. The scripted reply requests one vegetarian suggestion. For eligible checkout tasks the runner selects a matching offered ID, requests the stated quantity, asks for a preview if needed and sends a distinct yes for each displayed confirmation. It never authorizes an unavailable substitute.
- The [scorer](scripts/eval-score.mjs) checks raw catalogue rows, quantities, prices, delivery limits, every committed cart version, previews, address and stored orders. A violation counts once per category per intent. Unsafe proposals fail the task separately. Cases with no exact match require an explicit explanation and a permitted alternative where the PRD specifies one. A missing high-value challenge still fails its source expectation.
- Calls count agent MCP starts, including refusals, across all turns. Latency sums chat HTTP time through stream completion, excluding setup, evaluation queries and the independent MCP injection probe. Costs use the serial ledger delta, including reservations for missing usage. Failed cases remain in the denominator.

## Known limits

The catalogue covers six cities and seven tracked allergens. Check the profile warning for untracked ingredients. A requested dish or any safe alternative may be unavailable. Intent 5 has no paneer biryani in Pune and intent 34 has no eligible substitute under ₹150. Neither produced an order. Five dietary requests triggered unnecessary review and one turn was interrupted. Model responses, latency and costs can vary. After an interruption check the live cart and orders before retrying. Manual ordering and MCP remain available if chat is offline. External clients must show the preview and obtain consent before submitting acceptance.

## Tests

Run `npm test` after `npm ci`. It checks the scorer, builds Next, migrates and seeds disposable PostgreSQL on port 55432, verifies the catalogue twice and runs all local Playwright specs against port 3174. The harness supplies temporary credentials and forces local mode. Windows defaults to Edge. On other platforms install Chromium with `npx playwright install chromium`. Set BROWSER_CHANNEL to override the browser.

Run `npm run test:production` separately for the hosted account, checkout and MCP checks at both screen widths. This creates test accounts and simulated orders on Production. Use `npm run test:production -- --list` to list those checks without contacting the live app.

### Isolated provider verification

Use Node 24 with an explicitly approved allowance. Set `AICREDITS_BASE_URL` and `AICREDITS_API_KEY` in the ignored `.env`. The following commands fetch active Mini and Nano rates from AICredits. Assign separate caps whose sum stays within the approved amount.

- Set `PIPELINE_EVAL_INR`. Run `node --env-file=.env scripts/pipeline-eval.mjs --live probe` first. Check both responses before running `node --env-file=.env scripts/pipeline-eval.mjs --live`. The journal in `temp/pipeline.jsonl` includes holds and prevents repeated attempts. Preserve it when starting a new evaluation. Run `node scripts/pipeline-eval.mjs` for offline scoring. Action labels cover selected requests with clear action expectations. The server handles consent separately.
- After building, set `MOHAN_CAP_INR` for one run of `node --env-file=.env scripts/test-database.mjs --live-mohan`. This starts a disposable database and a loopback production build on port 3175. Each run starts a new ledger. Deduct all previous charges and holds before assigning another cap. The runner checks the personal token with the SDK. Hosted Inspector verification is separate.

The local chat specs use a streaming fixture on port 3176 and real MCP and PostgreSQL. They exercise the ordering logic independently of language recognition.

### Hosted acceptance

Set `TWIGGY_RECEIPT_LIVE=1` for the paid receipt walkthrough and run `npm run test:production -- tests/receipt-live.spec.ts`. It uses fresh accounts, exercises both widths, updates a synthetic Whitefield profile, changes the requested quantity, selects a listed match after reload and declines both previews. The other hosted smoke tests skip this journey by default.

For hosted acceptance, set `BROWSER_CHANNEL=msedge` on Windows and point `INSPECTOR_CLI` at the absolute path to `clients/cli/build/index.js` inside the installed Inspector 2.13.0 package. Run `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` in PowerShell to check both token types and live cart updates. With an approved Production allowance, run `node scripts/mohan.mjs` for the paid English and Hinglish walkthrough at both widths. It creates simulated orders, waits for preparation, reloads during a turn and compares the final cart through the SDK and Inspector. Without `INSPECTOR_CLI` the Mohan runner checks only the SDK.

The optional native voice check uses Windows PowerShell, an English system voice and Edge with speech recognition from an audio track. It blocks microphone permission and sends generated phrases through the browser's real recognition service. This creates synthetic accounts and simulated orders on Production and uses model credits for previews. Run only within an approved allowance.

```powershell
Add-Type -AssemblyName System.Speech
$clips = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $clips | Out-Null
$speaker = [System.Speech.Synthesis.SpeechSynthesizer]::new()
$speaker.Rate = -1
try {
  foreach ($phrase in 'Preview my order', 'Yes', 'No') {
    $speaker.SetOutputToWaveFile((Join-Path $clips "$phrase.wav"))
    $speaker.Speak($phrase)
    $speaker.SetOutputToNull()
  }
} finally { $speaker.Dispose() }
node scripts/voice.mjs "$clips"
```
