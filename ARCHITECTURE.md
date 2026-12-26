# Krikbuzz Live — System Architecture

## 1. Frontend Architecture
- **Framework**: React 19 + TypeScript + Vite + Tailwind CSS v4 (`frontend/src/`).
- **State & Auth**: `AuthContext` (`frontend/src/context/AuthContext.tsx`) persists JWT in `localStorage` and validates sessions via `GET /api/auth/me`.
- **Real-Time Client**: `useMatchSocket` (`frontend/src/hooks/useMatchSocket.ts`) connects to `/ws?matchId=<id>&since=<lastSeq>`, deduplicates incoming balls by `seq`, and reconnects with exponential backoff passing the last received `seq`.
- **UI Modules**: Responsive dark-navy layout with `ScoreboardHeader`, `CommentaryTab`, `LiveStatsTab`, `PredictionsTab`, `LeaderboardTab`, `FanChatTab`, `AskMatchTab`, `ProfilePage`, and `AdminPage`.

## 2. Backend Architecture
- **API Server**: Express + TypeScript (`backend/src/app.ts`, `backend/src/server.ts`) with Helmet, CORS, Zod input validation, and centralized error handling.
- **Modular Services** (`backend/src/services/`):
  - `simulator.ts`: Independent 3-second cricket delivery generator.
  - `scoreboard.ts`: Pure PostgreSQL ball-aggregation engine.
  - `realtime.ts`: `RealtimeHub` managing `ws` (`/ws`) and Socket.IO (`/socket.io`).
  - `predictions.ts`: Transactional prediction locking and over scoring.
  - `moderation.ts`: Deterministic + Gemini AI chat moderation.
  - `aiCommentary.ts`: Async non-blocking ball commentary + fallback.
  - `askMatch.ts`: Grounded PostgreSQL stats + Gemini Q&A.

## 3. Database Design
Defined in `backend/src/db/migrations/001_init.sql` and `002_match_seq.sql`:
- `users` (`id`, `email` UNIQUE, `password_hash`, `name`, `role`)
- `matches` (`id`, `status`, `current_innings`, `simulator_running`, `last_seq`, ...)
- `innings` (`match_id`, `innings_number`, `batting_team`, `bowling_team`, `target_runs`, `is_completed`, UNIQUE `(match_id, innings_number)`)
- `balls` (`match_id`, `innings_id`, `seq`, `over_number`, `ball_in_over`, `legal_ball_number`, `striker`, `non_striker`, `bowler`, `runs_batter`, `runs_extras`, `extra_type`, `is_legal`, `is_wicket`, UNIQUE `(match_id, seq)`)
- `predictions` (`match_id`, `user_id`, `innings_number`, `over_number`, `bucket`, `locked`, UNIQUE `(match_id, user_id, innings_number, over_number)`)
- `prediction_scores` (`prediction_id` UNIQUE, `actual_runs`, `actual_bucket`, `points`)
- `chat_messages` (`match_id`, `user_id`, `username`, `text`, `moderation_status`, `created_at`)
- `commentary` (`ball_id` UNIQUE, `match_id`, `seq`, `text`, `source`)

## 4. Authentication Flow
1. `POST /api/auth/signup` hashes password with `bcryptjs` (10 rounds) and always assigns `role = 'fan'`.
2. `POST /api/auth/login` verifies password hash and signs a JWT (`sub`, `email`, `name`, `role`).
3. Protected routes use `requireAuth` (401 on missing/invalid JWT); admin routes also enforce `requireAdmin` (403 if `role !== 'admin'`).

## 5. Live Score Flow
- The simulator runs inside `withTransaction`, acquires `SELECT ... FOR UPDATE` on `matches`, computes `nextSeq = last_seq + 1`, inserts the ball into `balls`, updates `matches.last_seq`, and emits `'ball'` on `simulatorEmitter`.
- `computeMatchScoreboard` aggregates all `balls` rows for the match—never relying on an unbacked mutable score counter.

