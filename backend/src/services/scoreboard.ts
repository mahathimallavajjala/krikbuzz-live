import { query } from '../db/pool';

export interface BallRecord {
  id: number;
  match_id: string;
  innings_id: number;
  innings_number: number;
  seq: number;
  over_number: number;
  ball_in_over: number;
  legal_ball_number: number;
  striker: string;
  non_striker: string;
  bowler: string;
  runs_batter: number;
  runs_extras: number;
  extra_type: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type: string | null;
  dismissed_player: string | null;
  created_at: string;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string | null;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface InningsScoreboard {
  inningsNumber: number;
  battingTeam: string;
  bowlingTeam: string;
  totalRuns: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  targetRuns: number | null;
  requiredRunRate: number | null;
  isCompleted: boolean;
  extras: {
    total: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
  };
  batsmen: BatterStat[];
  bowlers: BowlerStat[];
}

export interface MatchScoreboard {
  matchId: string;
  title: string;
  venue: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  format: string;
  oversLimit: number;
  status: 'upcoming' | 'live' | 'completed';
  currentInnings: number;
  simulatorRunning: boolean;
  resultSummary: string | null;
  lastSeq: number;
  currentStriker: string | null;
  currentNonStriker: string | null;
  currentBowler: string | null;
  recentBalls: Array<{
    seq: number;
    overNumber: number;
    ballInOver: number;
    label: string;
    isWicket: boolean;
    isBoundary: boolean;
    extraType: string | null;
  }>;
  innings: InningsScoreboard[];
}

export function formatBallLabel(ball: Pick<BallRecord, 'runs_batter' | 'runs_extras' | 'extra_type' | 'is_wicket'>): string {
  if (ball.is_wicket) return 'W';
  if (ball.extra_type === 'wide') {
    return ball.runs_extras > 1 ? `${ball.runs_extras}Wd` : 'Wd';
  }
  if (ball.extra_type === 'noball') {
    return ball.runs_batter > 0 ? `${ball.runs_batter}Nb` : 'Nb';
  }
  if (ball.extra_type === 'bye') return `${ball.runs_extras}B`;
  if (ball.extra_type === 'legbye') return `${ball.runs_extras}Lb`;
  return String(ball.runs_batter);
}

export function computeInningsFromBalls(
  inningsNumber: number,
  battingTeam: string,
  bowlingTeam: string,
  targetRuns: number | null,
  isCompleted: boolean,
  balls: BallRecord[],
  oversLimit: number
): InningsScoreboard {
  let totalRuns = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras = { total: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0 };

  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();

  const ensureBatter = (name: string): BatterStat => {
    let b = batterMap.get(name);
    if (!b) {
      b = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, isOut: false, dismissal: null };
      batterMap.set(name, b);
    }
    return b;
  };

  const ensureBowler = (name: string): BowlerStat => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0 };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    const ballTotal = ball.runs_batter + ball.runs_extras;
    totalRuns += ballTotal;
    if (ball.is_legal) legalBalls += 1;

    if (ball.runs_extras > 0) {
      extras.total += ball.runs_extras;
      if (ball.extra_type === 'wide') extras.wides += ball.runs_extras;
      else if (ball.extra_type === 'noball') extras.noballs += ball.runs_extras;
      else if (ball.extra_type === 'bye') extras.byes += ball.runs_extras;
      else if (ball.extra_type === 'legbye') extras.legbyes += ball.runs_extras;
    }

    const striker = ensureBatter(ball.striker);
    ensureBatter(ball.non_striker);

    if (ball.extra_type !== 'wide') {
      striker.balls += 1;
    }
    striker.runs += ball.runs_batter;
    if (ball.runs_batter === 4) striker.fours += 1;
    if (ball.runs_batter === 6) striker.sixes += 1;

    if (ball.is_wicket) {
      wickets += 1;
      const dismissedName = ball.dismissed_player || ball.striker;
      const dismissed = ensureBatter(dismissedName);
      dismissed.isOut = true;
      dismissed.dismissal = ball.wicket_type
        ? `${ball.wicket_type} (${ball.bowler})`
        : `out (${ball.bowler})`;
    }

    const bowler = ensureBowler(ball.bowler);
    if (ball.is_legal) bowler.legalBalls += 1;
    const bowlerConceded =
      ball.extra_type === 'bye' || ball.extra_type === 'legbye'
        ? 0
        : ballTotal;
    bowler.runs += bowlerConceded;
    if (ball.is_wicket && ball.wicket_type !== 'run out') {
      bowler.wickets += 1;
    }
  }

  for (const b of batterMap.values()) {
    b.strikeRate = b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(1)) : 0;
  }

  for (const bw of bowlerMap.values()) {
    bw.overs = `${Math.floor(bw.legalBalls / 6)}.${bw.legalBalls % 6}`;
    bw.economy = bw.legalBalls > 0 ? Number(((bw.runs * 6) / bw.legalBalls).toFixed(2)) : 0;
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
  const runRate = legalBalls > 0 ? Number(((totalRuns * 6) / legalBalls).toFixed(2)) : 0;

  let requiredRunRate: number | null = null;
  if (targetRuns !== null && !isCompleted) {
    const remainingRuns = Math.max(0, targetRuns - totalRuns);
    const remainingBalls = Math.max(0, oversLimit * 6 - legalBalls);
    requiredRunRate =
      remainingBalls > 0 ? Number(((remainingRuns * 6) / remainingBalls).toFixed(2)) : null;
  }

  return {
    inningsNumber,
    battingTeam,
    bowlingTeam,
    totalRuns,
    wickets,
    legalBalls,
    overs,
    runRate,
    targetRuns,
    requiredRunRate,
    isCompleted,
    extras,
    batsmen: Array.from(batterMap.values()),
    bowlers: Array.from(bowlerMap.values())
  };
}

