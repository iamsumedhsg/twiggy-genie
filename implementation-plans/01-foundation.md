# Application and data foundation

Scope follows PRD §§2, 6–7 of the [PRD](../PRD.md).

## Entry

Verify the tracker, progress report, source documents and read-only dataset are present.

## Implementation

Scaffold one Next.js TypeScript app for standard Vercel deployment. Configure server-only Neon access, migrations and repeatable seeding from the read-only JSON. Preserve original restaurant and dish IDs, relationships, prices, flags and spice values. Keep runtime state in PostgreSQL across requests.

## Ordered implementation tasks

1. Inventory the checkout before scaffolding. Preserve the project documents and dataset directory. Create one Next.js App Router project at the repository root with TypeScript and a lockfile. Keep database access and future provider clients in server-only modules.
2. Create the shared layout and the sign-up, login, profile and Genie routes in the same increment. Link between them, label forms and reserve space for chat history, tool steps and cart. Use a clearly marked development fixture for empty/loading/error views until each service lands. Do not present a fixture submission as a successful order.
3. Configure a Neon connection through server environment variables. Commit an example with names only. Separate the disposable test database from deployment data. Provide migration and seed commands that run explicitly, outside request handlers.
4. Migrate restaurants and dishes first. Use text primary keys and a dish-to-restaurant foreign key. Map latitude, longitude, open flag, hours, rating and cuisine independently. Preserve dish veg_type, jain_friendly, allergen list, prep_minutes, spice and integer price. Keep the raw restaurant description away from UI serialization.
5. Read the two JSON arrays, validate uniqueness, relationships and numeric domains before writing, then upsert by original ID in a transaction. Keep the 40 intents as read-only evaluation input. Fail clearly on malformed records. A second seed must preserve account and order state.
6. Establish the build, typecheck, migration, seed and dataset-check scripts. Record their exact invocations for the next session. In a clean test database verify 6 cities, 120 restaurants, 25 dishes per restaurant, 3,000 dishes, spice zero and both example IDs. Compare sampled full rows to their source. Open all four routes at phone and desktop widths and test navigation by keyboard.

## Frontend work in the same phase

Build shared navigation and page shells for account access, profile and Genie together. Give the Genie page a chat region and a cart region. Use development fixtures while services are pending and keep ordering disabled in shells.

## Working version and browser walkthrough

On `phase/01-foundation`, run the production app and use the keyboard to visit sign-up, login, profile and Genie at phone and desktop widths. Switch the labeled development fixture between empty, loading and error views. The deliverable is the navigable shell and repeatably seeded database. Account creation first works in Phase 02.

Pair the browser checks with the database comparison below. Preserve this version so it can be started without an account, model key or later schema.

Apply the [branch and handoff checks](README.md#branch-and-handoff-checks) alongside the exit checks below.

## Exit checks

Run type checks and production build. Apply migrations and seed twice on a test database. Compare counts (120 restaurants, 3,000 dishes), distinct IDs, R001 and D0001 to source. Load each shell on narrow and wide screens.

## Execution evidence

Git handoff pending. The owner will make the initial commit. Preserve that commit as `phase/01-foundation` before beginning Phase 02. To run the verified shells from the repository root, use `npm ci`, `npm run build` and `npm start`, then open `http://localhost:3000/genie`. See below for the separate database checks.

Completed 2026-12-25 on the initial uncommitted Windows checkout, Node 24.15.0, npm 11.12.1, Next.js 16.5.3. Entry passed: tracker, progress report, PRD, brief and read-only dataset present. No predecessor phase.

| Command or action | Expected | Observed |
|---|---|---|
| `npm.cmd run dataset:check` | Source schemas, ID uniqueness, relationships and dataset invariants pass | Passed for 6 cities, 120 restaurants, 25 dishes each, 3,000 dishes, spice zero, R001, D0001 and 40 intents. |
| `npm.cmd run typecheck` | Generate routes and type-check without errors | Passed. |
| `npm.cmd run build` | Standard Next.js production build | Passed. Output includes /signup, /login, /profile and /genie. |
| `node scripts/test-database.mjs` | Against a new PostgreSQL cluster, migrate, seed, verify, seed again and verify all rows plus referencing state | Passed with PostgreSQL 19.0. Both reads compared every database row and field against the JSON. A referencing test row survived. Windows sandbox user lookup initially failed. The same command passed with permission to initialize the cluster. |
| PowerShell: `$env:BROWSER_CHANNEL='msedge'` then `npx.cmd --no-install playwright test` after building | Four production routes accessible by keyboard at 390px and 1440px, no horizontal overflow, fixture states visible and actions disabled | Both viewport tests passed. The sandbox required stopping the test-owned Next.js process after assertions for Playwright to finish teardown. |

To reproduce on another clean checkout, install locked dependencies with `npm ci`. The browser check uses installed Edge with the setting above, or Playwright Chromium after `npx playwright install chromium`. The local database check uses loopback port 55432 and creates its own disposable cluster.

For an independently provisioned disposable Neon database, set server-only `TEST_DATABASE_URL` and run `npm run db:migrate -- --test-db`, then `npm run db:seed -- --test-db` and `npm run db:check -- --test-db` twice. For deployment, set `DATABASE_URL` to the Neon pooled connection string with TLS enabled and run the migration and seed explicitly without the test flag. Neither runs during requests or builds. Hosted Neon and Vercel connectivity were not exercised in this session.
