import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../db/pool';
import { requireAuth, verifyToken } from '../middleware/auth';
import { getLeaderboard, submitPrediction } from '../services/predictions';

const router = Router();

const predictionBodySchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+'])
});

router.post('/:id/predictions', requireAuth, async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const parsed = predictionBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid prediction payload'
    });
    return;
  }

  try {
    const result = await submitPrediction({
      matchId,
      userId: req.user!.id,
      innings: parsed.data.innings,
      over: parsed.data.over,
      bucket: parsed.data.bucket
    });

    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.status(201).json({ prediction: result.prediction });
  } catch (err) {
    console.error('[Predictions] Submit error:', err);
    res.status(500).json({ error: 'Failed to submit prediction' });
  }
});

router.get('/:id/predictions', requireAuth, async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  try {
    const rows = await query(
      `SELECT
         p.*,
         ps.actual_runs,
         ps.actual_bucket,
         ps.points
       FROM predictions p
       LEFT JOIN prediction_scores ps ON ps.prediction_id = p.id
       WHERE p.match_id = $1 AND p.user_id = $2
       ORDER BY p.innings_number DESC, p.over_number DESC`,
      [matchId, req.user!.id]
    );
    res.json({ predictions: rows.rows });
  } catch (err) {
    console.error('[Predictions] List error:', err);
    res.status(500).json({ error: 'Failed to load predictions' });
  }
});

router.get('/:id/leaderboard', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);

  let currentUserId: string | undefined;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      currentUserId = verifyToken(authHeader.slice(7).trim()).id;
    } catch {
      // Optional auth for leaderboard
    }
  }

  try {
    const exists = await query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (!exists.rowCount || exists.rowCount === 0) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    const data = await getLeaderboard(matchId, currentUserId);
    res.json(data);
  } catch (err) {
    console.error('[Leaderboard] Error:', err);
    res.status(500).json({ error: 'Failed to load leaderboard' });
  }
});

export default router;
