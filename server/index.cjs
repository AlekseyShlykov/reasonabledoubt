require('dotenv').config({ path: '.env.local', quiet: true });
require('dotenv').config({ quiet: true });
const { createPool, migrate } = require('./database.cjs');
const { createApp } = require('./app.cjs');

async function main() {
  const pool = createPool();
  try {
    await migrate(pool);
    const server = createApp(pool).listen(Number(process.env.PORT || 3001), '0.0.0.0', () => {
      console.log(`Verdict server listening on port ${process.env.PORT || 3001}`);
    });
    const shutdown = () => {
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (error) {
    await pool.end();
    throw error;
  }
}

main().catch((error) => {
  console.error('Server startup failed:', error.code || error.message);
  process.exit(1);
});
