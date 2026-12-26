import { useState } from 'react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { api, ApiError } from '../lib/api';

interface Props {
  matchId: string;
}

interface QaTurn {
  id: number;
  question: string;
  answer: string;
}

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'How many sixes have been scored?',
  'What happened in the last over?'
];

export function AskMatchTab({ matchId }: Props) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    setError(null);
    setLoading(true);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setTurns((prev) => [
        ...prev,
        { id: Date.now(), question: trimmed, answer: res.answer }
      ]);
      setQuestion('');
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Unable to reach Match AI'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[460px] flex-col rounded-xl border border-slate-800 bg-[#0F172A] overflow-hidden">
      <div className="border-b border-slate-800 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-[#84CC16]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">Ask the Match AI</h3>
        </div>
        <span className="text-[11px] text-slate-400">PostgreSQL Grounded</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Suggested chips */}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Suggested Questions
          </p>
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                disabled={loading}
                onClick={() => void ask(sq)}
                className="rounded-full border border-slate-700 bg-[#070D1B]/80 px-2.5 py-1 text-xs text-slate-200 hover:border-[#3B82F6] hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-[#3B82F6]"
              >
                {sq}
              </button>
            ))}
          </div>
        </div>

        {turns.length === 0 && !loading && (
          <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center">
            <Sparkles className="mx-auto h-5 w-5 text-[#3B82F6]" aria-hidden="true" />
            <p className="mt-2 text-xs text-slate-400">
              Ask any question about live match stats. Answers are verified against PostgreSQL records.
            </p>
          </div>
        )}

        {turns.map((t) => (
          <div key={t.id} className="space-y-2">
            <div className="ml-auto max-w-[85%] rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs sm:text-sm text-white">
              {t.question}
            </div>
            <div className="mr-auto max-w-[90%] rounded-xl border border-slate-800 bg-[#070D1B]/80 px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 leading-relaxed">
              {t.answer}
            </div>
          </div>
        ))}

        {loading && (
          <div
            role="status"
            aria-label="Analyzing match database"
            className="mr-auto rounded-xl border border-slate-800 bg-[#070D1B]/80 px-3.5 py-2.5 text-xs text-slate-400 animate-pulse"
          >
            Querying match statistics...
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mx-3 mb-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="border-t border-slate-800 p-3 flex gap-2"
      >
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a match statistics question
        </label>
        <input
          id="ask-match-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, top scorer, wickets..."
          className="flex-1 rounded-lg border border-slate-700 bg-[#070D1B] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Ask Match AI"
          className="inline-flex items-center justify-center rounded-lg bg-[#2563EB] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#3B82F6] disabled:opacity-50 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
