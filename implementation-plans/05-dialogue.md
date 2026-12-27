# Genie dialogue management

## Compound requests, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `93af3a4`. The local review of `0afea94` found that social context could trigger a search, a group qualifier could tighten the entire conversation, and a checkout veto could prevent the requested edit. Tested `7689f7a`. The new rules recognize bounded, complete English and Roman Hindi requests. Other phrasing still depends on contextual interpretation. The basket comparison reads the preceding saved proposal. A comparison gives no approval to fill the cart.

Use the existing lockfile installation and Edge. Run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; $env:TEMP=(Resolve-Path temp).Path; $env:TMP=$env:TEMP; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` from PowerShell with an existing writable temp directory. The runner supplies DATABASE_URL and TOKEN_KEY, migrates isolated PostgreSQL, seeds and verifies twice and runs the production app on loopback port 3174 with fixture providers. Initial sandbox startup failed at Windows user lookup with ENOMEM. The same command outside the sandbox passed the 60-test baseline and 64 intermediate tests.

At /signup create a Bengaluru vegetarian account with a ₹500 default. Open /genie at 390 and 1440 px. Ask “Hey, dinner for 4 people, 2 are Jain and 2 vegetarian, everything under ₹1200. Show me the plan first.” Reload and ask for the cheapest dish and ETA without adding. Expected and observed four tied dishes at ₹272 each and 33 minutes, no cart items or orders, no conversation diet and a ₹1,199 cap. Ask to add one D2114 without placing an order, reload and make it two without checkout. Observed ₹272 then ₹544, two units, no preview or order.

The social walkthrough answered check-ins, jokes and farewells without tools. On a fresh nonveg profile the vegetarian peanut allergy request produced two mild choices and a ₹299 cap. The Hinglish search tightened it to ₹250 and returned spicy choices. The price and ETA follow-up left the cart empty. Mixed qualifiers and negated edits did not match the shortcuts.

Final typecheck, build, both seed verifications and all 65 tests passed in the local environment (4.1 minutes for Playwright), including guardrails and both MCP protocols. No live provider calls or deployment. Hosted acceptance and live paraphrase quality remain unverified.

## Group baskets, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `ddf57d4`. Tested `0afea94`. For a complete group request, search_restaurants returns eligible dishes. Genie ranks single-restaurant combinations by variety, rating and cost, including a lowest-cost option for each subgroup. It uses the active spend limit or, when absent, the saved budget. A stricter stated limit persists. Subgroup counts apply to the proposed meal only. Additional qualifiers go through normal restriction extraction.

At /genie in Edge at 390 and 1440 px, use a Bengaluru nonveg account with a peanut allergy and ₹500 default. Send “Plan dinner for 4 people, 2 Jain and 2 veg under ₹1,200”. Expect one quote, an empty cart, no order and an inclusive ₹1,199 limit. Reload and choose Fill cart. Observed four portions, both dietary allocations, no peanuts, one restaurant and the displayed total. No preview or order was created. Declining a subsequent replacement kept all lines.

“Feed 6 people, 2 are vegetarian, everything under 1500 total” followed by “add all” filled an empty cart with six portions including at least two vegetarian ones. The same reply to a Masala Dosa replacement kept the existing cart. Changing a quoted Jain flag in disposable PostgreSQL before approval blocked the whole operation. Impossible counts, a non-veg request on a veg profile and ten meals within ₹400 produced no edits to cart lines.

With installed dependencies, run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:TEMP=(Resolve-Path temp).Path; $env:TMP=$env:TEMP; $env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the Windows sandbox for PostgreSQL user lookup. The runner supplies DATABASE_URL and TOKEN_KEY, migrates and verifies two seeds, then serves Next on loopback port 3174 with fixture providers. Baseline 54 and intermediate 58 tests passed. At `7a86176` Playwright collection required explicit JSON import attributes. Added them and verified 60 tests with `node node_modules/@playwright/test/cli.js test --list`. Typecheck, build, both seeds, all 60 tests and Git diff checks passed on the rerun. No hosted or live model verification. Production stays paused.

## Repeat orders and explicit cart replacement, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `456d34b`. At `2299e8c`, Genie uses view_cart to find the latest non-cancelled order among the ten most recent, falling back to the newest if all were cancelled. An explicit order UUID goes through the same owner-scoped track_order. A proposed basket is priced and checked through view_cart. A missing or disallowed item blocks the whole repeat. A nonempty cart or a price difference requires a direct reply to the displayed proposal. An unchanged repeat into an empty cart needs no extra cart approval. The versioned add_to_cart replacement checks every price and restriction again before writing all lines in one transaction. Approval does not place an order.

With installed dependencies and Edge run `npm.cmd run typecheck`, `npm.cmd run build` and `$env:TEMP=(Resolve-Path temp).Path; $env:TMP=$env:TEMP; $env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the Windows sandbox for PostgreSQL user lookup. The runner supplies DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL, seeds and verifies twice and starts Next on port 3174 with fixture providers. The initial baseline passed Playwright but failed cleanup with EBUSY in Windows Temp. The project temp rerun passed all 50 tests. Typecheck, build, both seed checks, 54 final tests and Git diff checks passed. Both MCP protocols rejected stale, duplicate, mispriced and restricted replacements. No live model calls or deployment.

