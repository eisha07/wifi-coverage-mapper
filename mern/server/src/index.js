import { config, assertConfig } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { seed, DEMO_PASSWORD } from './seed.js';

assertConfig();
const { inMemory } = await connectDb(config.useMemoryDb ? '' : config.mongoUri);
if (inMemory) {
  await seed({ reset: true });
  console.log(`In-memory demo database seeded. Demo accounts use the password "${DEMO_PASSWORD}" (see README).`);
}

const server = createApp().listen(config.port, () => {
  console.log(`SignalMap API listening on http://localhost:${config.port} (${config.env})`);
});

async function shutdown() {
  server.close();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