export async function computeMatchScoreboard(matchId: string): Promise<MatchScoreboard | null> {
  const matchRes = await query<{
    id: string;
    title: string;
    venue: string;
    team_a: string;
    team_b: string;
    team_a_short: string;
    team_b_short: string;
    format: string;
    overs_limit: number;
    status: 'upcoming' | 'live' | 'completed';
    current_innings: number;
    simulator_running: boolean;
    result_summary: string | null;
    last_seq: string;
  }>('SELECT * FROM matches WHERE id = $1', [matchId]);

  if (!matchRes.rowCount || matchRes.rowCount === 0) {
    return null;
  }
  const match = matchRes.rows[0];

  const inningsRes = await query<{
    innings_number: number;
    batting_team: string;
    bowling_team: string;
    target_runs: number | null;
    is_completed: boolean;
  }>(
    'SELECT innings_number, batting_team, bowling_team, target_runs, is_completed FROM innings WHERE match_id = $1 ORDER BY innings_number ASC',
    [matchId]
  );

  const ballsRes = await query<BallRecord>(
    'SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC',
    [matchId]
  );

  const balls = ballsRes.rows.map((r) => ({
    ...r,
    seq: Number(r.seq)
  }));

  const inningsSummaries = inningsRes.rows.map((inn) => {
    const innBalls = balls.filter((b) => b.innings_number === inn.innings_number);
    return computeInningsFromBalls(
      inn.innings_number,
      inn.batting_team,
      inn.bowling_team,
      inn.target_runs,
      inn.is_completed,
      innBalls,
      match.overs_limit
    );
  });

  const currentBalls = balls.filter((b) => b.innings_number === match.current_innings);
  const lastBall = currentBalls[currentBalls.length - 1] || balls[balls.length - 1];

  const recentBalls = currentBalls.slice(-12).map((b) => ({
    seq: b.seq,
    overNumber: b.over_number,
    ballInOver: b.ball_in_over,
    label: formatBallLabel(b),
    isWicket: b.is_wicket,
    isBoundary: b.runs_batter === 4 || b.runs_batter === 6,
    extraType: b.extra_type
  }));

  return {
    matchId: match.id,
    title: match.title,
    venue: match.venue,
    teamA: match.team_a,
    teamB: match.team_b,
    teamAShort: match.team_a_short,
    teamBShort: match.team_b_short,
    format: match.format,
    oversLimit: match.overs_limit,
    status: match.status,
    currentInnings: match.current_innings,
    simulatorRunning: match.simulator_running,
    resultSummary: match.result_summary,
    lastSeq: Number(match.last_seq || (lastBall ? lastBall.seq : 0)),
    currentStriker: lastBall ? lastBall.striker : null,
    currentNonStriker: lastBall ? lastBall.non_striker : null,
    currentBowler: lastBall ? lastBall.bowler : null,
    recentBalls,
    innings: inningsSummaries
  };
}
