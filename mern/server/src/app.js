import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { config } from './config.js';
import { ApiError } from './lib/errors.js';
import { readUser } from './middleware/auth.js';
import { authRouter } from './routes/auth.js';
import { reportsRouter } from './routes/reports.js';
import { usersRouter } from './routes/users.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../../client/dist');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('json escape', true); // escapes <, > and & in JSON, like JSON_HEX_TAG in Assignment 2
  app.use(helmet({
    // upgrade-insecure-requests would break plain-http localhost demos; keep it for HTTPS production only.
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: config.env === 'production' ? [] : null } },
  }));

  // Only needed when the client is hosted on a different origin from the API.
  if (config.clientOrigin) {
    app.use('/api', (req, res, next) => {
      if (req.get('origin') === config.clientOrigin) {
        res.set('Access-Control-Allow-Origin', config.clientOrigin);
        res.set('Vary', 'Origin');
        res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE');
      }
      if (req.method === 'OPTIONS') return res.status(204).end();
      next();
    });
  }

  app.use('/api', express.json({ limit: '20kb' }), (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
  });
  app.use('/api', readUser);
  app.use('/api/auth', authRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api', (_req, _res, next) => next(new ApiError(404, 'No such API endpoint.')));

  // Production: serve the built React app from the same origin, with client-side routing fallback.
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Request body must be valid JSON.' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
    if (err instanceof ApiError) return res.status(err.status).json({ error: err.message, ...err.extra });
    if (err instanceof mongoose.Error.ValidationError) {
      const fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
      return res.status(422).json({ error: 'Please fix the highlighted fields.', fields });
    }
    if (err?.code === 11000) return res.status(409).json({ error: 'That record already exists.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  return app;
}
