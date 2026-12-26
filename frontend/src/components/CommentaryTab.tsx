import { Sparkles } from 'lucide-react';
import { BallItem } from '../types/cricket';

interface Props {
  balls: BallItem[];
}

function getBallBadge(b: BallItem): { label: string; style: string } {
  const isWicket = b.is_wicket ?? b.isWicket;
  const extra = b.extra_type ?? b.extraType;
  const runsBatter = b.runs_batter ?? b.runsBatter ?? 0;
  const runsExtras = b.runs_extras ?? b.runsExtras ?? 0;

  if (isWicket) {
    return {
      label: 'W',
      style: 'bg-rose-600/25 border-rose-500/60 text-rose-300'
    };
  }
  if (extra === 'wide') {
    return {
      label: runsExtras > 1 ? `${runsExtras}Wd` : 'Wd',
      style: 'bg-amber-500/15 border-amber-500/40 text-amber-300'
    };
  }
  if (extra === 'noball') {
    return {
      label: runsBatter > 0 ? `${runsBatter}Nb` : 'Nb',
      style: 'bg-amber-500/15 border-amber-500/40 text-amber-300'
    };
  }
  if (runsBatter === 6) {
    return {
      label: '6',
      style: 'bg-[#84CC16]/20 border-[#84CC16]/60 text-[#84CC16]'
    };
  }
  if (runsBatter === 4) {
    return {
      label: '4',
      style: 'bg-[#2563EB]/25 border-[#3B82F6]/60 text-blue-300'
    };
  }
  return {
    label: String(runsBatter),
    style: 'bg-slate-800 border-slate-700 text-slate-200'
  };
}

export function CommentaryTab({ balls }: Props) {
  if (balls.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No ball-by-ball commentary yet.</p>
        <p className="mt-1 text-xs text-slate-500">
          Live deliveries and AI commentary will stream here automatically.
        </p>
      </div>
    );
  }

  const ordered = [...balls].sort((a, b) => b.seq - a.seq).slice(0, 60);

  return (
    <div className="space-y-2.5" aria-live="polite" aria-label="Ball by ball commentary">
      {ordered.map((b) => {
        const over = b.over_number ?? b.overNumber ?? 1;
        const ballNum = b.ball_in_over ?? b.ballInOver ?? 1;
        const badge = getBallBadge(b);

        return (
          <article
            key={b.seq}
            className="flex items-start gap-3.5 rounded-xl border border-slate-800/90 bg-[#0F172A] p-3.5 transition-colors hover:border-slate-700"
          >
            <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-full border text-xs font-bold tabular-nums ${badge.style}`}
              >
                {badge.label}
              </span>
              <span className="text-[11px] font-medium text-slate-400 tabular-nums">
                {over - 1}.{ballNum}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-300">
                  {b.bowler} to {b.striker}
                </p>
                <span className="text-[10px] text-slate-500 tabular-nums">seq #{b.seq}</span>
              </div>

              {b.commentary ? (
                <p className="mt-1 text-sm text-slate-100 leading-relaxed flex items-start gap-1.5">
                  <Sparkles
                    className="h-3.5 w-3.5 text-[#3B82F6] shrink-0 mt-1"
                    aria-hidden="true"
                  />
                  <span>{b.commentary}</span>
                </p>
              ) : (
                <p className="mt-1 text-xs italic text-slate-400">
                  Generating AI commentary...
                </p>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}
