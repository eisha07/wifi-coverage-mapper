import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/User.js';
import { ApiError, asyncHandler } from '../lib/errors.js';
import { validateRegistration } from '../lib/validate.js';
import { requireAuth, signToken } from '../middleware/auth.js';

export const authRouter = Router();

// Slows down password guessing: 20 attempts per 15 minutes per IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
});

// POST /api/auth/register: anyone with a NUST email can register, always as a "reporter".
// The role field is ignored on purpose: IT accounts are created by the seed script / an admin only.
authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { value, errors } = validateRegistration(req.body);
    if (Object.keys(errors).length) throw new ApiError(422, 'Please fix the highlighted fields.', { fields: errors });
    if (await User.exists({ email: value.email })) {
      throw new ApiError(409, 'An account with this email already exists. Sign in instead.', {
        fields: { email: 'Email already registered.' },
      });
    }
    const user = await User.create({
      name: value.name,
      email: value.email,
      passwordHash: await User.hashPassword(value.password),
      role: 'reporter',
    });
    res.status(201).json({ token: signToken(user), user: user.toPublic() });
  }),
);

// POST /api/auth/login
authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      throw new ApiError(422, 'Enter your email and password.', {
        fields: { ...(!email && { email: 'Required.' }), ...(!password && { password: 'Required.' }) },
      });
    }
    const user = await User.findOne({ email }).select('+passwordHash');
    // Same message for "no such user" and "wrong password" so emails can't be enumerated.
    if (!user || !(await user.checkPassword(password))) throw new ApiError(401, 'Incorrect email or password.');
    res.json({ token: signToken(user), user: user.toPublic() });
  }),
);

// GET /api/auth/me: who am I (used by the client on page load to restore a session).
authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublic() });
});
