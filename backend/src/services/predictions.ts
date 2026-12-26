import { PoolClient } from 'pg';
import { query, withTransaction } from '../db/pool';
import { simulatorEmitter } from './simulator';

export type PredictionBucket = '0-5' | '6-10' | '11+';

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(
  predicted: PredictionBucket,
  actual: PredictionBucket
): number {
  if (predicted === actual) return 10;
  const order: Record<PredictionBucket, number> = {
    '0-5': 0,
    '6-10': 1,
    '11+': 2
  };
  return Math.abs(order[predicted] - order[actual]) === 1 ? 3 : 0;
}

export async function lockPredictionsForOver(
  matchId: string,
  inningsNumber: number,
  overNumber: number
): Promise<void> {
  await query(
    `UPDATE predictions
     SET locked = TRUE
     WHERE match_id = $1 AND innings_number = $2 AND over_number = $3 AND locked = FALSE`,
    [matchId, inningsNumber, overNumber]
  );
}

export async function scoreCompletedOver(
  matchId: string,
  inningsNumber: number,
  overNumber: number
): Promise<number> {
  const scoredCount = await withTransaction(async (client: PoolClient) => {
    // Lock all predictions for this over
    await client.query(
      `UPDATE predictions
       SET locked = TRUE
       WHERE match_id = $1 AND innings_number = $2 AND over_number = $3`,
      [matchId, inningsNumber, overNumber]
    );

    const runsRes = await client.query<{ total_runs: string }>(
      `SELECT COALESCE(SUM(runs_batter + runs_extras), 0) AS total_runs
       FROM balls
       WHERE match_id = $1 AND innings_number = $2 AND over_number = $3`,
      [matchId, inningsNumber, overNumber]
    );
    const actualRuns = Number(runsRes.rows[0]?.total_runs || 0);
    const actualBucket = getBucketForRuns(actualRuns);

    const predsRes = await client.query<{
      id: number;
      user_id: string;
      bucket: PredictionBucket;
    }>(
      `SELECT id, user_id, bucket
       FROM predictions
       WHERE match_id = $1 AND innings_number = $2 AND over_number = $3
       FOR UPDATE`,
      [matchId, inningsNumber, overNumber]
    );

    let inserted = 0;
    for (const pred of predsRes.rows) {
      const points = calculatePredictionPoints(pred.bucket, actualBucket);
      const res = await client.query(
        `INSERT INTO prediction_scores (
           prediction_id, match_id, user_id, innings_number, over_number,
           actual_runs, actual_bucket, points
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (prediction_id) DO NOTHING`,
        [
          pred.id,
          matchId,
          pred.user_id,
          inningsNumber,
          overNumber,
          actualRuns,
          actualBucket,
          points
        ]
      );
      if (res.rowCount && res.rowCount > 0) {
        inserted += 1;
      }
    }

    return inserted;
  });

  if (scoredCount > 0) {
    simulatorEmitter.emit('over_scored', {
      matchId,
      inningsNumber,
      overNumber,
      scoredCount
    });
  }

  return scoredCount;
}

export async function submitPrediction(params: {
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}) {
  const { matchId, userId, innings, over, bucket } = params;

  return withTransaction(async (client) => {
    const matchRes = await client.query<{
      id: string;
      overs_limit: number;
      status: string;
      current_innings: number;
    }>('SELECT id, overs_limit, status, current_innings FROM matches WHERE id = $1 FOR UPDATE', [
      matchId
    ]);

    if (!matchRes.rowCount || matchRes.rowCount === 0) {
      return { status: 404 as const, error: 'Match not found' };
    }

    const match = matchRes.rows[0];
    if (match.status === 'completed') {
      return { status: 409 as const, error: 'Match has already completed' };
    }
    if (over > match.overs_limit) {
      return {
        status: 400 as const,
        error: `Over must be between 1 and ${match.overs_limit}`
      };
    }
    if (innings < match.current_innings) {
      return {
        status: 409 as const,
        error: 'Predictions are closed for a completed innings'
      };
    }

    // Check if the first ball of this over has already been bowled
    const startedRes = await client.query(
      `SELECT 1 FROM balls
       WHERE match_id = $1 AND innings_number = $2 AND over_number = $3
       LIMIT 1`,
      [matchId, innings, over]
    );
    if (startedRes.rowCount && startedRes.rowCount > 0) {
      return {
        status: 409 as const,
        error: `Predictions for Over ${over} are locked because the over has already started`
      };
    }

    const insertRes = await client.query<{
      id: number;
      match_id: string;
      user_id: string;
      innings_number: number;
      over_number: number;
      bucket: PredictionBucket;
      locked: boolean;
      created_at: string;
    }>(
      `INSERT INTO predictions (match_id, user_id, innings_number, over_number, bucket, locked)
       VALUES ($1, $2, $3, $4, $5, FALSE)
       ON CONFLICT (match_id, user_id, innings_number, over_number) DO NOTHING
       RETURNING *`,
      [matchId, userId, innings, over, bucket]
    );

    if (!insertRes.rowCount || insertRes.rowCount === 0) {
      return {
        status: 409 as const,
        error: `You have already submitted a prediction for Innings ${innings}, Over ${over}`
      };
    }

    return { status: 201 as const, prediction: insertRes.rows[0] };
  });
}

export async function getLeaderboard(matchId: string, currentUserId?: string) {
  const res = await query<{
    user_id: string;
    username: string;
    points: string;
    correct_predictions: string;
    total_predictions: string;
  }>(
    `SELECT
       u.id AS user_id,
       u.name AS username,
       COALESCE(SUM(ps.points), 0) AS points,
       COUNT(ps.id) FILTER (WHERE ps.points = 10) AS correct_predictions,
       COUNT(p.id) AS total_predictions
     FROM users u
     INNER JOIN predictions p ON p.user_id = u.id AND p.match_id = $1
     LEFT JOIN prediction_scores ps ON ps.prediction_id = p.id
     GROUP BY u.id, u.name
     ORDER BY points DESC, correct_predictions DESC, u.name ASC`,
    [matchId]
  );

  const leaderboard = res.rows.map((row, idx) => ({
    rank: idx + 1,
    userId: row.user_id,
    username: row.username,
    points: Number(row.points),
    correctPredictions: Number(row.correct_predictions),
    totalPredictions: Number(row.total_predictions)
  }));

  const currentUserEntry = currentUserId
    ? leaderboard.find((e) => e.userId === currentUserId) || null
    : null;

  return {
    leaderboard,
    currentUserRank: currentUserEntry ? currentUserEntry.rank : null
  };
}
