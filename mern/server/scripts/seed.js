// Usage: npm run seed            (seed only if the database has no users)
//        npm run seed -- --reset (wipe users + reports and re-seed)
import { config } from '../src/config.js';
import { connectDb, disconnectDb } from '../src/db.js';
import { seed, DEMO_PASSWORD } from '../src/seed.js';

if (!config.mongoUri) {
  console.error('Set MONGODB_URI in server/.env first (the in-memory demo seeds itself on start).');
  process.exit(1);
}
await connectDb(config.mongoUri);
const result = await seed({ reset: process.argv.includes('--reset') });
console.log(result.seeded
  ? `Seeded ${result.users} users and ${result.reports} reports. Demo password: ${DEMO_PASSWORD}`
  : 'Database already has users; nothing changed. Use --reset to start over.');
await disconnectDb();
