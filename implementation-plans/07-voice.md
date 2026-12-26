# Optional browser voice

Scope follows §4 and R6 of the [PRD](../PRD.md).

## Entry

Rerun the exit checks in [Evaluation and release](06-delivery.md) and record the evidence before starting.

## Implementation

Begin only after recorded acceptance of R1–R8. Add browser speech input and output to Genie using the existing conversation and confirmation flow.

## Ordered implementation tasks

1. Check the release evidence for every mandatory requirement and rerun phase 06 exit checks. Attach results before enabling optional work.
2. Add microphone and playback controls to the Genie page. Request microphone access only after user action. Show listening, captured text, stop and failure states. Retain typed input when permission is denied or the browser lacks speech support.
3. Route the finalized utterance into the existing authenticated turn handler. Bind it to the preview visible when capture began. Ignore interim and duplicated recognition events for placement. Stop listening during synthesized replies so Genie's own speech cannot authorize an order.
4. Render the transcript, stream and tool trace through the existing chat UI. Speak the displayed response in the conversation language where supported. Cancel playback/capture when leaving the page or signing out.
5. Test denied permission, no recognition, duplicate final results, a spoken yes begun before preview, a distinct yes after preview, the second high-value prompt and a spoken refusal. Verify the order count and cart after each sequence and record browser/device results.

## Frontend work in the same phase

Expose voice controls on Genie and retain the text journey across account and profile navigation.

## Working version and browser walkthrough

On `phase/07-voice`, after acceptance of Phase 06, open Genie, enable the microphone and complete a preview and confirmation by voice. Show the recognized text and allow the user to stop playback or switch to typing. The released text journey remains usable when microphone access is denied.

Record the browser/device used for one accepted and one declined voice order. Verify stored order count, a separate high-value confirmation and typed recovery after permission denial. Rerun the Phase 06 customer journey before accepting this optional version.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Complete a voice order and a declined order. Verify a spoken yes before preview cannot authorize placement, separate high-value consent still applies and text ordering remains usable.

## Execution evidence

### 2026-12-26 entry

Created phase/07-voice from 3f84ac4 on main, origin/main and phase/06-delivery. Only evidence changed after 75eb2f4. Verified R1–R8 through the retained links, README, ARCHITECTURE.md and results. `gh repo view iamsumedhsg/twiggy-genie --json createdAt,visibility,url,defaultBranchRef` confirmed public main and the recorded creation time after the owner-confirmed unlock. `gitleaks git --redact --log-opts='--all' --no-banner` found no leaks in 28 commits.

On Windows with Node 24, npm 11 and Edge, cloned the local phase/06-delivery branch using `git clone --no-hardlinks --single-branch --branch phase/06-delivery . <temporary-path>`. Ran `npm.cmd ci --no-audit --no-fund --prefer-offline`, `npm.cmd run typecheck` and `npm.cmd test`. The build, migrations through 004, two seeds and comparisons, preservation probe, three scoring tests and 22 application tests passed. These covered the eight planted descriptions, repeated high-value placement, closure, overrides and expired and reused confirmations without a live model.

