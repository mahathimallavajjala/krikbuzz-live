import { EventEmitter } from 'events';
import { PoolClient } from 'pg';
import { env } from '../config/env';
import { query, withTransaction } from '../db/pool';
import { getTeamRoster, rollRealisticOutcome } from './cricketData';
import { BallRecord } from './scoreboard';
import { lockPredictionsForOver, scoreCompletedOver } from './predictions';

export const simulatorEmitter = new EventEmitter();

const activeTimers = new Map<string, NodeJS.Timeout>();
const inFlightMatches = new Set<string>();

interface MatchRow {
  id: string;
  team_a: string;
  team_b: string;
  overs_limit: number;
  status: 'upcoming' | 'live' | 'completed';
  current_innings: number;
  simulator_running: boolean;
  last_seq: string;
}

interface InningsRow {
  id: number;
  innings_number: number;
  batting_team: string;
  bowling_team: string;
  target_runs: number | null;
  is_completed: boolean;
}

function deriveBattingBowlingState(
  battingTeam: string,
  bowlingTeam: string,
  previousBalls: BallRecord[],
  overNumber: number
): { striker: string; nonStriker: string; bowler: string } {
  const rosterBat = getTeamRoster(battingTeam).batters;
  const rosterBowl = getTeamRoster(bowlingTeam).bowlers;

  let strikerIdx = 0;
  let nonStrikerIdx = 1;
  let nextBatterIdx = 2;

  for (let i = 0; i < previousBalls.length; i++) {
    const b = previousBalls[i];
    if (b.is_wicket) {
      if (nextBatterIdx < rosterBat.length) {
        strikerIdx = nextBatterIdx;
        nextBatterIdx += 1;
      }
    } else if (b.runs_batter % 2 === 1) {
      [strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx];
    }

    // Swap ends at the end of a legal 6-ball over
    if (b.is_legal && b.legal_ball_number > 0 && b.legal_ball_number % 6 === 0) {
      [strikerIdx, nonStrikerIdx] = [nonStrikerIdx, strikerIdx];
    }
  }

  const bowler = rosterBowl[(overNumber - 1) % rosterBowl.length];

  return {
    striker: rosterBat[strikerIdx] || rosterBat[0],
    nonStriker: rosterBat[nonStrikerIdx] || rosterBat[1],
    bowler
  };
}

async function resetDemoMatchCycle(client: PoolClient, matchId: string): Promise<void> {
  // Delete current cycle balls/commentary/predictions so a fresh match begins,
  // while keeping matches.last_seq monotonic so sequence numbers never go backwards.
  await client.query('DELETE FROM commentary WHERE match_id = $1', [matchId]);
  await client.query('DELETE FROM prediction_scores WHERE match_id = $1', [matchId]);
  await client.query('DELETE FROM predictions WHERE match_id = $1', [matchId]);
  await client.query('DELETE FROM balls WHERE match_id = $1', [matchId]);
  await client.query(
    `UPDATE innings
     SET target_runs = NULL, is_completed = FALSE, updated_at = NOW()
     WHERE match_id = $1`,
    [matchId]
  );
  await client.query(
    `UPDATE matches
     SET status = 'live', current_innings = 1, result_summary = NULL, updated_at = NOW()
     WHERE id = $1`,
    [matchId]
  );
}

