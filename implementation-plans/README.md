# Twiggy Genie implementation tracker

Phase 01 passed its foundation exit checks. The pushed baseline is `a409909`, retained locally on `phase/01-foundation`. Phase 02 passed locally on phase/02-accounts. The Neon and Vercel checks remain open.

| Phase | Deliverable | Retained branch | Status |
|---|---|---|---|
| 01 | [Application and data foundation](01-foundation.md) | `phase/01-foundation` | Complete at `a409909` |
| 02 | [Identity, profile and tokens](02-accounts.md) | `phase/02-accounts` | Local checks passed at `74d69c3`, hosted checks pending |
| 03 | [Catalogue, cart and consent](03-commerce.md) | `phase/03-commerce` | Pending |
| 04 | [Authenticated remote MCP](04-mcp.md) | `phase/04-mcp` | Pending |
| 05 | [Streaming Genie and multi-page journey](05-genie.md) | `phase/05-genie` | Pending |
| 06 | [Evaluation and release](06-delivery.md) | `phase/06-delivery` | Pending |
| 07 | [Optional browser voice](07-voice.md) | `phase/07-voice` | Optional after R1–R8 |

### Branch and handoff checks

1. **Save the existing foundation.** After the owner commits the verified foundation on `main`, use `git branch phase/01-foundation <initial-commit>` to preserve that exact version. Verify both refs with `git rev-parse`. Completed locally at `a409909`.
2. **Start or resume a phase.** Check the working tree and the predecessor revision. For example, after accepting Phase 01, run `git switch -c phase/02-accounts main` and rerun the Phase 01 exit checks. If the phase branch already exists, switch to it and continue. Keep unrelated local changes with their owner.
3. **Prove the version works.** Install from the lockfile, run typecheck and production build, and start the production app. Use an isolated database with this branch's migrations and seed. Exercise the phase walkthrough at phone and desktop widths, including success, refusal/error and recovery where applicable. Rerun earlier shipped journeys against real services. As fixtures become real features, replace their disabled-control assertions with the new behavior on the current branch. Historical branches retain their original checks.
4. **Record a reproducible handoff.** In the phase evidence include branch, tested code SHA, prerequisites and environment variable names, migration/seed/start commands, entry route, browser actions, expected and observed outcomes and deployment URL where the phase requires one. Record failures and keep the phase open until all required checks pass. Commit the evidence on the same branch.
5. **Accept and retain.** Fast-forward local `main` to the passing phase tip (`git switch main`, then e.g. `git merge --ff-only phase/02-accounts`). Verify both refs resolve to the same commit. Keep that branch at its accepted tip. If the histories have diverged, reconcile on the phase branch and rerun affected checks before acceptance. The next phase branches from the accepted `main`. To revisit a version, check out its retained branch and run its recorded setup against a separate compatible database.

### Deployment milestones

Phase 01 is accepted locally. During Phase 02, configure the Preview environment of the single Vercel project with an isolated Neon database, migrate and seed it, then deploy the accounts branch as soon as a sign-up and login round trip is ready. Use that preview for the remaining Phase 02 work. After the full preview exit checks pass, prepare the separate Production database, deploy the accepted `main` revision and verify persisted profile data on the live URL. Record the production result before starting Phase 03.

From Phase 03 onward, test each phase branch on Preview and deploy the accepted revision to the same Production project. Phase 04 adds remote MCP Inspector checks to the existing deployment.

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