At /signup save a vegetarian profile with ₹500 budget. At /genie try “Repeat my last order” with no history. In tests/genie.spec.ts use the account commerce endpoint to put two D2114 and one D2118 in the cart. Preview and confirm ₹816. Repeat the order and verify one cart update and no placement. Preview, ask “Replace my cart with D2118” and decline. The ₹816 cart remains. Say “Clear my cart and add D2118”, reload and click Replace cart. Expect ₹272. Try “wahi order dobara kar do”, externally change quantity and accept. The external edit survives. A cart question also invalidates a proposal. Repeat again and accept. A second yes requires a fresh preview. Only preview and confirmation place the second order. Edge passed at 390 and 1440 px. Separate disposable checks covered an unknown order, ₹272 changing to ₹300 and then ₹301, and a Jain profile change between offer and approval.

## Displayed dish answers and casual replies, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `4beb3e9`. At `ab5852a`, complete questions use the latest menu card in the current login's bounded history. The answer describes the values shown at search time. It makes no claim about current availability. Dish IDs distinguish variants. Compare rounded ETAs as displayed and include every tied winner. A reply to an explanation prompt stays read-only. Qualified requests still go through interpretation. Casual replies use recent turns to vary approved phrases.

With installed dependencies run `npm.cmd run typecheck`, `npm.cmd run build` and `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the Windows sandbox for PostgreSQL user lookup. The runner sets DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL, seeds and verifies twice and serves Next on port 3174 with fixture providers.

At /signup create a vegetarian account with a ₹500 budget. At /genie send “Hi, add D2114” then “Show me two cheaper options”. Reload, ask “Why this?”, reload and answer “2”. Check the second ID and unchanged cart version. Send “Explain the second one”, “Compare first and second” and “Kaunsa sasta hai?”. Check names, IDs, restaurants, prices, rounded minutes, spice levels and ratings against the cards. Say “hello” before and after reload. Preview the cart, ask “Which one is spicier?” and reply “yes”. Expect different greetings, a fresh preview requirement, the original ₹272 cart and no order.

The 48-test baseline passed. Typecheck, build, both seed checks and all 50 final tests passed in the local setup above. Edge confirmed the walkthrough, including the numeric clarification, and prior journeys at 390 and 1440 px. Both MCP protocol versions passed. Unit checks covered ties, duplicate names and mixed requests. No hosted deployment or live model calls.

## Transient model failures, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `c9a8bf2`. At `01e463c`, only classification, restriction extraction and action planning retry once on a network fetch failure, HTTP 408, 500, 502, 503, 504 or a 429 with a short Retry-After. Wait hints above 2.5 seconds stop recovery. Each retry shares the first attempt's deadline and reserves its own cost when metering is enabled. Malformed responses, ranking, conversation and MCP calls stay outside the retry loop.

With installed dependencies and Edge, run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the Windows sandbox for PostgreSQL user lookup. The runner sets DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL, seeds and verifies twice and serves the build on port 3174 with fixture models. The baseline passed 43 tests. Fixed a possible undefined response caught by typecheck. Typecheck, build and all 48 final tests passed, including prior 390/1440 px journeys and both MCP protocols. No hosted or live model run.

In tests/genie.spec.ts, sign up with a vegetarian profile and ₹500 budget. At /genie send “Hi, add D2114” with a first-call router 429 (one second), planner 503 or extractor 504 on separate accounts. Each time only the failed request repeated. The cart version increased once, D2114 had quantity one, total ₹272 and no order. A 60-second throttle and malformed extractor stream left the cart version unchanged. Exhausting the ₹10 fixture allowance before a planner retry blocked that request, showed the allowance message and left the cart empty.

## Bounded recall, 2026-12-27

Typecheck, build, both seed verifications and all 43 tests passed, including both MCP versions and prior journeys at 390 and 1440 px. No hosted or live model run.

Continued Phase 05 on `genie/routed-chat` from `4de7f00`. At `dcd1f85`, each model sees at most four consecutive recent exchanges, the first food or shopping request and three relevant older exchanges. The server considers the latest 60 completed turns plus the opening request for this login. It uses word overlap, menu names and English or Hinglish references. Diet clarification still examines only consecutive recent turns.

With installed dependencies and Edge, run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the sandbox for PostgreSQL user lookup. The runner sets DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL, seeds and verifies twice and serves the local production build on port 3174 with fixture models. Baseline passed 40 tests.

At /genie with a Jain profile, greet Genie, send “Suggest Lemon Rice”, say “thanks!” five times, reload and ask “Show my original suggestion again”. The fixture used the marked opening request to repeat the search. Lemon Rice appeared first and the cart stayed empty. A second login to the same account had no history. Separately, add D2114, preview, expire the preview in disposable PostgreSQL and reply “yes”. The server refused it. After five casual turns the opening was still available and “yes” required a fresh preview. After 31 minutes of simulated inactivity the history cleared. The cart remained ₹272 with no orders.

## Relative quantities and alternatives, 2026-12-27

Continued Phase 05 on `genie/routed-chat` from `a791734`. With installed dependencies and Edge, run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; $env:TWIGGY_LIVE_SMOKE='0'; node scripts/test-database.mjs --accounts` outside the Windows sandbox for PostgreSQL user lookup. The runner sets DATABASE_URL and TOKEN_KEY, migrates, seeds and verifies twice, then runs the local build on port 3174 with fixture providers. Baseline 36 tests and final 40 tests at `e79b9ec` passed, including both MCP versions and prior 390/1440 px journeys. No hosted or live model run.

