import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'client', 'package.json'));
const { io: ioClient } = require('socket.io-client');

const CLIENT_COUNT = Number(process.env.LOAD_TEST_CLIENTS || 110);
const MAX_ERROR_RATE_PCT = Number(process.env.LOAD_TEST_MAX_ERROR_RATE || 2);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForHealth(baseUrl, timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

async function runSingleClient(baseUrl, idx) {
  const restLatencies = [];
  let restErrors = 0;

  for (const endpoint of ['/api/health', '/api/server-templates']) {
    const t0 = performance.now();
    try {
      const res = await fetch(`${baseUrl}${endpoint}`);
      await res.arrayBuffer();
      if (!res.ok) restErrors += 1;
      else restLatencies.push(performance.now() - t0);
    } catch {
      restErrors += 1;
    }
  }

  let socketConnectMs = 0;
  let socketEventMs = 0;
  let socketError = 0;

  try {
    const tConnectStart = performance.now();
    await new Promise((resolve, reject) => {
      const sock = ioClient(baseUrl, {
        transports: ['websocket'],
        reconnection: false,
        timeout: 8000,
        forceNew: true,
        query: { loadClient: String(idx) },
      });

      const timer = setTimeout(() => {
        try { sock.disconnect(); } catch {}
        reject(new Error('Socket timeout'));
      }, 9000);

      sock.on('connect', () => {
        socketConnectMs = performance.now() - tConnectStart;
        const tPingStart = performance.now();
        sock.emit('ping_check', Date.now(), () => {
          socketEventMs = performance.now() - tPingStart;
          clearTimeout(timer);
          sock.disconnect();
          resolve();
        });
      });

      sock.on('connect_error', (err) => {
        clearTimeout(timer);
        try { sock.disconnect(); } catch {}
        reject(err);
      });
    });
  } catch {
    socketError = 1;
  }

  return {
    restLatencies,
    restErrors,
    socketConnectMs,
    socketEventMs,
    socketError,
  };
}

async function main() {
  const serverEntry = path.join(repoRoot, 'server', 'dist', 'index.js');
  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Built server entry not found at ${serverEntry}; run npm --prefix server run build first.`);
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cakma-load-'));
  const child = spawn(process.execPath, [serverEntry], {
    cwd: repoRoot,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      CAKMA_DATA_DIR: tmpDir,
      CORS_ALLOWED_ORIGINS: baseUrl,
      API_RATE_LIMIT_MAX: '5000',
      NODE_ENV: 'production',
    },
  });

  try {
    await waitForHealth(baseUrl);
    const tStart = performance.now();
    const results = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, (_, idx) => runSingleClient(baseUrl, idx))
    );
    const wallMs = Number((performance.now() - tStart).toFixed(2));

    const restLats = results.flatMap((r) => r.restLatencies).sort((a, b) => a - b);
    const sockConnectLats = results.filter((r) => !r.socketError).map((r) => r.socketConnectMs).sort((a, b) => a - b);
    const sockEventLats = results.filter((r) => !r.socketError).map((r) => r.socketEventMs).sort((a, b) => a - b);

    const totalOps = CLIENT_COUNT * 3; // 2 REST + 1 Socket.IO flow per client
    const totalErrors = results.reduce((acc, r) => acc + r.restErrors + r.socketError, 0);
    const errorRatePct = Number(((totalErrors / totalOps) * 100).toFixed(2));

    const summary = {
      concurrentClients: CLIENT_COUNT,
      totalOperations: totalOps,
      totalErrors,
      errorRatePct,
      wallTimeMs: wallMs,
      restLatencyMs: {
        count: restLats.length,
        p50: percentile(restLats, 50),
        p95: percentile(restLats, 95),
        p99: percentile(restLats, 99),
      },
      socketConnectMs: {
        count: sockConnectLats.length,
        p50: percentile(sockConnectLats, 50),
        p95: percentile(sockConnectLats, 95),
        p99: percentile(sockConnectLats, 99),
      },
      socketEventMs: {
        count: sockEventLats.length,
        p50: percentile(sockEventLats, 50),
        p95: percentile(sockEventLats, 95),
        p99: percentile(sockEventLats, 99),
      },
    };

    console.log('LOAD_TEST_SUMMARY=' + JSON.stringify(summary, null, 2));
    if (errorRatePct > MAX_ERROR_RATE_PCT) {
      throw new Error(`Load test error rate ${errorRatePct}% exceeded limit ${MAX_ERROR_RATE_PCT}%`);
    }
  } finally {
    try {
      if (!child.killed) child.kill('SIGTERM');
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error('LOAD_TEST_FAILED:', err);
  process.exit(1);
});
