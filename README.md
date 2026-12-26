# Krikbuzz Live — Real-Time Cricket Match Centre with AI

Krikbuzz Live is a production-style, real-time cricket match centre where fans can watch live scoreboards, receive ball-by-ball updates with lossless reconnection replay, predict runs for upcoming overs, compete on a live leaderboard, chat with AI moderation, and ask a database-grounded Match AI assistant.

---

## Problem Statement

Live sports applications must deliver sub-second updates to many concurrent users while guaranteeing strict delivery ordering, seamless recovery after network disconnects, race-free over predictions, abuse-resistant fan chat, and grounded AI responses that never hallucinate match statistics. Krikbuzz Live solves these challenges using PostgreSQL-backed sequence numbers, a replay-and-buffer WebSocket synchronization gate, transactional locking, and server-side Gemini AI integration.

---

## Features

- **Always-Running Demo Simulator (`demo`)**: Server-side cricket ball simulator generating realistic deliveries every 3 seconds and looping indefinitely through innings and matches independently of browser connections.
- **Lossless WebSocket Reconnection (`/ws?matchId=<id>&since=<seq>`)**: Strictly increasing per-match sequence numbers (`seq`), PostgreSQL missed-ball replay, and duplicate-free live streaming.
- **Scoreboard Derived from Stored Balls**: Runs, wickets, overs, CRR/RRR, extras, batting/bowling scorecards, and recent deliveries are computed directly from PostgreSQL `balls` records.
- **Over-by-Over Predictions & Live Leaderboard**: Authenticated fans predict `0-5`, `6-10`, or `11+` runs before an over starts; predictions auto-lock at the first ball and score **+10** (exact), **+3** (adjacent), or **0** (incorrect).
- **Rate-Limited Fan Chat with AI Moderation**: Persistent match chat capped at **5 messages per 10 seconds per user** (via PostgreSQL advisory locks) and moderated by deterministic + Gemini AI filtering (HTTP `422` on abusive messages).
- **Async AI Commentary & Grounded "Ask the Match"**: Non-blocking per-ball commentary with automatic fallback, plus a Match Q&A assistant strictly grounded in PostgreSQL statistics that refuses unanswerable questions.
- **Role-Based Auth & Admin Dashboard**: `fan` and `admin` roles with `bcryptjs` password hashing and JWT validation; admin-only simulator controls.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, React Router
- **Backend**: Node.js, Express, TypeScript, `ws` (WebSocket), Socket.IO, Zod
- **Database**: Supabase PostgreSQL (`pg` driver)
- **Auth & Security**: `jsonwebtoken` (JWT), `bcryptjs`, Helmet, CORS
- **AI**: Google Gemini API (`@google/genai`)
- **Testing**: Jest, `ts-jest`, Supertest

---

## Project Architecture

```mermaid
flowchart LR
  User["Browser / Mobile Client (React + Vite)"] -->|REST /api/*| Express["Express API Server"]
  User -->|WebSocket /ws?matchId=demo&since=seq| Hub["RealtimeHub (ws + Socket.IO)"]
  Sim["Demo Simulator (3s interval)"] -->|Transactional INSERT| PG["Supabase PostgreSQL"]
  Sim -->|ball event| Hub
  Sim -->|async ball event| Comm["AI Commentary Service (Gemini + Fallback)"]
  Comm -->|INSERT commentary| PG
  Comm -->|commentary event| Hub
  Express -->|SQL queries & transactions| PG
  Express -->|Moderation / Q&A| Gemini["Google Gemini API"]
```

---

## Folder Structure

