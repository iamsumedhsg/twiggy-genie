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
