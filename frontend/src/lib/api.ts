import {
  BallItem,
  ChatMessage,
  LeaderboardEntry,
  MatchScoreboard,
  PredictionBucket,
  PredictionRecord,
  User
} from '../types/cricket';

const TOKEN_KEY = 'krikbuzz_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const configuredApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');

if (import.meta.env.PROD) {
  if (!configuredApiBaseUrl) {
    throw new Error('Missing VITE_API_BASE_URL. Configure the deployed backend HTTPS URL in Vercel.');
  }
  if (/^https?:\/\/localhost|^https?:\/\/127\.0\.0\.1|^https?:\/\/\[?::1\]?/i.test(configuredApiBaseUrl)) {
    throw new Error('Invalid VITE_API_BASE_URL. Production must use the deployed backend HTTPS URL, not localhost.');
  }
}

const API_BASE_URL = configuredApiBaseUrl;

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined)
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(apiUrl(path), { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
}

export const api = {
  signup: (body: { email: string; password: string; name: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  getMatches: () => request<{ matches: MatchScoreboard[] }>('/api/matches'),

  getMatch: (id: string) => request<{ match: MatchScoreboard }>(`/api/matches/${id}`),

  getBalls: (id: string, since = 0) =>
    request<{ balls: BallItem[] }>(`/api/matches/${id}/balls?since=${since}`),

  submitPrediction: (
    id: string,
    body: { innings: number; over: number; bucket: PredictionBucket }
  ) =>
    request<{ prediction: PredictionRecord }>(`/api/matches/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),

  getMyPredictions: (id: string) =>
    request<{ predictions: PredictionRecord[] }>(`/api/matches/${id}/predictions`),

  getLeaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardEntry[]; currentUserRank: number | null }>(
      `/api/matches/${id}/leaderboard`
    ),

  getChat: (id: string) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat`),

  sendChat: (id: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text })
    }),

  askMatch: (id: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question })
    }),

  controlSimulator: (id: string, action: 'start' | 'pause' | 'step') =>
    request<{ matchId: string; simulatorRunning: boolean; action: string }>(
      `/api/matches/${id}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ action })
      }
    )
};