## 6. WebSocket Reconnection and Replay Mechanism
1. On `/ws?matchId=<id>&since=<seq>`, `ClientSession` is registered in `matchClients` **before** querying PostgreSQL (`replaying = true`, `lastSentSeq = since`, `liveBuffer = []`).
2. Any live ball emitted while the DB query runs is appended to `liveBuffer`.
3. Missed balls (`WHERE match_id = $1 AND seq > $2 ORDER BY seq ASC`) are sent first, advancing `lastSentSeq`.
4. `liveBuffer` is sorted by `seq`, deduplicated against `seq <= lastSentSeq`, drained, and `replaying` flips to `false` atomically.

## 7. AI Integration
- **AI Commentary**: Triggered asynchronously on `'ball'` events (`void generateAndStoreCommentary(ball)`). Passes only structured ball fields to Gemini and falls back deterministically if `GEMINI_API_KEY` is absent or fails.
- **Chat Moderation**: Sends only raw chat text (no user PII) to Gemini after a fast local regex safety check; abusive messages return HTTP `422`.
- **Ask the Match**: Computes verified facts from PostgreSQL first, passes only verified facts to Gemini, and explicitly refuses out-of-scope questions.

## 8. Predictions and Leaderboard Flow
1. `POST /api/matches/:id/predictions` checks that no ball exists for `(match_id, innings, over)` and inserts with `ON CONFLICT DO NOTHING`.
2. On the first ball of an over, predictions for that over are locked (`locked = TRUE`).
3. On the 6th legal ball of an over, `scoreCompletedOver` sums runs from `balls`, awards `10` (exact), `3` (adjacent), or `0` (incorrect), and inserts into `prediction_scores` with `ON CONFLICT (prediction_id) DO NOTHING`.
4. `GET /api/matches/:id/leaderboard` aggregates `prediction_scores` per user and emits `leaderboard_update` over WebSocket.

## 9. Deployment Topology

```mermaid
flowchart LR
  Browser[Browser / Mobile] -->|HTTPS REST| Vercel[Vercel React SPA]
  Browser -->|WSS /ws| Render[Render Node.js Web Server]
  Vercel -->|VITE_API_BASE_URL| Render
  Vercel -->|VITE_WS_URL| Render
  Render -->|Session Pooler / TLS| Supabase[(Supabase PostgreSQL)]
  Render -->|Optional API calls| Gemini[Google Gemini]
```

- Vercel hosts static frontend assets and SPA routing.
- Render hosts the persistent Node.js HTTP server, `ws` upgrade handler, Socket.IO upgrade handler, simulator, migrations, and seed process.
- Supabase stores normalized users, matches, innings, balls, predictions, chat, and commentary.
- Google Gemini is backend-only and is never embedded in the Vite bundle.

## 10. Deployment Environment Flow

- Development loads `backend/.env` and then a repository root `.env` relative to source/dist paths; process environment values are not overwritten.
- Production uses hosted environment variables from Render. `NODE_ENV=production` requires `DATABASE_URL`, `JWT_SECRET`, and `FRONTEND_URL`.
- CORS and Socket.IO origin lists are derived from `FRONTEND_URL` and optional comma-separated `ALLOWED_ORIGINS`.
- Supabase pooler connections use TLS; local plain PostgreSQL remains possible only by explicit local configuration.

## 11. API and WebSocket Flow

- REST: `GET/POST /api/*` routes are handled by Express and use JWT where protected.
- Raw WebSocket: `/ws?matchId=<id>&since=<seq>` replays missed PostgreSQL balls and drains live events in sequence order.
- Socket.IO: `/socket.io?matchId=<id>&since=<seq>` is retained as an additional real-time transport.
- Both transports share replay and deduplication behavior and do not replace persisted delivery records.

## 12. Technology Trade-offs

- PostgreSQL sequence and replay provide lossless reconnect semantics but keep WebSocket state tied to one Node process unless Redis Pub/Sub is added.
- Direct per-ball database writes preserve auditability and ordering over a separate in-memory queue.
- Gemini grounding is fact-first: database-derived values are computed before AI and failures fall back to deterministic commentary/refusal behavior.
- Session Pooler is preferred for hosted serverless or short-lived application connections; it may require TLS and uses the Supabase database role credentials supplied in `DATABASE_URL`.
