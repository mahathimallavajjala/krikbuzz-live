export type UserRole = 'fan' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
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

export interface RecentBallChip {
  seq: number;
  overNumber: number;
  ballInOver: number;
  label: string;
  isWicket: boolean;
  isBoundary: boolean;
  extraType: string | null;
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
  recentBalls: RecentBallChip[];
  innings: InningsScoreboard[];
}

export interface BallItem {
  id?: number;
  seq: number;
  match_id?: string;
  matchId?: string;
  innings_number?: number;
  inningsNumber?: number;
  over_number?: number;
  overNumber?: number;
  ball_in_over?: number;
  ballInOver?: number;
  striker: string;
  non_striker?: string;
  nonStriker?: string;
  bowler: string;
  runs_batter?: number;
  runsBatter?: number;
  runs_extras?: number;
  runsExtras?: number;
  extra_type?: string | null;
  extraType?: string | null;
  is_legal?: boolean;
  isLegal?: boolean;
  is_wicket?: boolean;
  isWicket?: boolean;
  wicket_type?: string | null;
  wicketType?: string | null;
  label?: string;
  commentary?: string | null;
  created_at?: string;
  createdAt?: string;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionRecord {
  id: number;
  match_id: string;
  innings_number: number;
  over_number: number;
  bucket: PredictionBucket;
  locked: boolean;
  actual_runs: number | null;
  actual_bucket: PredictionBucket | null;
  points: number | null;
  created_at: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface ChatMessage {
  id: number;
  match_id: string;
  user_id: string;
  username: string;
  text: string;
  created_at: string;
}
