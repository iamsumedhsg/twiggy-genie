# Twiggy Genie

- Start with `implementation-plans/README.md`. During implementation, read the active plan, its predecessor's exit checks and relevant sections of `PRD.md`. A requested cross-phase planning review may update the affected plans together.
- Read `progressReport.txt` after the tracker. After each implementation session, refresh its current status and append a dated entry covering changes, checks, blockers and next steps. Preserve prior entries and exclude secrets.
- Before starting a phase, verify the previous phase's completion evidence and rerun the required checks. Stop on failure. Record results in the plan and update the tracker before advancing.
- Keep one retained Git branch per phase, named in the tracker. Start each from the accepted predecessor on `main`. Resume unfinished work on its existing branch. Keep `main` at the latest passing version and retain accepted phase branches at their handoff commits.
- Deliver a runnable version at each phase boundary. Integrate each user-facing capability with its required frontend in that phase. Exercise its browser walkthrough against real services and rerun previously shipped journeys with the corresponding test setup. Keep future controls disabled or hidden. Phase 01 ships the verified page shells and seeded database. Phase 02 ships the first interactive account flow.
- Follow the tracker's branch and handoff checks before accepting a version. The owner will make the initial Phase 01 commit.
- The hackathon brief governs tool contracts, the dataset governs data and the PRD governs everything else. Ask about conflicts affecting safety, contracts or scope.
- Keep `twiggy_genie_v1/` read-only. Preserve IDs and eval expectations.
- Use one Next.js TypeScript app, deployed the standard way on Vercel, with PostgreSQL on Neon. Persist state across requests. Keep secrets server-side.
- Enforce safety and consent in commerce. Genie orders only through the same eight tools exposed at `/mcp`. Test guardrails without an LLM.


# IN CASE OF CONFUSION OR UNSURITY 
- ASk user and give him options between what to choose.
- Do not pre-assume anything in case of confusion.


# RULES
- Do not implement more than 1 phase in a single sessions.