export async function generateNextBall(matchId = 'demo'): Promise<BallRecord | null> {
  if (inFlightMatches.has(matchId)) {
    return null;
  }
  inFlightMatches.add(matchId);

  try {
    const ball = await withTransaction(async (client) => {
      const matchRes = await client.query<MatchRow>(
        'SELECT * FROM matches WHERE id = $1 FOR UPDATE',
        [matchId]
      );
      if (!matchRes.rowCount || matchRes.rowCount === 0) {
        throw new Error(`Match ${matchId} not found`);
      }

      let match = matchRes.rows[0];
      let currentInningsNum = match.current_innings;

      const fetchInningsAndBalls = async (innNum: number) => {
        const innRes = await client.query<InningsRow>(
          'SELECT * FROM innings WHERE match_id = $1 AND innings_number = $2 FOR UPDATE',
          [matchId, innNum]
        );
        if (!innRes.rowCount || innRes.rowCount === 0) {
          throw new Error(`Innings ${innNum} not found for match ${matchId}`);
        }
        const ballsRes = await client.query<BallRecord>(
          'SELECT * FROM balls WHERE match_id = $1 AND innings_number = $2 ORDER BY seq ASC',
          [matchId, innNum]
        );
        return { innings: innRes.rows[0], balls: ballsRes.rows };
      };

      let { innings, balls } = await fetchInningsAndBalls(currentInningsNum);

      const computeTotals = (list: BallRecord[]) => {
        let runs = 0;
        let wickets = 0;
        let legalBalls = 0;
        for (const b of list) {
          runs += b.runs_batter + b.runs_extras;
          if (b.is_wicket) wickets += 1;
          if (b.is_legal) legalBalls += 1;
        }
        return { runs, wickets, legalBalls };
      };

      let totals = computeTotals(balls);
      const maxLegalBalls = match.overs_limit * 6;

      const isInningsFinished =
        totals.wickets >= 10 ||
        totals.legalBalls >= maxLegalBalls ||
        (currentInningsNum === 2 &&
          innings.target_runs !== null &&
          totals.runs >= innings.target_runs);

      if (isInningsFinished) {
        await client.query(
          'UPDATE innings SET is_completed = TRUE, updated_at = NOW() WHERE id = $1',
          [innings.id]
        );

        if (currentInningsNum === 1) {
          const target = totals.runs + 1;
          await client.query(
            'UPDATE innings SET target_runs = $1, updated_at = NOW() WHERE match_id = $2 AND innings_number = 2',
            [target, matchId]
          );
          await client.query(
            'UPDATE matches SET current_innings = 2, updated_at = NOW() WHERE id = $1',
            [matchId]
          );
          currentInningsNum = 2;
          ({ innings, balls } = await fetchInningsAndBalls(2));
          totals = computeTotals(balls);
        } else {
          // Match completed -> for demo match, loop indefinitely into a new match cycle
          if (matchId === 'demo') {
            await resetDemoMatchCycle(client, matchId);
            currentInningsNum = 1;
            ({ innings, balls } = await fetchInningsAndBalls(1));
            totals = computeTotals(balls);
          } else {
            await client.query(
              `UPDATE matches SET status = 'completed', simulator_running = FALSE, updated_at = NOW() WHERE id = $1`,
              [matchId]
            );
            return null;
          }
        }
      }

      const overNumber = Math.floor(totals.legalBalls / 6) + 1;
      const deliveriesInOver = balls.filter((b) => b.over_number === overNumber).length;
      const ballInOver = deliveriesInOver + 1;

      const { striker, nonStriker, bowler } = deriveBattingBowlingState(
        innings.batting_team,
        innings.bowling_team,
        balls,
        overNumber
      );

      const outcome = rollRealisticOutcome();
      const legalBallNumber = totals.legalBalls + (outcome.isLegal ? 1 : 0);

      // Strictly increasing sequence number across the match
      const maxExistingSeqRes = await client.query<{ max_seq: string }>(
        'SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = $1',
        [matchId]
      );
      const currentLastSeq = Math.max(
        Number(match.last_seq || 0),
        Number(maxExistingSeqRes.rows[0]?.max_seq || 0)
      );
      const nextSeq = currentLastSeq + 1;

      const inserted = await client.query<BallRecord>(
        `INSERT INTO balls (
           match_id, innings_id, innings_number, seq, over_number, ball_in_over,
           legal_ball_number, striker, non_striker, bowler,
           runs_batter, runs_extras, extra_type, is_legal, is_wicket, wicket_type, dismissed_player
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [
          matchId,
          innings.id,
          currentInningsNum,
          nextSeq,
          overNumber,
          ballInOver,
          legalBallNumber,
          striker,
          nonStriker,
          bowler,
          outcome.runsBatter,
          outcome.runsExtras,
          outcome.extraType,
          outcome.isLegal,
          outcome.isWicket,
          outcome.wicketType,
          outcome.isWicket ? striker : null
        ]
      );

      await client.query(
        `UPDATE matches SET last_seq = $1, status = 'live', updated_at = NOW() WHERE id = $2`,
        [nextSeq, matchId]
      );

      const row = inserted.rows[0];
      return {
        ...row,
        seq: Number(row.seq)
      };
    });

    if (ball) {
      // Lock predictions as soon as the first ball of an over is bowled
      if (ball.ball_in_over === 1) {
        await lockPredictionsForOver(matchId, ball.innings_number, ball.over_number).catch(
          (err) => console.error('[Simulator] Lock predictions error:', err)
        );
      }

      // Score predictions when an over completes (6th legal ball)
      if (ball.is_legal && ball.legal_ball_number > 0 && ball.legal_ball_number % 6 === 0) {
        await scoreCompletedOver(matchId, ball.innings_number, ball.over_number).catch(
          (err) => console.error('[Simulator] Score over error:', err)
        );
      }

      simulatorEmitter.emit('ball', ball);
    }
    return ball;
  } finally {
    inFlightMatches.delete(matchId);
  }
}

export async function startSimulator(matchId = 'demo'): Promise<boolean> {
  await query(
    `UPDATE matches SET simulator_running = TRUE, status = 'live', updated_at = NOW() WHERE id = $1`,
    [matchId]
  );

  if (activeTimers.has(matchId)) {
    return true;
  }

  const intervalMs = Math.min(3000, Math.max(500, env.simulatorIntervalMs));
  const timer = setInterval(() => {
    generateNextBall(matchId).catch((err) => {
      console.error(`[Simulator:${matchId}] Error generating ball:`, err);
    });
  }, intervalMs);

  activeTimers.set(matchId, timer);
  console.log(`[Simulator:${matchId}] Started (interval ${intervalMs}ms)`);
  return true;
}

export async function pauseSimulator(matchId = 'demo'): Promise<boolean> {
  const timer = activeTimers.get(matchId);
  if (timer) {
    clearInterval(timer);
    activeTimers.delete(matchId);
  }
  await query(
    'UPDATE matches SET simulator_running = FALSE, updated_at = NOW() WHERE id = $1',
    [matchId]
  );
  console.log(`[Simulator:${matchId}] Paused`);
  return false;
}

export function stopAllSimulators(): void {
  for (const [matchId, timer] of activeTimers.entries()) {
    clearInterval(timer);
    activeTimers.delete(matchId);
  }
}

export function isSimulatorRunning(matchId = 'demo'): boolean {
  return activeTimers.has(matchId);
}

export async function initDemoSimulator(): Promise<void> {
  if (!env.simulatorAutoStart) {
    return;
  }
  const res = await query<{ simulator_running: boolean }>(
    `SELECT simulator_running FROM matches WHERE id = 'demo'`
  );
  if (res.rowCount && res.rows[0].simulator_running) {
    await startSimulator('demo');
  }
}