At /genie with a vegetarian account and ₹500 default budget, add D2114, reload, say “one more”, preview, then say “ek aur”. Totals rose from ₹272 to ₹544 to ₹816. “yes” required a fresh preview. “two fewer” left one and repeating it asked for a quantity. After an external change to two and reload, “one more” asked for clarification and left two. “two fewer” then removed the line. No orders were placed.

In separate sessions with one D2114, reload and ask for two cheaper or two milder options. Both cards and the next five after “Show me five more options” were below ₹272 or spice level 4 respectively. After reload with multiple choices, “one more” and “something cheaper” each asked which dish. The cart stayed unchanged.

## Model-free cart and preview commands, 2026-12-27

Continued Phase 05 on genie/routed-chat from 568de30. The reference app initially broke typecheck. Excluding ref from tsconfig.json restored the local baseline. Embedded PostgreSQL failed on Windows user lookup in the sandbox and ran successfully outside it with approval.

Using existing dependencies, run `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts`. The runner supplies disposable DATABASE_URL and TOKEN_KEY, migrates, seeds and verifies twice, then starts the local build with fixture providers. All 35 baseline and 36 updated tests passed at their respective revisions, including both MCP versions, commerce guardrails and 390/1440 px journeys. Updated code is 9093386.

In /genie add D2114, then have both providers return 429. “Cart dikhao” and “What's my total?” showed ₹272. “Proceed to checkout” produced a preview. “Show my basket” invalidated it and “yes” requested a fresh preview. “order kar do” produced a new preview and “no” dismissed it. These commands made zero provider calls. “Checkout under 200” reached the unavailable provider and left one D2114, no pending preview and no orders, as expected. No hosted or live provider run.

## Live conversational ordering, 2026-12-27

Phase 05 continued on `genie/routed-chat` from `b373206`. Tested code `359438c` using the existing installation, with the owner's package edits left alone. Earlier Phase 04 hosted acceptance is recorded at `2ee22a4`. Production remains paused.

### Live browser checks

Run `npm.cmd run typecheck` and `npm.cmd run build`. Use a fresh disposable PostgreSQL cluster on loopback. Supply TEST_DATABASE_URL to `node scripts/catalogue.mjs migrate --test-db` and `node scripts/catalogue.mjs seed --test-db`. Set DATABASE_URL to that same cluster, supply a fresh TOKEN_KEY and set GENIE_TRACE=1. Configure GROQ_BASE_URL, GROQ_API_KEY, GROQ_MODEL (openai/gpt-oss-20b), AICREDITS_BASE_URL, AICREDITS_API_KEY, AICREDITS_MODEL and AICREDITS_EXTRACT_MODEL (both meta/muse-ember-1.1), and AICREDITS_REASONING_EFFORT=low. Keep metering settings for the selected account. Use `node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3185` on the local build.

At /signup in Edge at 390 px, create a synthetic Bengaluru vegetarian account with ₹500 default budget. Send the following messages in /genie. Verify the displayed IDs and compare the cart and order count after every reply. The table records server latency for the final run, including the trace read. Tracing logs only intent, tool names, item IDs, quantities, total and latency.

