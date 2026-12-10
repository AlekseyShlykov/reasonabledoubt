/** Inserts synthetic votes explicitly; never called during startup/deploy. */
require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });
const { createPool } = require('../server/database.cjs');

(async () => {
  const pool = createPool();
  const client = await pool.connect();
  const prefix = `seed-${Date.now()}`;
  try {
    await client.query('BEGIN');
    for (let caseId = 1; caseId <= 9; caseId++) {
      for (let i = 0; i < 10; i++) {
        await client.query('INSERT INTO case_votes (case_id, verdict, session_id) VALUES ($1, $2, $3)',
          [caseId, i < 4 + caseId % 3, `${prefix}-${caseId}-${i}`]);
      }
    }
    await client.query('COMMIT');
    console.log(`Inserted 90 synthetic votes (session_id prefix: ${prefix}).`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
})().catch((error) => {
  console.error('Seed failed:', error.code || error.message);
  process.exitCode = 1;
});
