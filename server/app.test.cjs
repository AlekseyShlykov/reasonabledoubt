require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('./app.cjs');
const { createPool, migrate } = require('./database.cjs');

const password = randomUUID();
const prefix = `integration-${randomUUID()}`;
const sessionId = `${prefix}-game`;
let pool, server, origin;

async function request(path, { method = 'GET', body, token, rawBody } = {}) {
  return fetch(`${origin}/api${path}`, {
    method,
    headers: {
      ...(body !== undefined || rawBody !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
  });
}

before(async () => {
  pool = createPool(process.env.TEST_DATABASE_URL || process.env.DATABASE_URL);
  await migrate(pool);
  // Running startup migrations repeatedly must preserve existing data.
  await migrate(pool);
  server = createApp(pool, { adminPassword: password }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  try {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (pool) {
      await pool.query('DELETE FROM case_votes WHERE session_id LIKE $1', [`${prefix}%`]);
      await pool.query('DELETE FROM verdict_sessions WHERE id LIKE $1', [`${prefix}%`]);
    }
  } finally {
    if (pool) await pool.end();
  }
});

test('health checks the database, and static clients can preflight API requests', async () => {
  const health = await request('/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).database, 'postgresql');
  const preflight = await request('/votes', { method: 'OPTIONS' });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), '*');
  assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/);
});

test('a complete five-round game persists votes, timings, completion, and aggregate statistics', async () => {
  const baseline = await (await request('/statistics')).json();
  assert.equal((await request('/sessions', { method: 'POST', body: { sessionId, locale: 'ru', userAgent: 'integration' } })).status, 204);
  for (let roundNumber = 1; roundNumber <= 5; roundNumber++) {
    const verdict = roundNumber % 2 === 0;
    assert.equal((await request(`/sessions/${sessionId}/verdict`, {
      method: 'PATCH', body: { roundNumber, verdict, timeMs: roundNumber * 1000 },
    })).status, 204);
    assert.equal((await request('/votes', { method: 'POST', body: { sessionId, caseId: roundNumber, verdict } })).status, 204);
  }
  // A repeated initialization (including React Strict Mode) must not reset a game.
  await request('/sessions', { method: 'POST', body: { sessionId, locale: 'en' } });
  assert.equal((await request(`/sessions/${sessionId}/complete`, { method: 'POST', body: {} })).status, 204);
  const first = (await pool.query('SELECT * FROM verdict_sessions WHERE id = $1', [sessionId])).rows[0];
  await request(`/sessions/${sessionId}/complete`, { method: 'POST', body: {} });
  const second = (await pool.query('SELECT * FROM verdict_sessions WHERE id = $1', [sessionId])).rows[0];
  assert.equal(first.locale, 'ru');
  assert.equal(second.completed, true);
  assert.equal(first.completed_at.toISOString(), second.completed_at.toISOString());
  const stats = await (await request('/statistics')).json();
  for (let i = 1; i <= 5; i++) {
    assert.equal(second[`case${i}_verdict`], i % 2 === 0);
    assert.equal(second[`case${i}_time_ms`], i * 1000);
    assert.equal(stats[i].guilty - baseline[i].guilty, i % 2 === 0 ? 1 : 0);
    assert.equal(stats[i].notGuilty - baseline[i].notGuilty, i % 2 === 0 ? 0 : 1);
  }
});

test('session analytics require the server password and can filter completed games', async () => {
  assert.equal((await request('/admin/sessions')).status, 401);
  assert.equal((await request('/admin/sessions', { token: 'wrong-password' })).status, 401);
  const all = await request('/admin/sessions', { token: password });
  assert.equal(all.status, 200);
  assert.ok((await all.json()).some((row) => row.id === sessionId));
  const completed = await (await request('/admin/sessions?completed=true', { token: password })).json();
  assert.ok(completed.some((row) => row.id === sessionId));
  assert.ok(completed.every((row) => row.completed));
});

test('invalid inputs and unknown sessions cannot write data', async () => {
  for (const body of [
    { roundNumber: '1; DROP TABLE case_votes', verdict: true, timeMs: 1 },
    { roundNumber: 6, verdict: true, timeMs: 1 },
    { roundNumber: 1, verdict: 'false', timeMs: 1 },
    { roundNumber: 1, verdict: false, timeMs: -1 },
  ]) {
    assert.equal((await request(`/sessions/${sessionId}/verdict`, { method: 'PATCH', body })).status, 400);
  }
  assert.equal((await request('/votes', { method: 'POST', body: { caseId: 11, verdict: true, sessionId } })).status, 400);
  assert.equal((await request('/sessions', { method: 'POST', rawBody: '{broken' })).status, 400);
  assert.equal((await request('/sessions', { method: 'POST', rawBody: JSON.stringify({ value: 'x'.repeat(9000) }) })).status, 413);
  assert.equal((await request('/votes', { method: 'POST', body: { caseId: 1, verdict: true, sessionId: `${prefix}-missing` } })).status, 404);
  assert.equal((await request(`/sessions/${prefix}-missing/complete`, { method: 'POST', body: {} })).status, 404);
  assert.equal((await request('/missing')).status, 404);
});

test('statistics include more than 1000 votes without a REST row limit', async () => {
  const before = await (await request('/statistics')).json();
  await pool.query('INSERT INTO case_votes (case_id, verdict, session_id) SELECT 9, true, $1 FROM generate_series(1, 1001)', [`${prefix}-bulk`]);
  const after = await (await request('/statistics')).json();
  assert.equal(after[9].guilty - before[9].guilty, 1001);
});
