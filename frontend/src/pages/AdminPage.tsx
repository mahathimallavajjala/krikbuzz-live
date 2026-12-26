import { useEffect, useState } from 'react';
import { ShieldAlert, Play, Pause, StepForward, Activity } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { MatchScoreboard } from '../types/cricket';

export function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const [match, setMatch] = useState<MatchScoreboard | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDemo = async () => {
    try {
      const res = await api.getMatch('demo');
      setMatch(res.match);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadDemo();
      const t = window.setInterval(loadDemo, 3000);
      return () => clearInterval(t);
    }
  }, [user]);

  if (authLoading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <div className="h-44 rounded-2xl bg-[#0F172A] animate-pulse" />
      </main>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="rounded-2xl border border-rose-500/30 bg-[#0F172A] p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-400" aria-hidden="true" />
          <h1 className="mt-3 text-lg font-bold text-white">Admin Access Required</h1>
          <p className="mt-2 text-sm text-slate-400">
            This dashboard is restricted to authenticated administrators. Normal fan accounts cannot control the match simulator.
          </p>
        </div>
      </main>
    );
  }

  const handleAction = async (action: 'start' | 'pause' | 'step') => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.controlSimulator('demo', action);
      setMessage(
        action === 'step'
          ? 'Generated 1 live delivery for demo match.'
          : `Simulator ${res.simulatorRunning ? 'started' : 'paused'}.`
      );
      await loadDemo();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Simulator command failed');
    } finally {
      setBusy(false);
    }
  };

  const activeInn =
    match?.innings.find((i) => i.inningsNumber === match.currentInnings) ||
    match?.innings[0];

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Admin Simulator Control</h1>
          <p className="text-sm text-slate-400">
            Manage the independent ball-by-ball simulator for match <code className="text-[#60A5FA]">demo</code>.
          </p>
        </div>
        {match && (
          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
              match.simulatorRunning
                ? 'border-[#84CC16]/40 bg-[#84CC16]/15 text-[#84CC16]'
                : 'border-amber-400/40 bg-amber-400/15 text-amber-300'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            {match.simulatorRunning ? 'SIMULATOR RUNNING' : 'SIMULATOR PAUSED'}
          </span>
        )}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-[#0F172A] p-6 space-y-5">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction('start')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#84CC16] px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-lime-400 disabled:opacity-50 transition-colors"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Start Auto-Simulator
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction('pause')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            Pause Simulator
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAction('step')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#3B82F6] disabled:opacity-50 transition-colors"
          >
            <StepForward className="h-4 w-4" aria-hidden="true" />
            Step 1 Ball Now
          </button>
        </div>

        {message && (
          <div className="rounded-xl border border-[#84CC16]/30 bg-[#84CC16]/10 px-4 py-2.5 text-xs text-[#84CC16]">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-300">
            {error}
          </div>
        )}

        {match && activeInn && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-800 tabular-nums">
            <div className="rounded-xl bg-[#070D1B]/70 p-3">
              <span className="text-[11px] text-slate-400 block">Score</span>
              <span className="text-lg font-bold text-white">
                {activeInn.totalRuns}/{activeInn.wickets}
              </span>
            </div>
            <div className="rounded-xl bg-[#070D1B]/70 p-3">
              <span className="text-[11px] text-slate-400 block">Overs</span>
              <span className="text-lg font-bold text-white">{activeInn.overs}</span>
            </div>
            <div className="rounded-xl bg-[#070D1B]/70 p-3">
              <span className="text-[11px] text-slate-400 block">Innings</span>
              <span className="text-lg font-bold text-white">{match.currentInnings}</span>
            </div>
            <div className="rounded-xl bg-[#070D1B]/70 p-3">
              <span className="text-[11px] text-slate-400 block">Last Seq</span>
              <span className="text-lg font-bold text-[#60A5FA]">#{match.lastSeq}</span>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
