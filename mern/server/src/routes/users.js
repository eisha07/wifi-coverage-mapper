import { Router } from 'express';
import { User } from '../models/User.js';
import { asyncHandler } from '../lib/errors.js';
import { requireRole } from '../middleware/auth.js';

export const usersRouter = Router();

// GET /api/users/it: IT staff list for the "Assign to" menu. IT only.
usersRouter.get(
  '/it',
  requireRole('it'),
  asyncHandler(async (_req, res) => {
    const staff = await User.find({ role: 'it' }).sort({ name: 1 }).lean();
    res.json({ users: staff.map((u) => ({ id: String(u._id), name: u.name })) });
  }),
);
