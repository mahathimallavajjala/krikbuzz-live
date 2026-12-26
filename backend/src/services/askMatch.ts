import { env } from '../config/env';
import { query } from '../db/pool';
import { BallRecord, computeMatchScoreboard, formatBallLabel } from './scoreboard';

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
      console.warn('[AskMatch] Gemini unavailable; using grounded fallback:', (err as Error).message);
    }
    return null;
  }
}

export interface VerifiedMatchFacts {
  matchId: string;
  title: string;
  status: string;
  currentInnings: number;
  totalBallsRecorded: number;
  battingTeam: string;
  bowlingTeam: string;
  score: string;
  totalRuns: number;
  wickets: number;
  overs: string;
  runRate: number;
  targetRuns: number | null;
  requiredRunRate: number | null;
  totalFours: number;
  totalSixes: number;
  totalBoundaries: number;
  topScorer: { name: string; runs: number; balls: number } | null;
  topBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  currentStriker: string | null;
  currentNonStriker: string | null;
  currentBowler: string | null;
  lastOver: {
    inningsNumber: number;
    overNumber: number;
    runs: number;
    wickets: number;
    balls: string[];
  } | null;
}

export async function gatherVerifiedMatchFacts(
  matchId: string
): Promise<VerifiedMatchFacts | null> {
  const scoreboard = await computeMatchScoreboard(matchId);
  if (!scoreboard) return null;

  const ballsRes = await query<BallRecord>(
    'SELECT * FROM balls WHERE match_id = $1 ORDER BY seq ASC',
    [matchId]
  );
  const allBalls = ballsRes.rows;

  const activeInn =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInnings) ||
    scoreboard.innings[0];

  const allBatsmen = scoreboard.innings.flatMap((i) => i.batsmen);
  const allBowlers = scoreboard.innings.flatMap((i) => i.bowlers);

  const topScorerObj =
    allBatsmen.length > 0
      ? [...allBatsmen].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]
      : null;

  const topBowlerObj =
    allBowlers.length > 0
      ? [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]
      : null;

  const totalFours = allBatsmen.reduce((sum, b) => sum + b.fours, 0);
  const totalSixes = allBatsmen.reduce((sum, b) => sum + b.sixes, 0);

  let lastOver: VerifiedMatchFacts['lastOver'] = null;
  if (allBalls.length > 0) {
    const latestBall = allBalls[allBalls.length - 1];
    const innBalls = allBalls.filter(
      (b) => b.innings_number === latestBall.innings_number
    );
    const latestOverNum = latestBall.over_number;
    // Use the previous completed over if current over has started, else latestOverNum
    const targetOverNum =
      latestOverNum > 1 &&
      innBalls.filter((b) => b.over_number === latestOverNum && b.is_legal).length < 6
        ? latestOverNum - 1
        : latestOverNum;

    const overBalls = innBalls.filter((b) => b.over_number === targetOverNum);
    lastOver = {
      inningsNumber: latestBall.innings_number,
      overNumber: targetOverNum,
      runs: overBalls.reduce((s, b) => s + b.runs_batter + b.runs_extras, 0),
      wickets: overBalls.filter((b) => b.is_wicket).length,
      balls: overBalls.map((b) => formatBallLabel(b))
    };
  }

  return {
    matchId: scoreboard.matchId,
    title: scoreboard.title,
    status: scoreboard.status,
    currentInnings: scoreboard.currentInnings,
    totalBallsRecorded: allBalls.length,
    battingTeam: activeInn?.battingTeam || scoreboard.teamA,
    bowlingTeam: activeInn?.bowlingTeam || scoreboard.teamB,
    score: activeInn ? `${activeInn.totalRuns}/${activeInn.wickets}` : '0/0',
    totalRuns: activeInn?.totalRuns || 0,
    wickets: activeInn?.wickets || 0,
    overs: activeInn?.overs || '0.0',
    runRate: activeInn?.runRate || 0,
    targetRuns: activeInn?.targetRuns ?? null,
    requiredRunRate: activeInn?.requiredRunRate ?? null,
    totalFours,
    totalSixes,
    totalBoundaries: totalFours + totalSixes,
    topScorer: topScorerObj
      ? { name: topScorerObj.name, runs: topScorerObj.runs, balls: topScorerObj.balls }
      : null,
    topBowler: topBowlerObj
      ? {
          name: topBowlerObj.name,
          wickets: topBowlerObj.wickets,
          runs: topBowlerObj.runs,
          overs: topBowlerObj.overs
        }
      : null,
    currentStriker: scoreboard.currentStriker,
    currentNonStriker: scoreboard.currentNonStriker,
    currentBowler: scoreboard.currentBowler,
    lastOver
  };
}

