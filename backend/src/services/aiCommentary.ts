import { env } from '../config/env';
import { query } from '../db/pool';
import { BallRecord } from './scoreboard';
import { simulatorEmitter } from './simulator';

interface GeminiClient {
  models: {
    generateContent(args: unknown): Promise<{ text?: string }>;
  };
}

let geminiClient: GeminiClient | null = null;
let geminiLoadWarned = false;

async function getGeminiClient(): Promise<GeminiClient | null> {
  if (!env.geminiApiKey) return null;
  if (geminiClient) return geminiClient;

  try {
    const module = await import('@google/genai');
    geminiClient = new module.GoogleGenAI({ apiKey: env.geminiApiKey }) as GeminiClient;
    return geminiClient;
  } catch (err) {
    if (!geminiLoadWarned) {
      geminiLoadWarned = true;
      console.warn('[AI Commentary] Gemini unavailable; using fallback:', (err as Error).message);
    }
    return null;
  }
}

export function buildFallbackCommentary(ball: BallRecord): string {
  const overBall = `${ball.over_number - 1}.${ball.ball_in_over}`;
  if (ball.is_wicket) {
    return `${overBall}: OUT! ${ball.striker} is dismissed (${ball.wicket_type || 'out'}) off ${ball.bowler}!`;
  }
  if (ball.extra_type === 'wide') {
    return `${overBall}: Wide ball from ${ball.bowler} to ${ball.striker}, ${ball.runs_extras} extra run added.`;
  }
  if (ball.extra_type === 'noball') {
    return `${overBall}: No-ball from ${ball.bowler}! ${ball.striker} picks up ${ball.runs_batter} off the bat plus the extra.`;
  }
  if (ball.runs_batter === 6) {
    return `${overBall}: SIX! ${ball.striker} launches ${ball.bowler} cleanly over the ropes!`;
  }
  if (ball.runs_batter === 4) {
    return `${overBall}: FOUR! Crisp boundary by ${ball.striker} off ${ball.bowler}.`;
  }
  if (ball.runs_batter === 0) {
    return `${overBall}: Dot ball, tight line from ${ball.bowler} to ${ball.striker}.`;
  }
  return `${overBall}: ${ball.striker} works ${ball.bowler} for ${ball.runs_batter} ${ball.runs_batter === 1 ? 'run' : 'runs'}.`;
}

export async function generateCommentaryText(
  ball: BallRecord
): Promise<{ text: string; source: 'gemini' | 'fallback' }> {
  const client = await getGeminiClient();
  if (!client) {
    return { text: buildFallbackCommentary(ball), source: 'fallback' };
  }

  try {
    const structuredBall = {
      over: ball.over_number,
      ballInOver: ball.ball_in_over,
      striker: ball.striker,
      nonStriker: ball.non_striker,
      bowler: ball.bowler,
      runsBatter: ball.runs_batter,
      runsExtras: ball.runs_extras,
      extraType: ball.extra_type,
      isWicket: ball.is_wicket,
      wicketType: ball.wicket_type
    };

    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Generate ONE concise, exciting cricket commentary sentence (max 22 words) for this delivery.
Use ONLY the provided structured ball data. Do NOT invent any match score, career stats, or extra facts.

Ball data: ${JSON.stringify(structuredBall)}`
            }
          ]
        }
      ]
    });

    const text = response.text?.trim().replace(/\s+/g, ' ');
    if (text && text.length > 5) {
      return { text, source: 'gemini' };
    }
  } catch (err) {
    console.warn('[AI Commentary] Gemini fallback:', (err as Error).message);
  }

  return { text: buildFallbackCommentary(ball), source: 'fallback' };
}

export async function generateAndStoreCommentary(ball: BallRecord): Promise<void> {
  try {
    const { text, source } = await generateCommentaryText(ball);
    await query(
      `INSERT INTO commentary (ball_id, match_id, seq, text, source)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (ball_id) DO NOTHING`,
      [ball.id, ball.match_id, ball.seq, text, source]
    );

    simulatorEmitter.emit('commentary', {
      matchId: ball.match_id,
      ballId: ball.id,
      seq: Number(ball.seq),
      text,
      source
    });
  } catch (err) {
    console.error('[AI Commentary] Failed to store commentary:', err);
  }
}

export function registerCommentaryListener(): () => void {
  const handler = (ball: BallRecord) => {
    // Fire-and-forget async processing so ball broadcast is never blocked
    void generateAndStoreCommentary(ball);
  };
  simulatorEmitter.on('ball', handler);
  return () => {
    simulatorEmitter.off('ball', handler);
  };
}
