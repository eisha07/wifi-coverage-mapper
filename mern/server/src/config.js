import dotenv from 'dotenv';
import crypto from 'node:crypto';

dotenv.config({ quiet: true });
const env = process.env.NODE_ENV || 'development';
const memoryFlag = process.argv.includes('--memory');

// Demo convenience: `npm run demo` works with no .env at all. A random secret is fine because the
// in-memory database (and every token signed with it) disappears when the process stops.
if (memoryFlag && !process.env.JWT_SECRET) {
  process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex');
}

export const config = {
  env,
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || '',
  useMemoryDb: memoryFlag || process.env.USE_MEMORY_DB === 'true',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 12,
  clientOrigin: process.env.CLIENT_ORIGIN || '',
};

/** Fail fast instead of running with a weak or missing secret. */
export function assertConfig() {
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters (see .env.example).');
  }
  if (!config.mongoUri && !config.useMemoryDb) {
    throw new Error('Set MONGODB_URI, or USE_MEMORY_DB=true for a throw-away demo database.');
  }
}