```text
krikbuzz-live/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── ARCHITECTURE.md
├── TEST_REPORT.md
├── backend/
│   ├── jest.config.js
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── app.ts
│       ├── server.ts
│       ├── config/env.ts
│       ├── db/
│       │   ├── pool.ts
│       │   ├── migrate.ts
│       │   ├── seed.ts
│       │   └── migrations/
│       │       ├── 001_init.sql
│       │       └── 002_match_seq.sql
│       ├── middleware/auth.ts
│       ├── routes/
│       │   ├── auth.ts
│       │   ├── matches.ts
│       │   ├── predictions.ts
│       │   ├── chat.ts
│       │   └── ask.ts
│       ├── services/
│       │   ├── cricketData.ts
│       │   ├── simulator.ts
│       │   ├── scoreboard.ts
│       │   ├── realtime.ts
│       │   ├── predictions.ts
│       │   ├── moderation.ts
│       │   ├── aiCommentary.ts
│       │   └── askMatch.ts
│       └── tests/
│           ├── health.test.ts
│           ├── phase2-3.test.ts
│           ├── phase4-ws.test.ts
│           ├── phase6-7.test.ts
│           └── phase8-ai.test.ts
└── frontend/
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── types/cricket.ts
        ├── lib/api.ts
        ├── context/AuthContext.tsx
        ├── hooks/useMatchSocket.ts
        ├── components/
        │   ├── Navbar.tsx
        │   ├── ScoreboardHeader.tsx
        │   ├── LiveStatsTab.tsx
        │   ├── CommentaryTab.tsx
        │   ├── PredictionsTab.tsx
        │   ├── LeaderboardTab.tsx
        │   ├── FanChatTab.tsx
        │   └── AskMatchTab.tsx
        └── pages/
            ├── HomePage.tsx
            ├── MatchCentrePage.tsx
            ├── AuthPage.tsx
            ├── ProfilePage.tsx
            └── AdminPage.tsx
```

---

## Installation Instructions

1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd krikbuzz-live
   ```
2. Install backend and frontend dependencies:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

## Environment Variable Setup

Copy `.env.example` to `backend/.env` and fill in your values:
```bash
cp .env.example backend/.env
```
Key variables (see [.env.example](file:///e:/krikbuzz-live/.env.example)):
- `DATABASE_URL`: PostgreSQL / Supabase connection string
- `JWT_SECRET`: Strong random secret (32+ chars)
- `GEMINI_API_KEY`: Google Gemini API key (backend-only; never exposed to frontend)
- `FRONTEND_URL`: Allowed CORS origin (e.g. `http://localhost:5173`)

## Database Migration and Seeding

```bash
npm run migrate
npm run seed
```

## Startup Commands

```bash
# Terminal 1 — Backend API, Simulator & WebSocket Server (port 4000)
npm run dev:backend

# Terminal 2 — Frontend Vite Dev Server (port 5173)
npm run dev:frontend
```

---

## API Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Registers a `fan` user; returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user; returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer JWT | Returns current authenticated user |
| `GET` | `/api/matches` | Public | Lists matches with computed live scoreboards |
| `GET` | `/api/matches/:id` | Public | Returns single match scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns deliveries with `seq > since` in ascending order |
| `POST` | `/api/matches/:id/predictions` | Bearer JWT | Submits over prediction `{ innings, over, bucket }` |
| `GET` | `/api/matches/:id/predictions` | Bearer JWT | Lists user's predictions & scores for match |
| `GET` | `/api/matches/:id/leaderboard` | Optional JWT | Returns ranked leaderboard & `currentUserRank` |
| `GET` | `/api/matches/:id/chat` | Public | Returns latest 50 approved chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer JWT | Sends moderated chat message (5/10s rate limit, `422` if abusive) |
| `POST` | `/api/matches/:id/ask` | Public | Grounded Match AI Q&A `{ question }` -> `{ answer }` |
| `POST` | `/api/matches/:id/simulate` | Admin JWT | Controls simulator (`start`, `pause`, `step`) |

## WebSocket Details

- **Endpoint**: `/ws?matchId=<id>&since=<seq>` (plus Socket.IO on `/socket.io`)
- **Payload**: `{ "type": "ball", "seq": 1, "matchId": "demo", "inningsNumber": 1, "overNumber": 1, "ballInOver": 1, ... }`
- **Reconnection**: Clients track `lastSeq` and reconnect with `?since=<lastSeq>`. The server replays missed deliveries from PostgreSQL in ascending order before draining buffered live events, preventing duplicates and race conditions.

---

## Testing Instructions

```bash
# Configure a separate PostgreSQL test database first.
# Set TEST_DATABASE_URL in backend/.env or the terminal environment.

npm test

# Production builds
npm run build:backend
npm run build:frontend
```

Jest sets `NODE_ENV=test` before application modules are imported. Test mode requires `TEST_DATABASE_URL` and never falls back to `DATABASE_URL`. Do not point the test variable at the production database: test setup runs migrations and seed operations against the selected database.

