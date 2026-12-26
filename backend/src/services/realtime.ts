import http from 'http';
import { URL } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { env } from '../config/env';
import { query } from '../db/pool';
import { BallRecord, formatBallLabel } from './scoreboard';
import { simulatorEmitter } from './simulator';

export interface BallWsMessage {
  type: 'ball';
  seq: number;
  matchId: string;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  legalBallNumber: number;
  striker: string;
  nonStriker: string;
  bowler: string;
  runsBatter: number;
  runsExtras: number;
  extraType: string | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  label: string;
  commentary: string | null;
  createdAt: string;
  emittedAt: number;
}

export function toBallWsMessage(
  ball: BallRecord & { commentary?: string | null },
  emittedAt = Date.now()
): BallWsMessage {
  return {
    type: 'ball',
    seq: Number(ball.seq),
    matchId: ball.match_id,
    inningsNumber: ball.innings_number,
    overNumber: ball.over_number,
    ballInOver: ball.ball_in_over,
    legalBallNumber: ball.legal_ball_number,
    striker: ball.striker,
    nonStriker: ball.non_striker,
    bowler: ball.bowler,
    runsBatter: ball.runs_batter,
    runsExtras: ball.runs_extras,
    extraType: ball.extra_type,
    isLegal: ball.is_legal,
    isWicket: ball.is_wicket,
    wicketType: ball.wicket_type,
    dismissedPlayer: ball.dismissed_player,
    label: formatBallLabel(ball),
    commentary: ball.commentary ?? null,
    createdAt: ball.created_at,
    emittedAt
  };
}

interface ClientSession {
  matchId: string;
  lastSentSeq: number;
  replaying: boolean;
  liveBuffer: BallWsMessage[];
  send: (msg: BallWsMessage | Record<string, unknown>) => void;
  isOpen: () => boolean;
}

export class RealtimeHub {
  private wss: WebSocketServer;
  private io: SocketIOServer;
  private matchClients = new Map<string, Set<ClientSession>>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private onBallListener: (ball: BallRecord) => void;
  private onChatListener: (msg: { match_id: string; [key: string]: unknown }) => void;
  private onOverScoredListener: (ev: { matchId: string; [key: string]: unknown }) => void;
  private onCommentaryListener: (ev: { matchId: string; [key: string]: unknown }) => void;

