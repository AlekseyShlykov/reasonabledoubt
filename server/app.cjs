const express = require('express');
const path = require('node:path');
const { createHash, timingSafeEqual } = require('node:crypto');

const validSessionId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(id);
const validCaseId = (id) => Number.isInteger(id) && id >= 1 && id <= 10;

function createApp(pool, { adminPassword = process.env.ADMIN_PASSWORD || '', staticDir = path.join(__dirname, '../out') } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // The same API also serves the static GitHub Pages and itch.io builds.
  // No cookies or database credentials are sent by browser clients.
  app.use('/api', (req, res, next) => {
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', express.json({ limit: '8kb' }));

  app.get('/api/health', async (req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'postgresql' });
  });

  app.post('/api/sessions', async (req, res) => {
    const { sessionId, locale, userAgent } = req.body || {};
    if (!validSessionId(sessionId) || typeof locale !== 'string' || !/^[a-z]{2}(?:-[a-zA-Z]{2,4})?$/.test(locale) ||
        (userAgent !== undefined && (typeof userAgent !== 'string' || userAgent.length > 2048))) {
      return res.status(400).json({ error: 'Invalid session' });
    }
    await pool.query(
      'INSERT INTO verdict_sessions (id, locale, user_agent) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
      [sessionId, locale, userAgent || null]
    );
    res.sendStatus(204);
  });

  app.patch('/api/sessions/:sessionId/verdict', async (req, res) => {
    const { sessionId } = req.params;
    const { roundNumber, verdict, timeMs } = req.body || {};
    if (!validSessionId(sessionId) || !Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 5 ||
        typeof verdict !== 'boolean' || !Number.isInteger(timeMs) || timeMs < 0 || timeMs > 2147483647) {
      return res.status(400).json({ error: 'Invalid verdict' });
    }
    // Column names use only the validated integer 1..5; values are parameterized.
    const result = await pool.query(
      `UPDATE verdict_sessions SET case${roundNumber}_verdict = $1, case${roundNumber}_time_ms = $2 WHERE id = $3`,
      [verdict, timeMs, sessionId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Session not found' });
    res.sendStatus(204);
  });

  app.post('/api/sessions/:sessionId/complete', async (req, res) => {
    if (!validSessionId(req.params.sessionId)) return res.status(400).json({ error: 'Invalid session' });
    const result = await pool.query(
      'UPDATE verdict_sessions SET completed = true, completed_at = COALESCE(completed_at, now()) WHERE id = $1',
      [req.params.sessionId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Session not found' });
    res.sendStatus(204);
  });

  app.post('/api/votes', async (req, res) => {
    const { caseId, verdict, sessionId } = req.body || {};
    if (!validCaseId(caseId) || typeof verdict !== 'boolean' || !validSessionId(sessionId)) {
      return res.status(400).json({ error: 'Invalid vote' });
    }
    const result = await pool.query(
      'INSERT INTO case_votes (case_id, verdict, session_id) SELECT $1, $2, id FROM verdict_sessions WHERE id = $3',
      [caseId, verdict, sessionId]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Session not found' });
    res.sendStatus(204);
  });

  app.get('/api/statistics', async (req, res) => {
    const { rows } = await pool.query(`
      SELECT case_id,
        count(*) FILTER (WHERE verdict)::integer AS guilty,
        count(*) FILTER (WHERE NOT verdict)::integer AS "notGuilty"
      FROM case_votes GROUP BY case_id
    `);
    const stats = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i + 1, { guilty: 0, notGuilty: 0 }]));
    for (const { case_id, guilty, notGuilty } of rows) stats[case_id] = { guilty, notGuilty };
    res.json(stats);
  });

  app.get('/api/admin/sessions', async (req, res) => {
    if (!adminPassword) return res.status(503).json({ error: 'Admin access is not configured' });
    const provided = req.get('Authorization') || '';
    const hash = (value) => createHash('sha256').update(value).digest();
    if (!timingSafeEqual(hash(provided), hash(`Bearer ${adminPassword}`))) {
      return res.status(401).json({ error: 'Invalid password' });
    }
    const completedOnly = req.query.completed === 'true';
    const { rows } = await pool.query(
      `SELECT * FROM verdict_sessions ${completedOnly ? 'WHERE completed = true' : ''} ORDER BY created_at DESC, id`
    );
    res.json(rows);
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found' }));
  app.use(express.static(staticDir, { extensions: ['html'], dotfiles: 'deny' }));
  app.use((req, res) => res.status(404).sendFile(path.join(staticDir, '404.html')));
  app.use((error, req, res, next) => {
    const status = error.status === 400 || error.status === 413 ? error.status : 503;
    console.error('Request failed:', error.code || error.type || error.name);
    res.status(status).json({ error: status === 503 ? 'Service temporarily unavailable' : 'Invalid request body' });
  });
  return app;
}

module.exports = { createApp };
