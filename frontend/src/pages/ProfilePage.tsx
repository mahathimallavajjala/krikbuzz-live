import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, User as UserIcon, Lock } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { PredictionRecord } from '../types/cricket';

export function ProfilePage() {
  const { user, loading: authLoading } = useAuth();
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [points, setPoints] = useState(0);
  const [rank, setRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    Promise.all([api.getMyPredictions('demo'), api.getLeaderboard('demo')])
      .then(([predRes, lbRes]) => {
        setPredictions(predRes.predictions);
        setRank(lbRes.currentUserRank);
        const me = lbRes.leaderboard.find((e) => e.userId === user.id);
        setPoints(me ? me.points : 0);
      })
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="h-40 rounded-2xl bg-[#0F172A] animate-pulse" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-8">
          <h1 className="text-lg font-bold text-white">Sign in Required</h1>
          <p className="mt-2 text-sm text-slate-400">
            Log in to view your profile, points, and prediction history.
          </p>
          <Link
            to="/auth?mode=login"
            className="mt-5 inline-block rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      {/* User Summary Card */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#2563EB]/20 border border-[#3B82F6]/30">
            <UserIcon className="h-7 w-7 text-[#3B82F6]" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-white">{user.name}</h1>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-300">
                {user.role}
              </span>
            </div>
            <p className="text-sm text-slate-400">{user.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <div className="rounded-xl border border-slate-800 bg-[#070D1B]/70 px-4 py-2.5 text-center">
            <span className="block text-[11px] uppercase text-slate-400">Points</span>
            <span className="text-xl font-extrabold text-[#84CC16]">{points}</span>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070D1B]/70 px-4 py-2.5 text-center">
            <span className="block text-[11px] uppercase text-slate-400">Rank</span>
            <span className="text-xl font-extrabold text-white">
              {rank !== null ? `#${rank}` : '—'}
            </span>
          </div>
        </div>
      </section>

      {/* Prediction History */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3.5 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h2 className="text-sm font-bold text-white">Demo Match Prediction History</h2>
        </div>

        {loading ? (
          <div className="p-6 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-800/60 animate-pulse" />
            ))}
          </div>
        ) : predictions.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-400">
            No predictions submitted yet.{' '}
            <Link to="/match/demo" className="text-[#60A5FA] hover:underline">
              Predict the next over →
            </Link>
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div>
                  <span className="font-semibold text-white">
                    Innings {p.innings_number} • Over {p.over_number}
                  </span>
                  <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                    {p.bucket}
                  </span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  {p.points !== null ? (
                    <>
                      <span className="text-xs text-slate-400">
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
                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                      {p.locked && <Lock className="h-3 w-3" aria-hidden="true" />}
                      {p.locked ? 'Locked' : 'Pending'}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