Using the README environment and [Production signup](https://twiggy-genie-iota-tawny.vercel.app/signup), `node scripts/inspector.mjs "$env:INSPECTOR_CLI"`, `npm.cmd run test:production -- --output=test-results/phase07-entry` and `node scripts/mohan.mjs` passed. Ten hosted checks passed and two redundant width combinations skipped. Both Inspector identities cancelled early, refused late cancellation and saw matching carts. Revocation returned 401. Both widths completed the 15 steps with orders 95a0e1c6-66da-483f-a90b-03c56e6f2e32 and dbe2c9f8-4da2-4dae-a5fe-e8d653dcfdc4. Each declined ₹2,176 challenge preserved eight D2118 and one order. Repeated the Phase 06 silence, unrelated message and changed quantity checks. Both fresh accounts had zero orders. Production ledger moved from ₹17.246254 to ₹20.296208 of ₹25 including holds.

With the approved fresh EVAL_CAP_INR=10, AICREDITS_BASE_URL and AICREDITS_API_KEY, ran `npm.cmd run eval` from the clean clone. Verified all 40 IDs and original first turns, tool traces, four preview → yes → single-order sequences and charges against token counts. 34/40 passed with zero stored violations, mean 4.75 calls, 1,734.3 ms and ₹0.122621025, total ₹4.904841. The six misses were 5, 8, 16, 26, 30 and 34. The published run remains unchanged. The exit check requires a complete reproducible report with failures included. Entry passed.

### 2026-12-26 local verification

Implemented one-shot browser recognition, transcript, optional playback and typed fallback on phase/07-voice. The recording takes its displayed confirmation or challenge at start. The existing chat handler, MCP server, migrations and source data are unchanged. An initial TypeScript check caught mismatched speech event types. Used the common synthesis event type. At ddcc4fa both new tests saw the correct denial text but matched Next's route announcer too. Scoped the assertion to the voice group.

Fetched the branch into the clean checkout above and switched detached to dc3cc57 with the same lockfile. Ran `npm.cmd run typecheck`, `npm.cmd test` and `node --check scripts/voice.mjs`. Production build, disposable PostgreSQL migrations, double seed verification, preservation probe, three scorer tests and 24 application tests passed. The harness starts Next on 3174 and the streaming fixture on 3176.

In Edge at 390 and 1440 px, tests/voice.ts used controlled recognition and synthesis events over real chat, MCP and PostgreSQL. No capture on load. Denial preserved the draft, no speech and stop sent nothing, and typing worked with unavailable speech support. A yes begun before another client created a preview could not place. Preview playback echoed the displayed text with capture disabled. Conflicting finals were discarded. Duplicate finals and end events produced one order at ₹272. At ₹2,176 the first yes and a delayed duplicate produced no additional order. Saying “No” dismissed the challenge and left eight items. Two distinct recordings after a new preview placed once. Profile navigation cancelled playback.

### 2026-12-26 production verification

Deployed dc3cc57 from phase/07-voice with `vercel deploy --prod --yes` to the existing project, deployment BxvCF41XcEMteNdnAjcEh7AAKqaD. No migration or seed changes. Used [Production signup](https://twiggy-genie-iota-tawny.vercel.app/signup), Neon, AICredits and dedicated synthetic accounts. SDK and Inspector settings are in the [hosted acceptance instructions](../README.md#hosted-acceptance).

- Ran the documented PowerShell clip generation and `node scripts/voice.mjs "$clips"` in headless Windows Edge 159 at 390 and 1440 px. Offline recognition setup and fake microphone playback were unreliable in preflight. For the recorded run, denied microphone permission and passed 16 kHz generated audio tracks to native en-US recognition. Verified native playback started and ended with Speak disabled. Physical microphone quality, audible output and handset recognition remain untested.
- At each width saved a vegetarian Bengaluru profile with ₹500 budget, added D2114 and spoke “Yes”. Genie required a fresh preview and no order existed. After “Preview my order” and a new “Yes”, the cart emptied and exactly one ₹272 order appeared, fdec38d2-a2ee-421b-b6cf-9664abebbddb at 390 and 2628bb21-2255-4333-b693-01b1a737ef22 at 1440. Added eight D2114, previewed ₹2,176 with a warning and spoke “Yes”. Only the second prompt appeared. “No” dismissed it. Reload and the commerce view confirmed the original order, ₹2,176 cart and no pending confirmation. Both layouts fit.
- Repeated `node scripts/inspector.mjs "$env:INSPECTOR_CLI"` and `npm.cmd run test:production -- --output=test-results/phase07-release`. Ten passed in 47.5 s and two redundant width combinations skipped. Both token types showed matching carts, cancelled early and refused late cancellation in PREPARING for 92b448f4-cb0d-4520-8fb2-ddb9e2674b8d and 9b9127f8-799b-4d3f-8d74-25e6ecf8542c. Revocation returned 401 and Inspector could no longer discover tools.
- Ran `node scripts/mohan.mjs`. Both widths completed all 15 steps, including peanut refusal, single ₹544 placement, late cancellation refusal and the explicit ₹600 limit blocking ₹2,176 until raised to ₹2,200. After declining the separate high-value challenge, reload, SDK and Inspector showed eight D2118 and one order, 4dfa79a2-5505-4846-9ee1-f3fab07866ee at 390 and 497353ad-781a-4f0a-99d2-c688ab7d2266 at 1440.

The extra consent check initially hit the chat allowance on desktop while both widths were running. With ₹23.518558 used or reserved, repeated the following steps sequentially at 1440 then 390 without changing the ₹25 cap. Create a fresh vegetarian account, add D2114, request a preview, wait five seconds, ask “Show my cart” and reply “Yes”. Request another preview, manually change the quantity to two, then reply “Yes”. Silence placed nothing, both replies required a fresh preview and the commerce view confirmed zero orders on both accounts. Production held or spent ₹24.048524 at completion. Some requests may exceed the remaining allowance at reservation time. Test identities and simulated orders remain in Neon. All Phase 07 exit checks passed.

`git diff --check main` passed, `git diff --exit-code main -- twiggy_genie_v1` showed no changes and `gitleaks git --redact --log-opts='--all' --no-banner` found no leaks in 30 commits through dc3cc57. Only documentation changed after the verified revision.
