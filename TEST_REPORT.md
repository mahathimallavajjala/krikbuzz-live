# Krikbuzz Live — Test Report

## Summary
- **Test Runner**: Jest (`--runInBand`) + Supertest + `ws` against PostgreSQL 16 (`krikbuzz_live`)
- **Total Suites**: 5 passed, 0 failed
- **Total Tests**: 23 passed, 0 failed

## Test Cases & Results

| Suite | Test Case | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- |
| `health.test.ts` | `GET /api/health` | `200 { status: "ok" }` | `200 { status: "ok" }` | **PASS** |
| `phase2-3.test.ts` | `POST /api/auth/signup` (client sends `role: 'admin'`) | `201`, assigns `role: 'fan'` | `201`, `role: 'fan'` | **PASS** |
| `phase2-3.test.ts` | Duplicate email signup | `409 Conflict` | `409 Conflict` | **PASS** |
| `phase2-3.test.ts` | Invalid login password | `401 Unauthorized` | `401 Unauthorized` | **PASS** |
| `phase2-3.test.ts` | Seeded admin login | `200`, `role: 'admin'` | `200`, `role: 'admin'` | **PASS** |
| `phase2-3.test.ts` | `GET /api/auth/me` without/with JWT | `401` / `200` | `401` / `200` | **PASS** |
| `phase2-3.test.ts` | `POST /api/matches/demo/simulate` (no auth / fan) | `401` / `403` | `401` / `403` | **PASS** |
| `phase2-3.test.ts` | Admin `step` & `/balls?since=` ordering | Strictly increasing `seq` | Strictly increasing `seq` | **PASS** |
| `phase2-3.test.ts` | `GET /api/matches` scoreboard | Computed from stored balls | Computed from stored balls | **PASS** |
| `phase2-3.test.ts` | `computeInningsFromBalls` (wides, noballs, wickets) | Runs `13`, overs `0.3`, RR `26` | Runs `13`, overs `0.3`, RR `26` | **PASS** |
| `phase4-ws.test.ts` | Live `/ws` ball broadcast | `{ type: "ball" }`, increasing `seq` | `{ type: "ball" }`, increasing `seq` | **PASS** |
| `phase4-ws.test.ts` | Reconnect replay + concurrent live ball | 4 balls in order, 0 duplicates | 4 balls in order, 0 duplicates | **PASS** |
| `phase4-ws.test.ts` | 60 concurrent WebSocket clients | All 60 receive `< 1000ms` | All 60 received (`max = 9ms`) | **PASS** |
| `phase6-7.test.ts` | Bucket & scoring math (`10`/`3`/`0`) | Exact `10`, adj `3`, opp `0` | Exact `10`, adj `3`, opp `0` | **PASS** |
| `phase6-7.test.ts` | Unauth / started-over prediction | `401` / `409` | `401` / `409` | **PASS** |
| `phase6-7.test.ts` | 5 simultaneous duplicate predictions | `1` x `201`, `4` x `409` | `1` x `201`, `4` x `409` | **PASS** |
| `phase6-7.test.ts` | Double scoring prevention & leaderboard | `2` scored then `0`, 10 pts | `2` scored then `0`, 10 pts | **PASS** |
| `phase6-7.test.ts` | Abusive chat message moderation | `422`, 0 rows persisted | `422`, 0 rows persisted | **PASS** |
| `phase6-7.test.ts` | 8 simultaneous chat burst (5/10s limit) | `5` x `201`, `3` x `429` | `5` x `201`, `3` x `429` | **PASS** |
| `phase8-ai.test.ts` | Async AI commentary persistence | Row persisted in `commentary` | Row persisted in `commentary` | **PASS** |
| `phase8-ai.test.ts` | Fallback commentary formatting | Formats 6, 4, wicket, wide | Formats 6, 4, wicket, wide | **PASS** |
| `phase8-ai.test.ts` | Grounded Ask the Match answers | Matches PostgreSQL facts | Matches PostgreSQL facts | **PASS** |
| `phase8-ai.test.ts` | Unanswerable questions refusal | Explicit refusal | Explicit refusal | **PASS** |

## Verified Performance Results
- **60 Concurrent WebSocket Clients Broadcast Latency** (`phase4-ws.test.ts`):
  - `min = 3 ms`, `p50 = 7 ms`, `p95 = 9 ms`, `max = 9 ms`

## Known Issues / Scope Notes
- **G1 (Redis Scaling)**: Not implemented; current WebSocket hub uses in-memory `matchClients` (single-instance).
- **G2 (AI Innings Summary)**: Not implemented; per-ball commentary and Match Q&A are implemented.

## Deployment Audit Results (2026-12-26)
- Backend TypeScript build: **PASS** (`npm run build:backend`).
- Frontend TypeScript/Vite build: **PASS** (`npm run build:frontend`).
- Health endpoint test: **PASS** (`GET /api/health` returned `200`).
- Supabase migration/seed and database-dependent suites: **NOT RUN** because the repository currently has no configured Supabase Session Pooler `DATABASE_URL`.
- Public Render/Vercel deployment and browser reconnect testing: **NOT RUN** because hosted account credentials and service URLs are required.

### Render Environment Validation
- Missing production `DATABASE_URL`: **PASS** — startup exited with a clear missing-variable message.
- Production `DATABASE_URL` containing localhost/127.0.0.1/::1: **PASS** — startup rejected the URL instead of connecting locally.
- Public Supabase migration and seed: **NOT RUN** — the exact Session Pooler URL was not provided to this workspace.

The earlier suite totals above describe a historical database-backed test report and must be revalidated against the exact configured Supabase instance before public submission.

## Current Verification — 2026-12-26
- Backend build: **PASS**.
- Frontend build: **PASS**.
- Health test: **NOT EXECUTED** under the strict configuration because application modules now require `TEST_DATABASE_URL` even for the database-independent suite.
- Database suites: **NOT EXECUTED** — no separate test database is configured in this workspace.
- A dedicated test database must be configured with `TEST_DATABASE_URL`; Jest sets `NODE_ENV=test` before application imports, and test mode never falls back to `DATABASE_URL`.
- No test assertions or suites were disabled.

- Final strict test database run: **PASS** — all 5 suites and 23 tests passed using the dedicated `TEST_DATABASE_URL`.
- Backend build: **PASS** with all declared type packages and dynamic Gemini imports.
- Frontend build: **PASS**.
- Jest uses a 30-second test timeout and test-mode PostgreSQL pool limit of 5 for remote Session Pooler compatibility.
- No test assertions or suites were disabled.
