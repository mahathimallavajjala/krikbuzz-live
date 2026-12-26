import { MatchScoreboard } from '../types/cricket';

interface Props {
  match: MatchScoreboard;
}

export function LiveStatsTab({ match }: Props) {
  const activeInnings =
    match.innings.find((i) => i.inningsNumber === match.currentInnings) ||
    match.innings[0];

  if (!activeInnings || (activeInnings.batsmen.length === 0 && activeInnings.bowlers.length === 0)) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] p-8 text-center">
        <p className="text-sm font-medium text-slate-300">No deliveries recorded yet in this innings.</p>
        <p className="mt-1 text-xs text-slate-500">
          Batting and bowling figures will populate automatically as balls arrive.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Batting Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-3 flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">
            {activeInnings.battingTeam} — Batting
          </h3>
          <span className="text-xs text-slate-400 tabular-nums">
            Extras: {activeInnings.extras.total} (wd {activeInnings.extras.wides}, nb{' '}
            {activeInnings.extras.noballs})
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#070D1B]/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Batter</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">B</th>
                <th className="px-3 py-2.5 text-right">4s</th>
                <th className="px-3 py-2.5 text-right">6s</th>
                <th className="px-4 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {activeInnings.batsmen.map((b) => {
                const isStriker = b.name === match.currentStriker && !b.isOut;
                const isAtCrease =
                  (b.name === match.currentStriker || b.name === match.currentNonStriker) &&
                  !b.isOut;
                return (
                  <tr key={b.name} className={isAtCrease ? 'bg-[#2563EB]/5' : ''}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-white">
                        {b.name}
                        {isStriker && <span className="ml-1 text-[#84CC16]">*</span>}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {b.isOut ? b.dismissal : 'not out'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-white">{b.runs}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{b.balls}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{b.fours}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right text-slate-300">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-3">
          <h3 className="text-sm font-bold text-white">
            {activeInnings.bowlingTeam} — Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#070D1B]/60 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Bowler</th>
                <th className="px-3 py-2.5 text-right">O</th>
                <th className="px-3 py-2.5 text-right">R</th>
                <th className="px-3 py-2.5 text-right">W</th>
                <th className="px-4 py-2.5 text-right">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 tabular-nums">
              {activeInnings.bowlers.map((bw) => (
                <tr
                  key={bw.name}
                  className={bw.name === match.currentBowler ? 'bg-[#2563EB]/5' : ''}
                >
                  <td className="px-4 py-2.5 font-semibold text-white">
                    {bw.name}
                    {bw.name === match.currentBowler && (
                      <span className="ml-2 rounded bg-[#3B82F6]/20 px-1.5 py-0.5 text-[10px] text-[#60A5FA]">
                        Bowling
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{bw.overs}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{bw.runs}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#84CC16]">
                    {bw.wickets}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-300">
                    {bw.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