  constructor(server: http.Server) {
    this.wss = new WebSocketServer({ noServer: true });
    this.io = new SocketIOServer(server, {
      cors: {
        origin: env.allowedOrigins,
        credentials: true
      }
    });

    // Handle HTTP upgrade for /ws?matchId=<id>&since=<seq>
    server.on('upgrade', (request, socket, head) => {
      try {
        const parsedUrl = new URL(request.url || '/', 'http://localhost');
        if (parsedUrl.pathname !== '/ws') {
          // Let Socket.IO handle /socket.io upgrades
          return;
        }

        const matchId = parsedUrl.searchParams.get('matchId') || 'demo';
        const sinceRaw = parsedUrl.searchParams.get('since');
        const since = sinceRaw !== null ? Math.max(0, Number(sinceRaw) || 0) : 0;

        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.handleWsConnection(ws, matchId, since);
        });
      } catch {
        socket.destroy();
      }
    });

    // Handle Socket.IO connections with same replay + dedup gate
    this.io.on('connection', (socket: Socket) => {
      const matchId = String(socket.handshake.query.matchId || 'demo');
      const sinceRaw = socket.handshake.query.since;
      const since = sinceRaw !== undefined ? Math.max(0, Number(sinceRaw) || 0) : 0;
      this.handleSocketIOConnection(socket, matchId, since);
    });

    // Heartbeat for raw WebSockets
    this.heartbeatTimer = setInterval(() => {
      this.wss.clients.forEach((client) => {
        const ext = client as WebSocket & { isAlive?: boolean };
        if (ext.isAlive === false) {
          ext.terminate();
          return;
        }
        ext.isAlive = false;
        ext.ping();
      });
    }, 30000);

    // Subscribe to committed balls, chat, and leaderboard updates from simulator
    this.onBallListener = (ball: BallRecord) => {
      this.broadcastBall(ball);
    };
    this.onChatListener = (msg) => {
      this.broadcastEvent(msg.match_id, 'chat', { message: msg });
    };
    this.onOverScoredListener = (ev) => {
      this.broadcastEvent(ev.matchId, 'leaderboard_update', ev);
    };
    this.onCommentaryListener = (ev) => {
      this.broadcastEvent(ev.matchId, 'commentary', ev);
    };
    simulatorEmitter.on('ball', this.onBallListener);
    simulatorEmitter.on('chat', this.onChatListener);
    simulatorEmitter.on('over_scored', this.onOverScoredListener);
    simulatorEmitter.on('commentary', this.onCommentaryListener);
  }

  private registerSession(session: ClientSession): void {
    let set = this.matchClients.get(session.matchId);
    if (!set) {
      set = new Set();
      this.matchClients.set(session.matchId, set);
    }
    set.add(session);
  }

  private unregisterSession(session: ClientSession): void {
    const set = this.matchClients.get(session.matchId);
    if (set) {
      set.delete(session);
      if (set.size === 0) {
        this.matchClients.delete(session.matchId);
      }
    }
  }

  private async startReplayAndDrain(session: ClientSession, since: number): Promise<void> {
    try {
      const res = await query<BallRecord & { commentary?: string | null }>(
        `SELECT b.*, c.text AS commentary
         FROM balls b
         LEFT JOIN commentary c ON c.ball_id = b.id
         WHERE b.match_id = $1 AND b.seq > $2
         ORDER BY b.seq ASC`,
        [session.matchId, since]
      );

      if (!session.isOpen()) {
        return;
      }

      // 1. Send all missed balls from PostgreSQL in ascending seq order
      for (const row of res.rows) {
        const msg = toBallWsMessage(row);
        if (msg.seq > session.lastSentSeq && session.isOpen()) {
          session.send(msg);
          session.lastSentSeq = msg.seq;
        }
      }

      // 2. Drain any live balls that arrived while PostgreSQL query was in flight
      session.liveBuffer.sort((a, b) => a.seq - b.seq);
      for (const buffered of session.liveBuffer) {
        if (buffered.seq > session.lastSentSeq && session.isOpen()) {
          session.send(buffered);
          session.lastSentSeq = buffered.seq;
        }
      }
      session.liveBuffer = [];
      session.replaying = false;
    } catch (err) {
      console.error(`[Realtime] Replay error for match ${session.matchId}:`, err);
      session.liveBuffer = [];
      session.replaying = false;
    }
  }

  private handleWsConnection(ws: WebSocket, matchId: string, since: number): void {
    const ext = ws as WebSocket & { isAlive?: boolean };
    ext.isAlive = true;
    ws.on('pong', () => {
      ext.isAlive = true;
    });

    const session: ClientSession = {
      matchId,
      lastSentSeq: since,
      replaying: true,
      liveBuffer: [],
      send: (msg) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(msg));
        }
      },
      isOpen: () => ws.readyState === WebSocket.OPEN
    };

    // Register BEFORE querying DB so no live events are missed during replay
    this.registerSession(session);

    ws.on('close', () => {
      this.unregisterSession(session);
    });
    ws.on('error', () => {
      this.unregisterSession(session);
    });

    void this.startReplayAndDrain(session, since);
  }

  private handleSocketIOConnection(socket: Socket, matchId: string, since: number): void {
    const session: ClientSession = {
      matchId,
      lastSentSeq: since,
      replaying: true,
      liveBuffer: [],
      send: (msg) => {
        if (socket.connected) {
          socket.emit('ball', msg);
        }
      },
      isOpen: () => socket.connected
    };

    this.registerSession(session);

    socket.on('disconnect', () => {
      this.unregisterSession(session);
    });

    void this.startReplayAndDrain(session, since);
  }

  public broadcastBall(ball: BallRecord & { commentary?: string | null }): void {
    const set = this.matchClients.get(ball.match_id);
    if (!set || set.size === 0) return;

    const msg = toBallWsMessage(ball, Date.now());
    for (const session of set) {
      if (!session.isOpen()) continue;
      if (session.replaying) {
        session.liveBuffer.push(msg);
      } else if (msg.seq > session.lastSentSeq) {
        session.send(msg);
        session.lastSentSeq = msg.seq;
      }
    }
  }

  public broadcastEvent(matchId: string, eventName: string, payload: Record<string, unknown>): void {
    const set = this.matchClients.get(matchId);
    if (set) {
      for (const session of set) {
        if (session.isOpen()) {
          session.send({ type: eventName, ...payload });
        }
      }
    }
    this.io.emit(eventName, { matchId, ...payload });
  }

  public getConnectedCount(matchId?: string): number {
    if (matchId) {
      return this.matchClients.get(matchId)?.size || 0;
    }
    let total = 0;
    for (const set of this.matchClients.values()) {
      total += set.size;
    }
    return total;
  }

  public async close(): Promise<void> {
    simulatorEmitter.off('ball', this.onBallListener);
    simulatorEmitter.off('chat', this.onChatListener);
    simulatorEmitter.off('over_scored', this.onOverScoredListener);
    simulatorEmitter.off('commentary', this.onCommentaryListener);
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const client of this.wss.clients) {
      client.terminate();
    }
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
    await new Promise<void>((resolve) => this.io.close(() => resolve()));
  }
}
