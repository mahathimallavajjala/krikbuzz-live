import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { BallItem, ChatMessage, MatchScoreboard } from '../types/cricket';
import { ScoreboardHeader } from '../components/ScoreboardHeader';
import { LiveStatsTab } from '../components/LiveStatsTab';
import { CommentaryTab } from '../components/CommentaryTab';
import { PredictionsTab } from '../components/PredictionsTab';
import { LeaderboardTab } from '../components/LeaderboardTab';
import { FanChatTab } from '../components/FanChatTab';
import { AskMatchTab } from '../components/AskMatchTab';

type MainTab = 'commentary' | 'scorecard' | 'predictions' | 'leaderboard';
type SideTab = 'chat' | 'ask';

export function MatchCentrePage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const [match, setMatch] = useState<MatchScoreboard | null>(null);
  const [balls, setBalls] = useState<BallItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mainTab, setMainTab] = useState<MainTab>('commentary');
  const [sideTab, setSideTab] = useState<SideTab>('chat');
  const [incomingChat, setIncomingChat] = useState<ChatMessage | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const refreshScoreboard = useCallback(async () => {
    try {
      const res = await api.getMatch(id);
      setMatch(res.match);
    } catch {
      // Ignore transient refresh failure
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([api.getMatch(id), api.getBalls(id, 0)])
      .then(([matchRes, ballsRes]) => {
        if (!active) return;
        setMatch(matchRes.match);
        setBalls(ballsRes.balls);
      })
      .catch(() => {
        if (active) setError('Match not found or failed to load.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const handleBall = useCallback(
    (ball: BallItem) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [...prev, ball];
      });
      void refreshScoreboard();
      setRefreshTrigger((n) => n + 1);
    },
    [refreshScoreboard]
  );

  const handleCommentary = useCallback(
    (ev: { seq: number; text: string; source: string }) => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === ev.seq ? { ...b, commentary: ev.text } : b))
      );
    },
    []
  );

  const handleChat = useCallback((msg: ChatMessage) => {
    setIncomingChat(msg);
  }, []);

  const handleLeaderboardUpdate = useCallback(() => {
    setRefreshTrigger((n) => n + 1);
  }, []);

  const { status: connectionStatus } = useMatchSocket({
    matchId: id,
    initialSeq: match?.lastSeq || 0,
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChat: handleChat,
    onLeaderboardUpdate: handleLeaderboardUpdate
  });

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
        <div className="h-52 rounded-2xl border border-slate-800 bg-[#0F172A] animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-96 rounded-2xl border border-slate-800 bg-[#0F172A] animate-pulse" />
          <div className="lg:col-span-4 h-96 rounded-2xl border border-slate-800 bg-[#0F172A] animate-pulse" />
        </div>
      </main>
    );
  }

  if (error || !match) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
          <h1 className="text-lg font-bold text-white">Unable to Load Match</h1>
          <p className="mt-2 text-sm text-rose-200">{error || 'Match not found.'}</p>
        </div>
      </main>
    );
  }

  const mainTabs: Array<{ id: MainTab; label: string }> = [
    { id: 'commentary', label: 'Commentary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'predictions', label: 'Predictions' },
    { id: 'leaderboard', label: 'Leaderboard' }
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <ScoreboardHeader match={match} connectionStatus={connectionStatus} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Match Column */}
        <div className="lg:col-span-8 space-y-4">
          <div
            role="tablist"
            aria-label="Match centre sections"
            className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A] p-1.5"
          >
            {mainTabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={mainTab === t.id}
                onClick={() => setMainTab(t.id)}
                className={`flex-1 min-w-[100px] rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6] ${
                  mainTab === t.id
                    ? 'bg-[#2563EB] text-white shadow'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div role="tabpanel">
            {mainTab === 'commentary' && <CommentaryTab balls={balls} />}
            {mainTab === 'scorecard' && <LiveStatsTab match={match} />}
            {mainTab === 'predictions' && (
              <PredictionsTab match={match} refreshTrigger={refreshTrigger} />
            )}
            {mainTab === 'leaderboard' && (
              <LeaderboardTab matchId={id} refreshTrigger={refreshTrigger} />
            )}
          </div>
        </div>

        {/* Interactive Fan Chat & AI Column */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div
            role="tablist"
            aria-label="Community and AI"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A] p-1.5"
          >
            <button
              role="tab"
              type="button"
              aria-selected={sideTab === 'chat'}
              onClick={() => setSideTab('chat')}
              className={`rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6] ${
                sideTab === 'chat'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Fan Chat
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={sideTab === 'ask'}
              onClick={() => setSideTab('ask')}
              className={`rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6] ${
                sideTab === 'ask'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              Ask Match AI
            </button>
          </div>

          {sideTab === 'chat' ? (
            <FanChatTab matchId={id} incomingMessage={incomingChat} />
          ) : (
            <AskMatchTab matchId={id} />
          )}
        </aside>
      </div>
    </main>
  );
}
