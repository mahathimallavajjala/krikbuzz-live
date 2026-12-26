import request from 'supertest';
import { createApp } from '../app';
import { pool, query } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { seedDatabase } from '../db/seed';
import {
  calculatePredictionPoints,
  getBucketForRuns,
  scoreCompletedOver
} from '../services/predictions';

const app = createApp();

describe('Phase 6 & 7: Predictions, Leaderboard, Fan Chat & Moderation', () => {
  let user1Token = '';
  let user1Id = '';
  let user2Token = '';
  const email1 = `pred1_${Date.now()}@test.krikbuzz.live`;
  const email2 = `pred2_${Date.now()}@test.krikbuzz.live`;

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();

    const r1 = await request(app).post('/api/auth/signup').send({
      email: email1,
      password: 'Password123!',
      name: 'Predictor One'
    });
    user1Token = r1.body.token;
    user1Id = r1.body.user.id;

    const r2 = await request(app).post('/api/auth/signup').send({
      email: email2,
      password: 'Password123!',
      name: 'Predictor Two'
    });
    user2Token = r2.body.token;
  });

  afterAll(async () => {
    await query('DELETE FROM users WHERE email IN ($1, $2)', [email1, email2]);
    await pool.end();
  });

  describe('Predictions & Scoring Edge Cases', () => {
    it('calculatePredictionPoints awards 10 (exact), 3 (adjacent), 0 (opposite)', () => {
      expect(getBucketForRuns(0)).toBe('0-5');
      expect(getBucketForRuns(5)).toBe('0-5');
      expect(getBucketForRuns(6)).toBe('6-10');
      expect(getBucketForRuns(10)).toBe('6-10');
      expect(getBucketForRuns(11)).toBe('11+');

      expect(calculatePredictionPoints('0-5', '0-5')).toBe(10);
      expect(calculatePredictionPoints('0-5', '6-10')).toBe(3);
      expect(calculatePredictionPoints('6-10', '11+')).toBe(3);
      expect(calculatePredictionPoints('0-5', '11+')).toBe(0);
      expect(calculatePredictionPoints('11+', '0-5')).toBe(0);
    });

    it('rejects unauthenticated prediction with 401 and rejects prediction for an already-started over with 409', async () => {
      const unauth = await request(app)
        .post('/api/matches/demo/predictions')
        .send({ innings: 1, over: 19, bucket: '6-10' });
      expect(unauth.status).toBe(401);

      // Find an over that already has balls in demo match (or over 1 if any balls exist)
      const ballsRes = await query<{ innings_number: number; over_number: number }>(
        `SELECT innings_number, over_number FROM balls WHERE match_id = 'demo' LIMIT 1`
      );
      if (ballsRes.rowCount && ballsRes.rowCount > 0) {
        const { innings_number, over_number } = ballsRes.rows[0];
        const lockedRes = await request(app)
          .post('/api/matches/demo/predictions')
          .set('Authorization', `Bearer ${user1Token}`)
          .send({ innings: innings_number, over: over_number, bucket: '6-10' });
        expect(lockedRes.status).toBe(409);
      }
    });

    it('prevents duplicate submissions under simultaneous concurrent requests (race-condition test)', async () => {
      const matchRes = await query<{ current_innings: number }>(
        `SELECT current_innings FROM matches WHERE id = 'demo'`
      );
      const currentInnings = matchRes.rows[0].current_innings;
      const futureOver = 18;

      // Fire 5 simultaneous prediction requests for the same over by the same user
      const responses = await Promise.all(
        Array.from({ length: 5 }, () =>
          request(app)
            .post('/api/matches/demo/predictions')
            .set('Authorization', `Bearer ${user1Token}`)
            .send({ innings: currentInnings, over: futureOver, bucket: '6-10' })
        )
      );

      const created = responses.filter((r) => r.status === 201);
      const conflicts = responses.filter((r) => r.status === 409);
      expect(created.length).toBe(1);
      expect(conflicts.length).toBe(4);
    });

    it('prevents double scoring and updates leaderboard accurately', async () => {
      const matchRes = await query<{ current_innings: number }>(
        `SELECT current_innings FROM matches WHERE id = 'demo'`
      );
      const currentInnings = matchRes.rows[0].current_innings;
      const testOver = 19;

      // Submit predictions for user1 and user2 for over 19
      await request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ innings: currentInnings, over: testOver, bucket: '0-5' });

      await request(app)
        .post('/api/matches/demo/predictions')
        .set('Authorization', `Bearer ${user2Token}`)
        .send({ innings: currentInnings, over: testOver, bucket: '6-10' });

      // Score over 19 (no balls bowled in over 19 => 0 runs => bucket '0-5')
      const firstScoreCount = await scoreCompletedOver('demo', currentInnings, testOver);
      expect(firstScoreCount).toBe(2);

      // Attempt double scoring
      const secondScoreCount = await scoreCompletedOver('demo', currentInnings, testOver);
      expect(secondScoreCount).toBe(0);

      const lbRes = await request(app)
        .get('/api/matches/demo/leaderboard')
        .set('Authorization', `Bearer ${user1Token}`);
      expect(lbRes.status).toBe(200);

      const u1 = lbRes.body.leaderboard.find((e: { userId: string }) => e.userId === user1Id);
      expect(u1).toBeDefined();
      expect(u1.points).toBe(10);
      expect(u1.correctPredictions).toBe(1);
    });
  });

  describe('Fan Chat, Moderation & Rate-Limit Bypass Prevention', () => {
    it('rejects abusive messages with HTTP 422 and does not persist them', async () => {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ text: 'You are a fucking idiot' });

      expect(res.status).toBe(422);
      expect(res.body.error).toMatch(/moderation/i);

      const check = await query(
        `SELECT * FROM chat_messages WHERE user_id = $1 AND text ILIKE '%fucking%'`,
        [user1Id]
      );
      expect(check.rowCount).toBe(0);
    });

    it('blocks concurrent burst rate-limit bypass attempts (max 5 messages per 10 seconds)', async () => {
      // Fire 8 simultaneous valid chat requests from user2
      const responses = await Promise.all(
        Array.from({ length: 8 }, (_, idx) =>
          request(app)
            .post('/api/matches/demo/chat')
            .set('Authorization', `Bearer ${user2Token}`)
            .send({ text: `Great shot #${idx + 1}!` })
        )
      );

      const succeeded = responses.filter((r) => r.status === 201);
      const rateLimited = responses.filter((r) => r.status === 429);

      expect(succeeded.length).toBe(5);
      expect(rateLimited.length).toBe(3);
    });
  });
});
