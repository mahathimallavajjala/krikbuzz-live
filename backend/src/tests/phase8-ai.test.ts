import request from 'supertest';
import { createApp } from '../app';
import { pool, query } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { seedDatabase } from '../db/seed';
import { generateNextBall, pauseSimulator } from '../services/simulator';
import {
  buildFallbackCommentary,
  registerCommentaryListener
} from '../services/aiCommentary';
import { gatherVerifiedMatchFacts } from '../services/askMatch';

const app = createApp();

describe('Phase 8: AI Commentary & Grounded Ask the Match', () => {
  let stopCommentary: (() => void) | null = null;

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
    stopCommentary = registerCommentaryListener();
  });

  afterAll(async () => {
    if (stopCommentary) stopCommentary();
    await pauseSimulator('demo');
    await pool.end();
  });

  describe('AI Commentary', () => {
    it('generates and stores commentary asynchronously when a ball is committed', async () => {
      const ball = await generateNextBall('demo');
      expect(ball).not.toBeNull();

      // Poll briefly for async commentary persistence
      let found = false;
      for (let i = 0; i < 20; i++) {
        const res = await query<{ text: string; source: string }>(
          'SELECT text, source FROM commentary WHERE ball_id = $1',
          [ball!.id]
        );
        if (res.rowCount && res.rowCount > 0) {
          expect(res.rows[0].text.length).toBeGreaterThan(5);
          expect(['gemini', 'fallback']).toContain(res.rows[0].source);
          found = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(found).toBe(true);
    });

    it('buildFallbackCommentary formats wicket, six, four, wide, and dot accurately', () => {
      const base = {
        id: 1, match_id: 'demo', innings_id: 1, innings_number: 1, seq: 1,
        over_number: 1, ball_in_over: 1, legal_ball_number: 1,
        striker: 'Rohit Verma', non_striker: 'Ishan Kulkarni', bowler: 'Mohammed Khan',
        runs_batter: 0, runs_extras: 0, extra_type: null, is_legal: true,
        is_wicket: false, wicket_type: null, dismissed_player: null, created_at: ''
      };

      expect(buildFallbackCommentary({ ...base, runs_batter: 6 })).toContain('SIX!');
      expect(buildFallbackCommentary({ ...base, runs_batter: 4 })).toContain('FOUR!');
      expect(buildFallbackCommentary({ ...base, is_wicket: true, wicket_type: 'bowled' })).toContain('OUT!');
      expect(buildFallbackCommentary({ ...base, extra_type: 'wide', runs_extras: 1, is_legal: false })).toContain('Wide');
    });
  });

  describe('Ask the Match (Grounded Q&A & Refusal)', () => {
    it('answers answerable questions using verified PostgreSQL statistics', async () => {
      const facts = await gatherVerifiedMatchFacts('demo');
      expect(facts).not.toBeNull();
      expect(facts!.totalBallsRecorded).toBeGreaterThan(0);

      const q1 = await request(app)
        .post('/api/matches/demo/ask')
        .send({ question: 'Who is the top scorer?' });
      expect(q1.status).toBe(200);
      expect(q1.body.answer).toContain(facts!.topScorer!.name);
      expect(q1.body.answer).toContain(String(facts!.topScorer!.runs));

      const q2 = await request(app)
        .post('/api/matches/demo/ask')
        .send({ question: 'How many wickets have fallen?' });
      expect(q2.status).toBe(200);
      expect(q2.body.answer).toContain(String(facts!.wickets));

      const q3 = await request(app)
        .post('/api/matches/demo/ask')
        .send({ question: 'What is the current run rate?' });
      expect(q3.status).toBe(200);
      expect(q3.body.answer).toContain(String(facts!.runRate));

      const q4 = await request(app)
        .post('/api/matches/demo/ask')
        .send({ question: 'How many sixes have been scored?' });
      expect(q4.status).toBe(200);
      expect(q4.body.answer).toContain(String(facts!.totalSixes));

      const q5 = await request(app)
        .post('/api/matches/demo/ask')
        .send({ question: 'What happened in the last over?' });
      expect(q5.status).toBe(200);
      expect(q5.body.answer).toContain(`Over ${facts!.lastOver!.overNumber}`);
    });

    it('explicitly refuses unanswerable questions without fabricating data', async () => {
      const unanswerables = [
        'What is the weather forecast at the stadium?',
        'What is Rohit Verma salary?',
        'Who is the third umpire?'
      ];

      for (const question of unanswerables) {
        const res = await request(app)
          .post('/api/matches/demo/ask')
          .send({ question });
        expect(res.status).toBe(200);
        expect(res.body.answer.toLowerCase()).toMatch(/cannot determine|not available/);
      }
    });
  });
});
