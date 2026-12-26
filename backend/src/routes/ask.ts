import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { answerMatchQuestion } from '../services/askMatch';

const router = Router();

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please enter a question')
    .max(300, 'Question cannot exceed 300 characters')
});

router.post('/:id/ask', async (req: Request, res: Response) => {
  const matchId = String(req.params.id);
  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid question'
    });
    return;
  }

  try {
    const result = await answerMatchQuestion(matchId, parsed.data.question);
    if (!result) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    res.json({ answer: result.answer });
  } catch (err) {
    console.error('[AskMatch] Error:', err);
    res.status(500).json({ error: 'Failed to answer match question' });
  }
});

export default router;
