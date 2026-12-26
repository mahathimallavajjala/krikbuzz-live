import request from 'supertest';
import { createApp } from '../app';
import { pool, query } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { seedDatabase } from '../db/seed';
import { computeInningsFromBalls, BallRecord } from '../services/scoreboard';
import { generateNextBall, pauseSimulator } from '../services/simulator';
import { env } from '../config/env';

const app = createApp();

describe('Phase 2 & 3: Auth, Roles, Simulator & Scoreboard', () => {
  let fanToken = '';
  let adminToken = '';
  const testFanEmail = `fan_${Date.now()}@test.krikbuzz.live`;

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
  });

  afterAll(async () => {
    await pauseSimulator('demo');
    await query('DELETE FROM users WHERE email = $1', [testFanEmail]);
    await pool.end();
  });

  describe('Authentication & Role Authorization', () => {
    it('POST /api/auth/signup creates a fan user (ignoring any client role) and returns token + user', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        email: testFanEmail,
        password: 'Password123!',
        name: 'Test Fan',
        role: 'admin' // must be ignored on server
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeTruthy();
      expect(res.body.user).toMatchObject({
        email: testFanEmail,
        name: 'Test Fan',
        role: 'fan'
      });
      expect(res.body.user.password_hash).toBeUndefined();
      fanToken = res.body.token;
    });

    it('POST /api/auth/signup rejects duplicate email with 409', async () => {
      const res = await request(app).post('/api/auth/signup').send({
        email: testFanEmail,
        password: 'Password123!',
        name: 'Duplicate Fan'
      });
      expect(res.status).toBe(409);
    });

    it('POST /api/auth/login rejects invalid password with 401', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: testFanEmail,
        password: 'WrongPassword!'
      });
      expect(res.status).toBe(401);
    });

    it('POST /api/auth/login succeeds for seeded admin', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: env.adminEmail,
        password: env.adminPassword
      });
      expect(res.status).toBe(200);
      expect(res.body.user.role).toBe('admin');
      adminToken = res.body.token;
    });

    it('GET /api/auth/me enforces JWT authentication', async () => {
      const unauth = await request(app).get('/api/auth/me');
      expect(unauth.status).toBe(401);

      const auth = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${fanToken}`);
      expect(auth.status).toBe(200);
      expect(auth.body.user.email).toBe(testFanEmail);
    });

    it('POST /api/matches/demo/simulate rejects unauthenticated (401) and fan (403) requests', async () => {
      const noAuth = await request(app)
        .post('/api/matches/demo/simulate')
        .send({ action: 'step' });
      expect(noAuth.status).toBe(401);

      const fanRes = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ action: 'step' });
      expect(fanRes.status).toBe(403);
    });
  });

  describe('Cricket Simulator, Sequence Ordering & Scoreboard', () => {
    it('admin can step simulator, generating strictly increasing sequence numbers stored in PostgreSQL', async () => {
      const beforeRes = await request(app).get('/api/matches/demo/balls?since=0');
      expect(beforeRes.status).toBe(200);
      const initialCount = beforeRes.body.balls.length;
      const lastSeqBefore =
        initialCount > 0 ? beforeRes.body.balls[initialCount - 1].seq : 0;

      const step1 = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'step' });
      expect(step1.status).toBe(200);
      expect(step1.body.ball.seq).toBeGreaterThan(lastSeqBefore);

      const ball2 = await generateNextBall('demo');
      expect(ball2).not.toBeNull();
      expect(ball2!.seq).toBe(step1.body.ball.seq + 1);

      const sinceRes = await request(app).get(
        `/api/matches/demo/balls?since=${lastSeqBefore}`
      );
      expect(sinceRes.status).toBe(200);
      expect(sinceRes.body.balls.length).toBeGreaterThanOrEqual(2);
      const seqs = sinceRes.body.balls.map((b: { seq: number }) => b.seq);
      for (let i = 1; i < seqs.length; i++) {
        expect(seqs[i]).toBeGreaterThan(seqs[i - 1]);
      }
    });

    it('GET /api/matches returns matches with computed scoreboard from stored balls', async () => {
      const res = await request(app).get('/api/matches');
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.matches)).toBe(true);
      const demo = res.body.matches.find((m: { matchId: string }) => m.matchId === 'demo');
      expect(demo).toBeDefined();
      expect(demo.innings.length).toBe(2);
    });

    it('computeInningsFromBalls handles legal balls, wides, noballs, wickets, overs, and run rate accurately', () => {
      const sampleBalls: BallRecord[] = [
        {
          id: 1, match_id: 't', innings_id: 1, innings_number: 1, seq: 1,
          over_number: 1, ball_in_over: 1, legal_ball_number: 1,
          striker: 'A', non_striker: 'B', bowler: 'X',
          runs_batter: 4, runs_extras: 0, extra_type: null, is_legal: true,
          is_wicket: false, wicket_type: null, dismissed_player: null, created_at: ''
        },
        {
          id: 2, match_id: 't', innings_id: 1, innings_number: 1, seq: 2,
          over_number: 1, ball_in_over: 2, legal_ball_number: 1,
          striker: 'A', non_striker: 'B', bowler: 'X',
          runs_batter: 0, runs_extras: 1, extra_type: 'wide', is_legal: false,
          is_wicket: false, wicket_type: null, dismissed_player: null, created_at: ''
        },
        {
          id: 3, match_id: 't', innings_id: 1, innings_number: 1, seq: 3,
          over_number: 1, ball_in_over: 3, legal_ball_number: 1,
          striker: 'A', non_striker: 'B', bowler: 'X',
          runs_batter: 1, runs_extras: 1, extra_type: 'noball', is_legal: false,
          is_wicket: false, wicket_type: null, dismissed_player: null, created_at: ''
        },
        {
          id: 4, match_id: 't', innings_id: 1, innings_number: 1, seq: 4,
          over_number: 1, ball_in_over: 4, legal_ball_number: 2,
          striker: 'B', non_striker: 'A', bowler: 'X',
          runs_batter: 6, runs_extras: 0, extra_type: null, is_legal: true,
          is_wicket: false, wicket_type: null, dismissed_player: null, created_at: ''
        },
        {
          id: 5, match_id: 't', innings_id: 1, innings_number: 1, seq: 5,
          over_number: 1, ball_in_over: 5, legal_ball_number: 3,
          striker: 'B', non_striker: 'A', bowler: 'X',
          runs_batter: 0, runs_extras: 0, extra_type: null, is_legal: true,
          is_wicket: true, wicket_type: 'bowled', dismissed_player: 'B', created_at: ''
        }
      ];

      const summary = computeInningsFromBalls(1, 'Team A', 'Team B', null, false, sampleBalls, 20);
      // Total runs = 4 + 1(wd) + 2(nb+1) + 6 + 0 = 13
      expect(summary.totalRuns).toBe(13);
      expect(summary.wickets).toBe(1);
      expect(summary.legalBalls).toBe(3);
      expect(summary.overs).toBe('0.3');
      expect(summary.runRate).toBe(26);
      expect(summary.extras).toEqual({ total: 2, wides: 1, noballs: 1, byes: 0, legbyes: 0 });
    });
  });
});