---

## Screenshots

- *Landing & Live Match Banner*: `docs/screenshots/home.png` (add screenshot after deployment)
- *Live Match Centre & Scoreboard*: `docs/screenshots/match-centre.png` (add screenshot after deployment)
- *Predictions, Leaderboard & Match AI*: `docs/screenshots/predictions-ai.png` (add screenshot after deployment)

---

## Render Deployment Instructions

1. Push the repository to GitHub.
2. In Supabase, open **Connect** and copy the **Session Pooler** PostgreSQL connection string. It must contain the pooler host and database credentials supplied by Supabase. Do not use `localhost`, `127.0.0.1`, or `::1`.
3. In Render, create a **Web Service** for this GitHub repository.
4. Use these commands:

```text
Build command: npm --prefix backend install && npm --prefix backend run build
Start command: npm --prefix backend start
Health check: /api/health
```

5. Configure these Render environment variables:

| Variable | Required | Value |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `DATABASE_URL` | Yes | Supabase Session Pooler PostgreSQL URL |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters |
| `FRONTEND_URL` | Yes | Exact deployed Vercel origin, for example `https://project.vercel.app` |
| `ALLOWED_ORIGINS` | Optional | Comma-separated exact frontend origins |
| `GEMINI_API_KEY` | Optional | Google Gemini API key; fallback behavior remains available when empty |
| `GEMINI_MODEL` | Optional | `gemini-2.5-flash` |
| `JWT_EXPIRES_IN` | Optional | `7d` |
| `SIMULATOR_INTERVAL_MS` | Optional | `3000` |
| `SIMULATOR_AUTO_START` | Optional | `true` |
| `ADMIN_EMAIL` | Optional | Production admin email |
| `ADMIN_PASSWORD` | Optional | Production admin password; use a strong unique value |
| `ADMIN_NAME` | Optional | `Match Admin` |

Render supplies `PORT`; do not define or override it with a fixed local port.

The server runs migrations and seed operations against `DATABASE_URL` before listening. In production, missing `DATABASE_URL` or a localhost URL produces a clear startup error. Database URLs and credentials are never logged.

6. Save environment variables and redeploy. Verify:

```text
https://<your-render-service>.onrender.com/api/health
```

The response must be `{ "status": "ok" }`. Do not claim public deployment success until this endpoint and the WebSocket connection have been tested from the Vercel frontend.

Vercel frontend variables:

```text
VITE_API_BASE_URL=https://<your-render-service>.onrender.com
VITE_WS_URL=wss://<your-render-service>.onrender.com
```

Vercel project settings for the frontend-only deployment:

```text
Root Directory: frontend
Framework Preset: Vite
Install Command: npm install
Build Command: npm run build
Output Directory: dist
Node.js Version: 22
```

Do not set Render/backend variables in Vercel. The repository also includes root `vercel.json` and `frontend/vercel.json` as fallback deployment configuration. No public Render or Vercel URL should be invented or committed.

---

## Testing

| Variable | Required | Value |
| --- | --- | --- |
| `NODE_ENV` | Yes | `test` |
| `DATABASE_URL` | Yes | PostgreSQL URL for testing (e.g. `postgres://user:pass@host:port/dbname`) |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters |
| `FRONTEND_URL` | Yes | Exact deployed Vercel origin, for example `https://project.vercel.app` |
| `ALLOWED_ORIGINS` | Optional | Comma-separated exact frontend origins |
| `GEMINI_API_KEY` | Optional | Google Gemini API key; fallback behavior remains available when empty |
| `GEMINI_MODEL` | Optional | `gemini-2.5-flash` |
| `JWT_EXPIRES_IN` | Optional | `7d` |
| `SIMULATOR_INTERVAL_MS` | Optional | `3000` |
| `SIMULATOR_AUTO_START` | Optional | `true` |
| `ADMIN_EMAIL` | Optional | Production admin email |
| `ADMIN_PASSWORD` | Optional | Production admin password; use a strong unique value |
| `ADMIN_NAME` | Optional | `Match Admin` |

Test-specific variables:

| Variable | Required | Value |
| --- | --- | --- |
| `TEST_DATABASE_URL` | Test only | Required dedicated PostgreSQL test database URL; replaces `DATABASE_URL` completely when `NODE_ENV=test` |
