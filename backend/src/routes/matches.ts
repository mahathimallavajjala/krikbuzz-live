import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { computeMatchScoreboard, BallRecord } from '../services/scoreboard';
import {
  generateNextBall,
  isSimulatorRunning,
  pauseSimulator,
  startSimulator
} from '../services/simulator';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    const matchRows = await query<{ id: string }>(
      `SELECT id FROM matches ORDER BY
        CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END,
        start_time ASC`
    );

    const matches = await Promise.all(
      matchRows.rows.map((row) => computeMatchScoreboard(row.id))
    );

    res.json({ matches: matches.filter(Boolean) });
  } catch (err) {
    console.error('[Matches] List error:', err);
    res.status(500).json({ error: 'Failed to load matches' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  try {
    const scoreboard = await computeMatchScoreboard(matchId);
    if (!scoreboard) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({ match: scoreboard });
  } catch (err) {
    console.error('[Matches] Get match error:', err);
    res.status(500).json({ error: 'Failed to load match' });
  }
});

router.get('/:id/balls', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const sinceRaw = req.query.since;
  const since = sinceRaw !== undefined ? Number(sinceRaw) : 0;

  if (Number.isNaN(since) || since < 0) {
    res.status(400).json({ error: 'Invalid since sequence parameter' });
    return;
  }

  try {
    const matchExists = await query<{ id: string }>(
      'SELECT id FROM matches WHERE id = $1',
      [matchId]
    );
    if (!matchExists.rowCount || matchExists.rowCount === 0) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const ballsRes = await query<BallRecord & { commentary?: string | null }>(
      `SELECT b.*, c.text AS commentary
       FROM balls b
       LEFT JOIN commentary c ON c.ball_id = b.id
       WHERE b.match_id = $1 AND b.seq > $2
       ORDER BY b.seq ASC`,
      [matchId, since]
    );

    const balls = ballsRes.rows.map((b) => ({
      ...b,
      seq: Number(b.seq)
    }));

    res.json({ balls });
  } catch (err) {
    console.error('[Matches] Get balls error:', err);
    res.status(500).json({ error: 'Failed to load balls' });
  }
});

const simulateActionSchema = z.object({
  action: z.enum(['start', 'pause', 'step']).optional().default('start')
});

router.post(
  '/:id/simulate',
  requireAuth,
  requireAdmin,
  async (req: Request, res: Response) => {
    const matchId = String(req.params.id);
    const parsed = simulateActionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid action. Use start, pause, or step.' });
      return;
    }

    try {
      const matchRes = await query<{ id: string }>(
        'SELECT id FROM matches WHERE id = $1',
        [matchId]
      );
      if (!matchRes.rowCount || matchRes.rowCount === 0) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }

      const { action } = parsed.data;
      if (action === 'start') {
        await startSimulator(matchId);
        res.json({ matchId, simulatorRunning: true, action: 'start' });
        return;
      }

      if (action === 'pause') {
        await pauseSimulator(matchId);
        res.json({ matchId, simulatorRunning: false, action: 'pause' });
        return;
      }

      // action === 'step'
      const ball = await generateNextBall(matchId);
      res.json({
        matchId,
        simulatorRunning: isSimulatorRunning(matchId),
        action: 'step',
        ball
      });
    } catch (err) {
      console.error('[Matches] Simulate control error:', err);
      res.status(500).json({ error: 'Failed to control simulator' });
    }
  }
);

export default router;
