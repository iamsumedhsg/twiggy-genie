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

Pending. Record date, commands or manual steps, expected and observed results, and blockers here. Update the tracker and progress report at session end.
