import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, CheckCircle2, Radio, Sparkles, Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { MatchScoreboard } from '../types/cricket';

export function HomePage() {
  const [matches, setMatches] = useState<MatchScoreboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .getMatches()
        .then((res) => {
          if (active) {
            setMatches(res.matches);
            setError(null);
          }
        })
        .catch(() => {
          if (active) setError('Unable to load matches from server.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const liveMatch = matches.find((m) => m.status === 'live') || matches[0];
  const activeInn =
    liveMatch?.innings.find((i) => i.inningsNumber === liveMatch.currentInnings) ||
    liveMatch?.innings[0];

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-10">
      {/* Hero Live Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#0B1429] to-[#070D1B] p-6 sm:p-10 shadow-2xl">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#2563EB]/15 blur-3xl pointer-events-none" />
        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#84CC16]/30 bg-[#84CC16]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#84CC16]">
              <span className="h-2 w-2 rounded-full bg-[#84CC16] animate-pulse" aria-hidden="true" />
              Live Ball-by-Ball Match Centre
            </div>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
              Every Delivery. <span className="text-[#3B82F6]">Zero Delay.</span>
            </h1>
            <p className="max-w-xl text-sm sm:text-base text-slate-300 leading-relaxed">
              Watch live cricket scoreboards backed by PostgreSQL sequence replay, predict runs every over, compete on the fan leaderboard, and ask our grounded Match AI.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/match/demo"
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 hover:bg-[#3B82F6] transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
              >
                <Radio className="h-4 w-4 text-[#84CC16]" aria-hidden="true" />
                Enter Live Match Centre
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/auth?mode=signup"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0F172A] px-5 py-3 text-sm font-semibold text-slate-200 hover:border-slate-600 hover:text-white transition-colors"
              >
                Join Predictions &amp; Chat
              </Link>
            </div>
          </div>

          {/* Live Featured Score Card */}
          <div className="lg:col-span-5">
            {loading ? (
              <div className="h-48 rounded-2xl border border-slate-800 bg-slate-900/60 animate-pulse" />
            ) : liveMatch ? (
              <Link
                to={`/match/${liveMatch.matchId}`}
                className="block rounded-2xl border border-[#3B82F6]/30 bg-[#070D1B]/80 p-5 hover:border-[#3B82F6] transition-all shadow-xl"
              >
                <div className="flex items-center justify-between text-xs mb-3">
                  <span className="font-semibold text-[#60A5FA]">{liveMatch.format} • {liveMatch.venue}</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#84CC16]">
                    <span className="h-2 w-2 rounded-full bg-[#84CC16] animate-pulse" />
                    LIVE
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{liveMatch.teamA}</span>
                    <span className="text-lg font-extrabold text-white tabular-nums">
                      {activeInn && activeInn.battingTeam === liveMatch.teamA
                        ? `${activeInn.totalRuns}/${activeInn.wickets} (${activeInn.overs})`
                        : liveMatch.innings[0] && liveMatch.innings[0].totalRuns > 0
                        ? `${liveMatch.innings[0].totalRuns}/${liveMatch.innings[0].wickets}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-300">{liveMatch.teamB}</span>
                    <span className="text-lg font-extrabold text-slate-200 tabular-nums">
                      {activeInn && activeInn.battingTeam === liveMatch.teamB
                        ? `${activeInn.totalRuns}/${activeInn.wickets} (${activeInn.overs})`
                        : 'Yet to bat'}
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                  <span>CRR: {activeInn?.runRate.toFixed(2) ?? '0.00'}</span>
                  <span className="font-semibold text-[#60A5FA]">Open Match Centre →</span>
                </div>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <Radio className="h-5 w-5 text-[#84CC16]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-bold text-white">Lossless Reconnection</h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Sequence-numbered WebSocket delivery replays every missed ball from PostgreSQL on reconnect.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <Trophy className="h-5 w-5 text-[#3B82F6]" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-bold text-white">Over-by-Over Predictions</h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Pick 0–5, 6–10, or 11+ runs before the over starts. Auto-locks at first ball and updates rankings live.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-[#0F172A] p-5">
          <Sparkles className="h-5 w-5 text-amber-400" aria-hidden="true" />
          <h2 className="mt-3 text-sm font-bold text-white">Grounded Match AI</h2>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Ball-by-ball AI commentary plus a Match Q&amp;A assistant strictly grounded in PostgreSQL records.
          </p>
        </div>
      </section>

      {/* All Matches */}
      <section aria-label="Match fixtures">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white">Matches</h2>
          <span className="text-xs text-slate-400">Live, Upcoming &amp; Completed</span>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-44 rounded-2xl border border-slate-800 bg-[#0F172A] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {matches.map((m) => {
              const inn =
                m.innings.find((i) => i.inningsNumber === m.currentInnings) || m.innings[0];
              return (
                <Link
                  key={m.matchId}
                  to={`/match/${m.matchId}`}
                  className="group rounded-2xl border border-slate-800 bg-[#0F172A] p-5 hover:border-[#3B82F6]/60 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-semibold text-slate-300">
                        {m.format}
                      </span>
                      {m.status === 'live' ? (
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#84CC16]">
                          <span className="h-2 w-2 rounded-full bg-[#84CC16] animate-pulse" />
                          LIVE
                        </span>
                      ) : m.status === 'upcoming' ? (
                        <span className="inline-flex items-center gap-1 text-[#60A5FA] font-semibold">
                          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                          UPCOMING
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          COMPLETED
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 text-base font-bold text-white group-hover:text-[#60A5FA] transition-colors">
                      {m.teamA} vs {m.teamB}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-400">{m.venue}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
                    {m.status === 'live' && inn ? (
                      <span className="font-bold text-white tabular-nums">
                        {inn.battingTeam}: {inn.totalRuns}/{inn.wickets} ({inn.overs} ov)
                      </span>
                    ) : m.resultSummary ? (
                      <span className="font-medium text-emerald-300">{m.resultSummary}</span>
                    ) : (
                      <span className="text-slate-400">Scheduled T20 Fixture</span>
                    )}
                    <span className="font-semibold text-[#3B82F6]">View →</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