| Message | Intent | MCP calls in order | Result and cart | ms |
|---|---|---|---|---:|
| Bhai bahut bhuk lagi hai | shopping | view_cart, search_restaurants | D2110, D2118, D2718. Empty | 3060 |
| kuch aur | shopping | view_cart, search_restaurants | D0621, D0605, D0607. Empty | 2611 |
| dusra wala | shopping | view_cart, add_to_cart, view_cart | D0605 Dal Makhani ×1, ₹341 | 111 |
| do kar do | shopping | view_cart, add_to_cart, view_cart | D0605 ×2, ₹682 | 117 |
| order kar do | shopping | view_cart, preview_order | D0605 ×2, ₹682. Default budget warning, zero orders | 3049 |
| haan | shopping | view_cart, place_order, view_cart | One PLACED order. Empty | 93 |

In fresh accounts, “bahut bhuk lagi hai” returned three dishes in 2087 ms and “garmi ho rahi hai” returned D2556 and D1354 in 2028 ms. Both used view_cart and search_restaurants. “woh wala” used view_cart and asked one question in 49 ms. “Bhai kya haal hai” got a Hinglish greeting with no tools in 990 ms. All four left carts empty. Earlier probes included an English spicy craving, Hinglish snacks and a cold drink with no exact match. Across the session the local request counter recorded 15 Groq and 39 Muse calls.

### Findings

Muse sometimes prefaced a valid auto call with prose. Discard that text and validate the complete function name, arguments and finish. Early heat and hunger requests also failed intermittently during interpretation. For simple literal searches the server now uses MCP and asks Muse to rank verified candidates. Exact ID edits avoid model latency. The earlier six-turn run took six Muse requests and the final run took four. The samples do not establish a general latency improvement. Low effort was retained. Groq selects from reviewed social phrases to prevent unsupported claims. This limits variety. Temperature and filling quality remain estimates from dish names.

### Regression checks

Typecheck and production build passed. Ran `$env:TWIGGY_LIVE_SMOKE='0'; $env:BROWSER_CHANNEL='msedge'; $env:TEMP=(Resolve-Path temp).Path; $env:TMP=$env:TEMP; node scripts/test-database.mjs --accounts`. Migration, seed and verification twice, retained reference probe and all 35 tests passed in 2.2 minutes using disposable PostgreSQL, local MCP and fixture models. Edge covered 390 and 1440 px. The suite includes reload before selection, an attempted edit during discovery, rate limiting, timeout, auto-call preamble and missing call, checkout, high-value consent, and both MCP protocols. Earlier runs exposed stale fixture expectations for a spent budget, language fallback and expanded exclusions. One earlier PostgreSQL cleanup reported EBUSY. The final rerun exited cleanly. Git diff checks passed. No deployment.

## Contextual suggestions, 2026-12-27

This Phase 05 follow-up on `genie/routed-chat` starts from `525cea4`. The owner requested fixture models with real PostgreSQL and MCP. A mood hint now authorizes discovery only. Ordinary social conversation stays tool-free. Preserve the eight existing MCP contracts. Keep Production paused.

At /signup create a Bengaluru Jain profile with a peanut allergy. At /genie send “Budget under 150 rupees”, “mujhe bhuk la rahi hai zor se”, “haan find something under 300”, reload, then send “nhi kuch aurr dikhao”. Verify strict caps of ₹149 and ₹299, distinct eligible alternatives with prices and ETAs, and no cart or order changes. “woh wala” with multiple choices must ask which dish. “dusra wala” selects the second displayed ID. Separately check a single matching family with alternatives, a party size corrected from four to six, Hindi mild food suggestions, and “do kar do” after selecting one dish.

Tested `0197124` using the existing installation, `npm.cmd run typecheck`, `npm.cmd run build` and the [entry rerun](05-genie.md#entry-rerun) with TWIGGY_LIVE_SMOKE=0. Disposable PostgreSQL migration, two seeds and verifications, all 31 tests in 2.1 minutes and Git diff checks passed. Edge covered both 390 and 1440 px for shared history, MCP and checkout. The walkthrough above passed including a malicious hint proposal, no implicit edit, the corrected party size and an explicit quantity update. Fixed missing extractor context, named quantity language and lost per-item feedback after initial failures. Corrected tests for two eligible results and retained formal tone. No live calls or deployment. Model fixtures exercise the application with expected or hostile model responses. They cannot establish live recognition or tone quality. Temperature and sharing suitability are inferred from menu labels.

## Earlier dialogue work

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
