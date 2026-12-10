require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });
const { createPool, migrate } = require('../server/database.cjs');

(async () => {
  const pool = createPool();
  try {
    await migrate(pool);
    console.log('Database schema is ready.');
  } finally {
    await pool.end();
  }
})().catch((error) => {
  console.error('Migration failed:', error.code || error.message);
  process.exitCode = 1;
});
