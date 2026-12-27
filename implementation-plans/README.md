# Twiggy Genie implementation tracker

2026-12-27. [Twiggy Genie](https://twiggy-genie-v2.vercel.app/genie) is live. Public routes checked. See [Phase 06](06-delivery.md#live-deployment) for remaining hosted checks.

2026-12-27. Phase 06 Fumadocs guide and MCP annotations verified locally on phase/06-delivery. See [delivery evidence](06-delivery.md) for the Windows Inspector CLI exit issue. Hosted checks remain paused.

2026-12-27. Floating delivery status passed the 65 local tests and a separate two-tab walkthrough at 86226fb. See [Phase 06](06-delivery.md).

2026-12-27. Manual checkout and delivery passed locally at d79eed5 on phase/06-delivery. See [Phase 06 evidence](06-delivery.md). Genie provider work is deferred. Production remains paused.

On 2026-12-27 the owner selected the local Genie implementation for Phase 06. Resume `phase/06-delivery` at `ff51b92`, a direct child of `genie/routed-chat` at `c961238`. Keep unrelated edits on main separate. Use the [local delivery and guided deployment sequence](06-delivery.md#local-delivery-and-guided-deployment) below in place of earlier deployment timing.

Phase 05 [compound requests](05-dialogue.md) passed 65 local tests at `7689f7a` on `genie/routed-chat` on 2026-12-27. The review regressions passed with fixture providers. Production remains paused. Hosted checks and live provider verification are outstanding.

Phase 05 [group baskets](05-dialogue.md) passed 60 local tests at `0afea94` on `genie/routed-chat` on 2026-12-27. All seven Genie improvements passed locally. Production remains paused.

Phase 05 [repeat orders and cart replacement](05-dialogue.md) passed 54 local tests at `2299e8c` on `genie/routed-chat` on 2026-12-27. One affordable group basket is next. Production remains paused.

Phase 05 [displayed dish answers and casual replies](05-dialogue.md) passed 50 local tests at `ab5852a` on `genie/routed-chat` on 2026-12-27. Repeat orders and explicit cart replacement are next. Production remains paused.

Phase 05 [transient model failures](05-dialogue.md) passed 48 local tests at `01e463c` on `genie/routed-chat` on 2026-12-27. Dish explanations, comparisons and varied casual replies are next. Production remains paused.

Phase 05 [bounded recall](05-dialogue.md) passed 43 local tests at `dcd1f85` on `genie/routed-chat` on 2026-12-27. Transient model failure recovery is next. Production remains paused.

Phase 05 [relative quantities and alternatives](05-dialogue.md) passed 40 local tests at `e79b9ec` on `genie/routed-chat` on 2026-12-27. Bounded recall is next. Production remains paused.

Phase 05 [model-free cart and preview commands](05-dialogue.md) passed 36 local tests at `9093386` on `genie/routed-chat` on 2026-12-27. Production remains paused.

Phase 05 [live conversational ordering](05-dialogue.md#live-conversational-ordering-2026-12-27) passed 35 local tests and the six-turn live model walkthrough on 2026-12-27 at `359438c` on `genie/routed-chat`. Production remains paused.

Phase 05 [contextual suggestions](05-dialogue.md) passed 31 local tests at `0197124` on `genie/routed-chat` on 2026-12-27. Owner selected fixture models with real PostgreSQL and MCP. Production remains paused.

Phase 05 [dialogue management](05-dialogue.md) passed 28 local tests at `6179cda` on `genie/routed-chat` on 2026-12-26. Live checks covered the corrected invitation and craving separately. Search acceptance after reload passed with fixtures only. Keep Production paused.

Phase 05 [conversational routing](05-genie.md#conversational-routing) passed all 23 local tests on `genie/routed-chat` at `2b4dd28` on 2026-12-26. Live model checks used synthetic accounts. Production remains paused.

Phase 05 [contextual recommendations](05-genie.md#contextual-recommendations) on `genie/routed-chat` passed 23 local tests at `1b6b3ae` on 2026-12-26. A live Groq and Muse exchange also passed using a disposable account. Production remains paused.

Phase 05 [Muse stream fix](05-genie.md#muse-stream-fix) on `genie/routed-chat` passed 22 local tests at `b2d78c3` on 2026-12-26. Live Muse parsing verified with synthetic data. Production remains paused.

The Phase 05 [inline chat update](05-genie.md#inline-chat) on `genie/routed-chat` passed all 19 local tests at `65e9e60` on 2026-12-26. Production remains paused.

Phase 05 follow-up on `genie/routed-chat` from local main `0f457c0` passed 19 local tests at `b5c60bf` on 2026-12-26. See [routing checks](05-genie.md#contextual-routing). Main and the retained phase branch remain unchanged.

Phase 05 passed the owner-approved local checks on 2026-12-26 at `79dc23d`. Production remains paused. Hosted and paid model verification are outstanding. See [local evidence](05-genie.md#routed-chat-on-local-main).

| Phase | Deliverable | Retained branch | Status |
|---|---|---|---|
| 01 | [Application and data foundation](01-foundation.md) | `phase/01-foundation` | Complete at `a409909` |
| 02 | [Identity, profile and tokens](02-accounts.md) | `phase/02-accounts` | Complete, tested at `1aca00a` |
| 03 | [Catalogue, cart and consent](03-commerce.md) | `phase/03-commerce` | Complete, tested at `c530f35` |
| 04 | [Authenticated remote MCP](04-mcp.md) | `phase/04-mcp` | Prior hosted evidence at origin/main for 87bd2e2. Fresh hosted checks blocked |
| 05 | [Streaming Genie and multi-page journey](05-genie.md) | `phase/05-genie` | Local acceptance at 79dc23d, 17 tests passed |
| 06 | [Evaluation and release](06-delivery.md) | `phase/06-delivery` | Local entry passed. Live evaluation 17/40 strict passes. Resolve interruptions and dish mismatch before handoff. Hosted checks deferred |
| 07 | [Optional browser voice](07-voice.md) | `phase/07-voice` | Optional after R1–R8 |

### Pantry layout follow-up

On 2026-12-26, `ui/pantry-layout` at `bb342d2` passed local checks on the owner's selected local main baseline `cb5aabc`. Chat remains disabled. This UI review does not advance a phase.

Run `npm.cmd ci`, `npm.cmd run typecheck`, `npm.cmd run build`, then `$env:BROWSER_CHANNEL='msedge'; node scripts/test-database.mjs --accounts` with Edge installed. The runner supplies DATABASE_URL and TOKEN_KEY, migrates disposable PostgreSQL, seeds and verifies twice and starts Next on loopback port 3174. At 390 and 1440 px, sign up at /signup, save a profile, check disabled chat, browse Discover, page through dishes, open the cart, then review Profile and return to Chat. All 13 tests passed including checkout, order history links, consent, token isolation and both MCP protocol versions. Reviewed screenshots in test-results. No deployment.

Navigation follow-up on 2026-12-26: /genie, /discover and /profile now open independently after sign-up. The first Playwright process exited during startup. Repeating the isolated suite passed all 13 tests, including browsing Delhi before saving a profile at both widths. Typecheck and production build passed.

Twiggy profile follow-up on 2026-12-26: view saved settings, edit a budget and cancel, then verify the original amount. New accounts still see the setup form. The suite checks Twiggy branding and the Genie heading. Both widths passed the local checks above after restoring the original diet option values.

### Branch and handoff checks

1. **Save the existing foundation.** After the owner commits the verified foundation on `main`, use `git branch phase/01-foundation <initial-commit>` to preserve that exact version. Verify both refs with `git rev-parse`. Completed locally at `a409909`.
2. **Start or resume a phase.** Check the working tree and the predecessor revision. For example, after accepting Phase 01, run `git switch -c phase/02-accounts main` and rerun the Phase 01 exit checks. If the phase branch already exists, switch to it and continue. Keep unrelated local changes with their owner.
3. **Prove the version works.** Install from the lockfile, run typecheck and production build, and start the production app. Use an isolated database with this branch's migrations and seed. Exercise the phase walkthrough at phone and desktop widths, including success, refusal/error and recovery where applicable. Rerun earlier shipped journeys against real services. As fixtures become real features, replace their disabled-control assertions with the new behavior on the current branch. Historical branches retain their original checks.
4. **Record a reproducible handoff.** In the phase evidence include branch, tested code SHA, prerequisites and environment variable names, migration/seed/start commands, entry route, browser actions, expected and observed outcomes and deployment URL where the phase requires one. Record failures and keep the phase open until all required checks pass. Commit the evidence on the same branch.
5. **Accept and retain.** Fast-forward local `main` to the passing phase tip (`git switch main`, then e.g. `git merge --ff-only phase/02-accounts`). Verify both refs resolve to the same commit. Keep that branch at its accepted tip. If the histories have diverged, reconcile on the phase branch and rerun affected checks before acceptance. The next phase branches from the accepted `main`. To revisit a version, check out its retained branch and run its recorded setup against a separate compatible database.

### Deployment milestones

The owner chose direct Production development on 2026-12-25. Use the single twiggy-genie Vercel project and configured Neon database. Run isolated local tests before deploying the phase revision directly to Production. Verify the shipped journeys on the live URL with dedicated test identities before accepting a phase. Keep destructive tests on disposable PostgreSQL. Phase 04 adds remote MCP Inspector checks to the existing deployment.

## Session workflow

For a three-day build, target foundation, identity and the first commerce session on day one, finish commerce and MCP integration on day two, and reserve day three for Genie acceptance, evals and delivery. These are scheduling targets. A failed exit check keeps the phase active across sessions. Start each new phase in a separate session.

### Confirmed product decisions

- Following brief.md line 22, valid eval profiles always receive a fresh token. Preserve unsupported allergens and warn via `X-Twiggy-Warning` while keeping the JSON token-only. Profile editing names the unsupported restrictions.

- When a user enters an address, let them supply or confirm its map location. Use the city's centre when only a city is supplied. Phases 02 and 03 own profile capture and ETA respectively.
- Keep an explicit spend limit after placement. At step 13 of PRD §8, ask Mohan to raise ₹600 before previewing ₹2,176. The separate high-value placement confirmation still applies. Phases 03 and 05 own enforcement and dialogue respectively.

### Handoff evidence

For each exit check record the revision/environment, exact command or manual action, expected result, observed result and pass/fail. Include the reproducible failure and first unfinished task when blocked. Replace placeholder script names with the actual commands once implemented. Reuse the recorded checks at the next phase's entry.

Read this tracker, then [the progress report](../progressReport.txt), the active plan, its predecessor's exit checks and the cited PRD sections. Rerun the predecessor checks and record results. Stop on failure. Implement at most one phase per session. Develop the listed pages alongside each service increment. The three-day solo delivery target prioritizes phases 01–06.

Record actual commands, outcomes and evidence in the phase file. Refresh the tracker and current status in the progress report and append a dated session entry. Advance only when all required checks pass. Keep secrets out of evidence. The brief governs the tool contract, the unchanged dataset governs data, and the PRD governs other requirements. Ask the owner about unresolved safety, scope or contract conflicts.

On 2026-12-26 the owner approved local-only implementation and merge using fixture models, real disposable PostgreSQL and MCP. Keep Production paused. Local entry passed. Hosted acceptance remains unverified.
