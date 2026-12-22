import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { ApiError, asyncHandler } from '../lib/errors.js';

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: 'HS256',
  });
}

/** Reads "Authorization: Bearer <jwt>". Sets req.user when valid; leaves it null when absent. */
export const readUser = asyncHandler(async (req, _res, next) => {
  req.user = null;
  const header = req.get('authorization') || '';
  if (!header) return next();
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Malformed Authorization header.');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'Your session has expired. Please sign in again.');
  }
  // Load the user so a deleted account or changed role takes effect immediately.
  const user = await User.findById(payload.sub);
  if (!user) throw new ApiError(401, 'Account no longer exists. Please sign in again.');
  req.user = user;
  next();
});

export function requireAuth(req, _res, next) {
  if (!req.user) return next(new ApiError(401, 'Please sign in to do that.'));
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new ApiError(401, 'Please sign in to do that.'));
  if (!roles.includes(req.user.role)) return next(new ApiError(403, 'Only IT support staff can do that.'));
  next();
};
