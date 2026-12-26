import http from 'http';
import WebSocket from 'ws';
import { createApp } from '../app';
import { pool, query } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { seedDatabase } from '../db/seed';
import { RealtimeHub, BallWsMessage } from '../services/realtime';
import { generateNextBall, pauseSimulator } from '../services/simulator';

function connectWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function collectMessages(
  ws: WebSocket,
  expectedCount: number,
  timeoutMs = 5000
): Promise<Array<{ msg: BallWsMessage; receivedAt: number }>> {
  return new Promise((resolve, reject) => {
    const items: Array<{ msg: BallWsMessage; receivedAt: number }> = [];
    const timer = setTimeout(() => {
      reject(
        new Error(
          `Timed out waiting for ${expectedCount} messages (received ${items.length})`
        )
      );
    }, timeoutMs);

    ws.on('message', (raw) => {
      const receivedAt = Date.now();
      const parsed = JSON.parse(raw.toString()) as BallWsMessage;
      if (parsed.type === 'ball') {
        items.push({ msg: parsed, receivedAt });
        if (items.length >= expectedCount) {
          clearTimeout(timer);
          resolve(items);
        }
      }
    });
  });
}

describe('Phase 4: WebSocket Broadcasting, Replay & 60-Client Load Test', () => {
  let server: http.Server;
  let hub: RealtimeHub;
  let baseWsUrl = '';

  beforeAll(async () => {
    await runMigrations();
    await seedDatabase();
    const app = createApp();
    server = http.createServer(app);
    hub = new RealtimeHub(server);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseWsUrl = `ws://127.0.0.1:${addr.port}/ws`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await pauseSimulator('demo');
    await hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  });

  it('broadcasts each committed ball to connected clients with strictly increasing seq', async () => {
    const maxRes = await query<{ max_seq: string }>(
      `SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = 'demo'`
    );
    const startSeq = Number(maxRes.rows[0].max_seq);

    const ws = await connectWs(`${baseWsUrl}?matchId=demo&since=${startSeq}`);
    const waitPromise = collectMessages(ws, 2);

    const b1 = await generateNextBall('demo');
    const b2 = await generateNextBall('demo');
    expect(b1).not.toBeNull();
    expect(b2).not.toBeNull();

    const received = await waitPromise;
    ws.close();

    expect(received.map((r) => r.msg.seq)).toEqual([b1!.seq, b2!.seq]);
    expect(received[0].msg.type).toBe('ball');
  });

  it('replays missed balls from PostgreSQL in ascending order before newer live balls with zero duplicates', async () => {
    // Generate 3 balls while disconnected
    const b1 = await generateNextBall('demo');
    const b2 = await generateNextBall('demo');
    const b3 = await generateNextBall('demo');
    const sinceSeq = b1!.seq - 1;

    // Reconnect with since = before b1, and simultaneously trigger a live ball b4
    const ws = await connectWs(`${baseWsUrl}?matchId=demo&since=${sinceSeq}`);
    const waitPromise = collectMessages(ws, 4);

    // Fire b4 right away to exercise replay/live overlap
    const b4 = await generateNextBall('demo');

    const received = await waitPromise;
    ws.close();

    const seqs = received.map((r) => r.msg.seq);
    expect(seqs).toEqual([b1!.seq, b2!.seq, b3!.seq, b4!.seq]);
    // Verify zero duplicates
    expect(new Set(seqs).size).toBe(4);
  });

  it('broadcasts to 60 concurrent WebSocket clients and measures sub-second latency', async () => {
    const CLIENT_COUNT = 60;
    const maxRes = await query<{ max_seq: string }>(
      `SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = 'demo'`
    );
    const currentSeq = Number(maxRes.rows[0].max_seq);

    const clients = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, () =>
        connectWs(`${baseWsUrl}?matchId=demo&since=${currentSeq}`)
      )
    );

    // Wait briefly so all 60 replay tasks finish and enter live mode
    await new Promise((r) => setTimeout(r, 100));

    const waiters = clients.map((ws) => collectMessages(ws, 1, 5000));
    const liveBall = await generateNextBall('demo');
    expect(liveBall).not.toBeNull();

    const results = await Promise.all(waiters);
    clients.forEach((ws) => ws.close());

    const latencies = results.map((items) => {
      expect(items[0].msg.seq).toBe(liveBall!.seq);
      return Math.max(0, items[0].receivedAt - items[0].msg.emittedAt);
    });

    latencies.sort((a, b) => a - b);
    const min = latencies[0];
    const p50 = latencies[Math.floor(latencies.length * 0.5)];
    const p95 = latencies[Math.floor(latencies.length * 0.95)];
    const max = latencies[latencies.length - 1];

    console.log(
      `[WS Load Test - ${CLIENT_COUNT} clients] Latency (ms): min=${min}, p50=${p50}, p95=${p95}, max=${max}`
    );

    expect(latencies.length).toBe(CLIENT_COUNT);
    expect(max).toBeLessThan(1000);
  });
});
