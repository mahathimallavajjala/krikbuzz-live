import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool';
import { requireAuth } from '../middleware/auth';
import { moderateChatMessage } from '../services/moderation';
import { simulatorEmitter } from '../services/simulator';

const router = Router();

const chatBodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(300, 'Message cannot exceed 300 characters')
});

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_SEC = 10;

router.get('/:id/chat', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  try {
    const rows = await query<{
      id: number;
      match_id: string;
      user_id: string;
      username: string;
      text: string;
      created_at: string;
    }>(
      `SELECT id, match_id, user_id, username, text, created_at
       FROM chat_messages
       WHERE match_id = $1 AND moderation_status = 'approved'
       ORDER BY created_at DESC, id DESC
       LIMIT 50`,
      [matchId]
    );
    res.json({ messages: rows.rows.reverse() });
  } catch (err) {
    console.error('[Chat] List error:', err);
    res.status(500).json({ error: 'Failed to load chat messages' });
  }
});

router.post('/:id/chat', requireAuth, async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const parsed = chatBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid chat message'
    });
    return;
  }

  const text = parsed.data.text;
  const user = req.user!;

  try {
    const matchRes = await query('SELECT id FROM matches WHERE id = $1', [matchId]);
    if (!matchRes.rowCount || matchRes.rowCount === 0) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }

    // 1. AI + local moderation BEFORE rate-limit/persistence or after?
    // Checking moderation first or rate limit first: checking rate limit atomically first prevents spam flooding the AI moderation API!
    const rateCheck = await withTransaction(async (client) => {
      // Advisory lock on user_id prevents concurrent burst requests from bypassing the 5/10s cap
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [user.id]);

      const countRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt
         FROM chat_messages
         WHERE user_id = $1
           AND created_at > NOW() - ($2 || ' seconds')::INTERVAL`,
        [user.id, RATE_LIMIT_WINDOW_SEC]
      );
      const count = Number(countRes.rows[0]?.cnt || 0);
      if (count >= RATE_LIMIT_MAX) {
        return { allowed: false as const, count };
      }
      return { allowed: true as const, count };
    });

    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} messages per ${RATE_LIMIT_WINDOW_SEC} seconds. Please wait.`
      });
      return;
    }

    // 2. AI-assisted moderation (never passes private user info)
    const mod = await moderateChatMessage(text);
    if (!mod.allowed) {
      res.status(422).json({
        error: `Message rejected by moderation: ${mod.reason}`
      });
      return;
    }

    // 3. Re-check atomic rate limit + insert inside transaction so parallel requests cannot slip past 5
    const insertResult = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [user.id]);
      const countRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt
         FROM chat_messages
         WHERE user_id = $1
           AND created_at > NOW() - ($2 || ' seconds')::INTERVAL`,
        [user.id, RATE_LIMIT_WINDOW_SEC]
      );
      if (Number(countRes.rows[0]?.cnt || 0) >= RATE_LIMIT_MAX) {
        return { rateLimited: true as const };
      }

      const inserted = await client.query<{
        id: number;
        match_id: string;
        user_id: string;
        username: string;
        text: string;
        created_at: string;
      }>(
        `INSERT INTO chat_messages (match_id, user_id, username, text, moderation_status)
         VALUES ($1, $2, $3, $4, 'approved')
         RETURNING id, match_id, user_id, username, text, created_at`,
        [matchId, user.id, user.name, text]
      );
      return { rateLimited: false as const, message: inserted.rows[0] };
    });

    if (insertResult.rateLimited) {
      res.status(429).json({
        error: `Rate limit exceeded: maximum ${RATE_LIMIT_MAX} messages per ${RATE_LIMIT_WINDOW_SEC} seconds. Please wait.`
      });
      return;
    }

    simulatorEmitter.emit('chat', insertResult.message);
    res.status(201).json({ message: insertResult.message });
  } catch (err) {
    console.error('[Chat] Post error:', err);
    res.status(500).json({ error: 'Failed to send chat message' });
  }
});

export default router;
