require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });
const { createPool } = require('../server/database.cjs');

(async () => {
  const pool = createPool();
  try {
    const { rows } = await pool.query(`
      SELECT 'verdict_sessions' AS table_name, count(*)::integer AS rows FROM verdict_sessions
      UNION ALL SELECT 'case_votes', count(*)::integer FROM case_votes
    `);
    console.table(rows);
    console.log('PostgreSQL connection and application tables: OK');
  } finally {
    await pool.end();
  }
})().catch((error) => {
  console.error('Database verification failed:', error.code || error.message);
  process.exitCode = 1;
});
