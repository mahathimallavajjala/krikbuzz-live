import { useEffect, useRef, useState } from 'react';
import { BallItem, ChatMessage } from '../types/cricket';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting' | 'offline';

interface UseMatchSocketOptions {
  matchId: string;
  initialSeq: number;
  onBall: (ball: BallItem) => void;
  onCommentary?: (ev: { seq: number; text: string; source: string }) => void;
  onChat?: (msg: ChatMessage) => void;
  onLeaderboardUpdate?: () => void;
}

export function useMatchSocket({
  matchId,
  initialSeq,
  onBall,
  onCommentary,
  onChat,
  onLeaderboardUpdate
}: UseMatchSocketOptions) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const lastSeqRef = useRef<number>(initialSeq);
  const seenSeqsRef = useRef<Set<number>>(new Set());

  const callbacksRef = useRef({ onBall, onCommentary, onChat, onLeaderboardUpdate });
  callbacksRef.current = { onBall, onCommentary, onChat, onLeaderboardUpdate };

  useEffect(() => {
    if (initialSeq > lastSeqRef.current) {
      lastSeqRef.current = initialSeq;
    }
  }, [initialSeq]);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let retryAttempt = 0;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setStatus(retryAttempt === 0 ? 'connecting' : 'reconnecting');

      const configuredWsUrl = import.meta.env.VITE_WS_URL?.trim().replace(/\/$/, '');
      const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '');

      if (import.meta.env.PROD) {
        if (!configuredWsUrl && !apiBaseUrl) {
          throw new Error('Missing VITE_WS_URL or VITE_API_BASE_URL. Configure the deployed backend URL in Vercel.');
        }
        if (/^wss?:\/\/localhost|^wss?:\/\/127\.0\.0\.1|^wss?:\/\/\[?::1\]?/i.test(configuredWsUrl || '')) {
          throw new Error('Invalid VITE_WS_URL. Production must use wss:// with the deployed backend URL.');
        }
      }

      let wsUrl: string;
      if (configuredWsUrl) {
        wsUrl = `${configuredWsUrl}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      } else {
        const backendUrl = new URL(apiBaseUrl, window.location.origin);
        backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:';
        wsUrl = `${backendUrl.protocol}//${backendUrl.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      }

      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        if (unmounted) return;
        retryAttempt = 0;
        setStatus('live');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'ball') {
            const seq = Number(data.seq);
            if (!seenSeqsRef.current.has(seq)) {
              seenSeqsRef.current.add(seq);
              if (seq > lastSeqRef.current) {
                lastSeqRef.current = seq;
              }
              callbacksRef.current.onBall(data as BallItem);
            }
          } else if (data.type === 'commentary') {
            callbacksRef.current.onCommentary?.(data);
          } else if (data.type === 'chat' && data.message) {
            callbacksRef.current.onChat?.(data.message as ChatMessage);
          } else if (data.type === 'leaderboard_update') {
            callbacksRef.current.onLeaderboardUpdate?.();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus('reconnecting');
        const delay = Math.min(10000, 1000 * Math.pow(2, retryAttempt));
        retryAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.close();
        }
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
      }
      if (ws) {
        ws.close();
      }
    };
  }, [matchId]);

  return { status };
}
