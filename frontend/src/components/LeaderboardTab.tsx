import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { LeaderboardEntry } from '../types/cricket';

interface Props {
  matchId: string;
  refreshTrigger: number;
}

export function LeaderboardTab({ matchId, refreshTrigger }: Props) {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getLeaderboard(matchId)
      .then((res) => {
        if (!active) return;
        setEntries(res.leaderboard);
        setMyRank(res.currentUserRank);
        setError(null);
      })
      .catch(() => {
        if (active) setError('Failed to load leaderboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [matchId, refreshTrigger]);

  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-12 rounded-xl bg-slate-800/60 animate-pulse" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-300">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {user && myRank !== null && (
        <div className="flex items-center justify-between rounded-xl border border-[#3B82F6]/40 bg-[#2563EB]/15 px-4 py-3 text-sm">
          <span className="font-medium text-blue-200">Your Current Rank</span>
          <span className="font-extrabold text-white tabular-nums">#{myRank}</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Live Fan Leaderboard</h3>
        </div>

        {entries.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-400">
            No predictions scored yet. Submit a prediction for the next over to appear here!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#070D1B]/60 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Fan</th>
                  <th className="px-3 py-2.5 text-right">Exact</th>
                  <th className="px-4 py-2.5 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 tabular-nums">
                {entries.map((entry) => {
                  const isMe = user?.id === entry.userId;
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-[#2563EB]/15' : ''}
                    >
                      <td className="px-4 py-3 font-bold text-slate-200">
                        #{entry.rank}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">
                        {entry.username}
                        {isMe && (
                          <span className="ml-2 rounded bg-[#3B82F6]/30 px-1.5 py-0.5 text-[10px] text-blue-200">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-300">
                        {entry.correctPredictions}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-[#84CC16]">
                        {entry.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