const UNANSWERABLE_PATTERNS: RegExp[] = [
  /\b(weather|rain|temperature|humidity|wind|forecast)\b/i,
  /\b(salary|contract|net worth|age|birthday|wife|height)\b/i,
  /\b(umpire|referee|coach|owner|attendance|crowd size|ticket)\b/i,
  /\b(career|ipl history|world cup|next year|who will win|predict who wins)\b/i,
  /\b(toss|pitch report)\b/i
];

export function isUnanswerableQuestion(question: string): boolean {
  return UNANSWERABLE_PATTERNS.some((p) => p.test(question));
}

export function formatGroundedAnswer(
  question: string,
  facts: VerifiedMatchFacts
): string {
  const q = question.toLowerCase();

  if (isUnanswerableQuestion(question)) {
    return 'I cannot determine that from the available match data in the database.';
  }

  if (facts.totalBallsRecorded === 0) {
    return 'No deliveries have been bowled in this match yet, so live match statistics are not available from the database.';
  }

  if (q.includes('top scorer') || q.includes('highest scorer') || q.includes('most runs')) {
    if (!facts.topScorer) {
      return 'I cannot determine the top scorer from the available match data.';
    }
    return `The top scorer is ${facts.topScorer.name} with ${facts.topScorer.runs} runs off ${facts.topScorer.balls} balls.`;
  }

  if (q.includes('top bowler') || q.includes('most wickets') || q.includes('best bowler')) {
    if (!facts.topBowler) {
      return 'I cannot determine the leading bowler from the available match data.';
    }
    return `The leading bowler is ${facts.topBowler.name} with ${facts.topBowler.wickets} wicket(s) for ${facts.topBowler.runs} runs in ${facts.topBowler.overs} overs.`;
  }

  if (q.includes('wicket')) {
    return `${facts.wickets} wicket(s) have fallen in the current innings (${facts.battingTeam} are ${facts.score} in ${facts.overs} overs).`;
  }

  if (q.includes('run rate') || q.includes('crr') || q.includes('rrr')) {
    const req =
      facts.requiredRunRate !== null
        ? ` The required run rate is ${facts.requiredRunRate} (target: ${facts.targetRuns}).`
        : '';
    return `The current run rate is ${facts.runRate} runs per over (${facts.score} in ${facts.overs} overs).${req}`;
  }

  if (q.includes('six')) {
    return `${facts.totalSixes} six(es) have been hit so far in this match.`;
  }

  if (q.includes('four')) {
    return `${facts.totalFours} four(s) have been hit so far in this match.`;
  }

  if (q.includes('boundar')) {
    return `${facts.totalBoundaries} boundaries (${facts.totalFours} fours and ${facts.totalSixes} sixes) have been hit so far in this match.`;
  }

  if (q.includes('last over') || q.includes('previous over')) {
    if (!facts.lastOver) {
      return 'No over data is available yet in the database.';
    }
    return `In Over ${facts.lastOver.overNumber} (Innings ${facts.lastOver.inningsNumber}), ${facts.lastOver.runs} run(s) were scored and ${facts.lastOver.wickets} wicket(s) fell. Balls: ${facts.lastOver.balls.join(', ')}.`;
  }

  if (q.includes('score') || q.includes('status') || q.includes('who is batting') || q.includes('bowler')) {
    return `${facts.battingTeam} are ${facts.score} in ${facts.overs} overs (CRR: ${facts.runRate}). Striker: ${facts.currentStriker || 'N/A'}, Bowler: ${facts.currentBowler || 'N/A'}.`;
  }

  return 'I cannot determine that from the available match data in the database. Try asking about the score, top scorer, wickets, run rate, boundaries, or the last over.';
}

export async function answerMatchQuestion(
  matchId: string,
  question: string
): Promise<{ answer: string; grounded: boolean } | null> {
  const facts = await gatherVerifiedMatchFacts(matchId);
  if (!facts) return null;

  if (isUnanswerableQuestion(question) || facts.totalBallsRecorded === 0) {
    return {
      answer: formatGroundedAnswer(question, facts),
      grounded: true
    };
  }

  const client = await getGeminiClient();
  if (!client) {
    return {
      answer: formatGroundedAnswer(question, facts),
      grounded: true
    };
  }

  try {
    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `You are Krikbuzz Match AI. Answer the user's cricket question using ONLY the verified PostgreSQL match statistics below.
Rules:
1. NEVER invent player names, scores, overs, or statistics.
2. If the question cannot be answered from the verified facts below, respond ONLY with:
"I cannot determine that from the available match data in the database."
3. Keep the answer concise (1-2 sentences).

Verified Facts: ${JSON.stringify(facts)}

User Question: ${JSON.stringify(question)}`
            }
          ]
        }
      ]
    });

    const text = response.text?.trim();
    if (text) {
      return { answer: text, grounded: true };
    }
  } catch (err) {
    console.warn('[AskMatch] Gemini fallback to deterministic answer:', (err as Error).message);
  }

  return {
    answer: formatGroundedAnswer(question, facts),
    grounded: true
  };
}
