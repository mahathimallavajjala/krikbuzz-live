import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, CheckCircle2, Target, AlertCircle } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  MatchScoreboard,
  PredictionBucket,
  PredictionRecord
} from '../types/cricket';

interface Props {
  match: MatchScoreboard;
  refreshTrigger: number;
}

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 Runs', hint: 'Tight over / wicket' },
  { value: '6-10', label: '6–10 Runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting over' }
];

export function PredictionsTab({ match, refreshTrigger }: Props) {
  const { user } = useAuth();
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const activeInnings =
    match.innings.find((i) => i.inningsNumber === match.currentInnings) ||
    match.innings[0];

  const completedOvers = activeInnings
    ? Math.floor(activeInnings.legalBalls / 6)
    : 0;
  const currentOverInProgress = completedOvers + 1;
  const nextPredictableOver = Math.min(match.oversLimit, currentOverInProgress + 1);

  const loadPredictions = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.getMyPredictions(match.matchId);
      setPredictions(res.predictions);
    } catch {
      // Ignore silent refresh errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPredictions();
  }, [user, match.matchId, refreshTrigger]);

  const existingForNextOver = predictions.find(
    (p) =>
      p.innings_number === match.currentInnings &&
      p.over_number === nextPredictableOver
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      await api.submitPrediction(match.matchId, {
        innings: match.currentInnings,
        over: nextPredictableOver,
        bucket: selectedBucket
      });
      setSuccess(
        `Prediction locked in for Innings ${match.currentInnings}, Over ${nextPredictableOver}: ${selectedBucket} runs.`
      );
      await loadPredictions();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to submit prediction'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-8 text-center">
        <Target className="mx-auto h-8 w-8 text-[#3B82F6]" aria-hidden="true" />
        <h3 className="mt-3 text-base font-bold text-white">Predict & Win Points</h3>
        <p className="mt-1 text-sm text-slate-400">
          Log in or create a free fan account to predict runs for upcoming overs and climb the live leaderboard.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link
            to="/auth?mode=login"
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Log in
          </Link>
          <Link
            to="/auth?mode=signup"
            className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3B82F6]"
          >
            Sign up
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Prediction Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-800 bg-[#0F172A] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">
              Predict Over {nextPredictableOver} (Innings {match.currentInnings})
            </h3>
            <p className="text-xs text-slate-400">
              Exact = +10 pts • Adjacent = +3 pts • Automatically locks when Over{' '}
              {nextPredictableOver} begins
            </p>
          </div>
          {existingForNextOver ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#84CC16]/30 bg-[#84CC16]/10 px-3 py-1 text-xs font-semibold text-[#84CC16]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Submitted ({existingForNextOver.bucket})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3B82F6]/30 bg-[#2563EB]/15 px-3 py-1 text-xs font-semibold text-[#60A5FA]">
              Open for Predictions
            </span>
          )}
        </div>

        <div
          role="radiogroup"
          aria-label={`Run bucket for over ${nextPredictableOver}`}
          className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          {BUCKETS.map((b) => {
            const active =
              (existingForNextOver ? existingForNextOver.bucket : selectedBucket) ===
              b.value;
            return (
              <button
                key={b.value}
                type="button"
                disabled={Boolean(existingForNextOver) || submitting}
                onClick={() => setSelectedBucket(b.value)}
                aria-pressed={active}
                className={`rounded-xl border p-3.5 text-left transition-all focus:outline-none focus:ring-2 focus:ring-[#3B82F6] ${
                  active
                    ? 'border-[#3B82F6] bg-[#2563EB]/20 text-white shadow-md shadow-blue-600/10'
                    : 'border-slate-800 bg-[#070D1B]/60 text-slate-300 hover:border-slate-700'
                } disabled:opacity-60 disabled:cursor-not-allowed`}
              >
                <div className="text-sm font-bold">{b.label}</div>
                <div className="mt-0.5 text-xs text-slate-400">{b.hint}</div>
              </button>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-lg border border-[#84CC16]/30 bg-[#84CC16]/10 px-3 py-2 text-xs text-[#84CC16]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </div>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={Boolean(existingForNextOver) || submitting}
            className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            {existingForNextOver
              ? 'Prediction Submitted'
              : submitting
              ? 'Submitting...'
              : `Lock Prediction for Over ${nextPredictableOver}`}
          </button>
        </div>
      </form>

      {/* Prediction History */}
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Your Predictions</h3>
          {loading && <span className="text-xs text-slate-400">Refreshing...</span>}
        </div>
        {predictions.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">
            You haven&apos;t submitted any predictions for this match yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs sm:text-sm"
              >
                <div>
                  <span className="font-semibold text-white">
                    Innings {p.innings_number} • Over {p.over_number}
                  </span>
                  <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                    Pick: {p.bucket}
                  </span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  {p.points !== null ? (
                    <>
                      <span className="text-slate-400">
                        Actual: {p.actual_runs} ({p.actual_bucket})
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          p.points === 10
                            ? 'bg-[#84CC16]/20 text-[#84CC16]'
                            : p.points === 3
                            ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        +{p.points} pts
                      </span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      {p.locked && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {p.locked ? 'Locked (In Progress)' : 'Pending Over'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
