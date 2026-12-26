import { Wifi, WifiOff, RefreshCw, MapPin } from 'lucide-react';
import { MatchScoreboard } from '../types/cricket';
import { ConnectionStatus } from '../hooks/useMatchSocket';

interface Props {
  match: MatchScoreboard;
  connectionStatus: ConnectionStatus;
}

export function ScoreboardHeader({ match, connectionStatus }: Props) {
  const activeInnings =
    match.innings.find((i) => i.inningsNumber === match.currentInnings) ||
    match.innings[0];
  const firstInnings = match.innings.find((i) => i.inningsNumber === 1);

  const statusBadge = {
    live: {
      label: 'LIVE',
      dot: 'bg-[#84CC16] animate-pulse',
      text: 'text-[#84CC16]',
      border: 'border-[#84CC16]/30 bg-[#84CC16]/10',
      icon: Wifi
    },
    connecting: {
      label: 'CONNECTING',
      dot: 'bg-[#3B82F6] animate-pulse',
      text: 'text-[#3B82F6]',
      border: 'border-[#3B82F6]/30 bg-[#3B82F6]/10',
      icon: RefreshCw
    },
    reconnecting: {
      label: 'RECONNECTING',
      dot: 'bg-amber-400 animate-pulse',
      text: 'text-amber-400',
      border: 'border-amber-400/30 bg-amber-400/10',
      icon: RefreshCw
    },
    offline: {
      label: 'OFFLINE',
      dot: 'bg-rose-500',
      text: 'text-rose-400',
      border: 'border-rose-500/30 bg-rose-500/10',
      icon: WifiOff
    }
  }[connectionStatus];

  const StatusIcon = statusBadge.icon;

  return (
    <section
      aria-label="Live cricket scoreboard"
      className="rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0F172A] via-[#0B1324] to-[#081020] p-5 sm:p-6 shadow-2xl"
    >
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <span className="rounded bg-[#2563EB]/20 px-2 py-0.5 text-[11px] font-semibold text-[#60A5FA]">
              {match.format}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {match.venue}
            </span>
          </div>
          <h1 className="mt-1 text-lg sm:text-xl font-bold text-white tracking-tight">
            {match.title}
          </h1>
        </div>

        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide ${statusBadge.border} ${statusBadge.text}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} aria-hidden="true" />
          <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{statusBadge.label}</span>
          <span className="text-slate-400 font-normal tabular-nums">#{match.lastSeq}</span>
        </div>
      </div>

      {/* Main Score Grid */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-4">
          {/* Active Batting Team */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1E40AF] text-sm font-extrabold text-white shadow-lg shadow-blue-600/20">
                {activeInnings?.battingTeam === match.teamA
                  ? match.teamAShort
                  : match.teamBShort}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base sm:text-lg font-bold text-white">
                    {activeInnings?.battingTeam || match.teamA}
                  </span>
                  <span className="rounded bg-[#84CC16]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#84CC16]">
                    Batting
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Innings {match.currentInnings} of 2
                  {activeInnings?.targetRuns ? ` • Target ${activeInnings.targetRuns}` : ''}
                </p>
              </div>
            </div>

            <div className="text-right tabular-nums">
              <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                {activeInnings?.totalRuns ?? 0}/{activeInnings?.wickets ?? 0}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-300">
                ({activeInnings?.overs ?? '0.0'} / {match.oversLimit} ov)
              </div>
            </div>
          </div>

          {/* 1st Innings Summary if in 2nd innings */}
          {match.currentInnings === 2 && firstInnings && (
            <div className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#070D1B]/60 px-4 py-2.5 text-sm">
              <span className="font-medium text-slate-300">
                {firstInnings.battingTeam} (1st Inn)
              </span>
              <span className="font-bold text-slate-200 tabular-nums">
                {firstInnings.totalRuns}/{firstInnings.wickets} ({firstInnings.overs} ov)
              </span>
            </div>
          )}

          {/* Run Rate & Target Strip */}
          <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            <div className="rounded-lg border border-slate-800 bg-[#070D1B]/70 px-3 py-1.5 tabular-nums">
              <span className="text-slate-400">CRR </span>
              <span className="font-bold text-white">
                {activeInnings?.runRate.toFixed(2) ?? '0.00'}
              </span>
            </div>
            {activeInnings?.requiredRunRate !== null &&
              activeInnings?.requiredRunRate !== undefined && (
                <div className="rounded-lg border border-[#3B82F6]/30 bg-[#2563EB]/10 px-3 py-1.5 tabular-nums">
                  <span className="text-blue-300">RRR </span>
                  <span className="font-bold text-white">
                    {activeInnings.requiredRunRate.toFixed(2)}
                  </span>
                </div>
              )}
            {activeInnings && (
              <div className="rounded-lg border border-slate-800 bg-[#070D1B]/70 px-3 py-1.5 tabular-nums">
                <span className="text-slate-400">Extras </span>
                <span className="font-semibold text-slate-200">
                  {activeInnings.extras.total}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Recent Balls Timeline Strip */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#070D1B]/70 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Recent Deliveries
            </span>
            <span className="text-[11px] text-slate-500">Latest on right</span>
          </div>

          {match.recentBalls.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">Waiting for first delivery...</p>
          ) : (
            <div className="flex flex-wrap gap-2" aria-label="Recent balls">
              {match.recentBalls.map((b) => {
                let chipClass =
                  'border-slate-700 bg-slate-800/90 text-slate-200';
                if (b.isWicket) {
                  chipClass = 'border-rose-500/60 bg-rose-600/25 text-rose-300 font-bold';
                } else if (b.label === '6') {
                  chipClass = 'border-[#84CC16]/60 bg-[#84CC16]/20 text-[#84CC16] font-bold';
                } else if (b.label === '4') {
                  chipClass = 'border-[#3B82F6]/60 bg-[#2563EB]/25 text-blue-300 font-bold';
                } else if (b.extraType) {
                  chipClass = 'border-amber-500/40 bg-amber-500/15 text-amber-300';
                }

                return (
                  <span
                    key={b.seq}
                    title={`Over ${b.overNumber}.${b.ballInOver}`}
                    className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border px-2 text-xs tabular-nums transition-transform ${chipClass}`}
                  >
                    {b.label}
                  </span>
                );
              })}
            </div>
          )}

          {/* Current Players */}
          <div className="mt-4 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-slate-400 block">At Crease</span>
              <span className="font-semibold text-white truncate block">
                {match.currentStriker ? `${match.currentStriker}*` : '—'}
              </span>
              <span className="text-slate-400 truncate block">
                {match.currentNonStriker || '—'}
              </span>
            </div>
            <div className="text-right">
              <span className="text-slate-400 block">Bowler</span>
              <span className="font-semibold text-[#60A5FA] truncate block">
                {match.currentBowler || '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
