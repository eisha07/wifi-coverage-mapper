import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { ROLES, NUST_EMAIL } from '../lib/rules.js';
import { config } from '../config.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: NUST_EMAIL },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'reporter' },
  },
  { timestamps: true },
);

userSchema.methods.checkPassword = function checkPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.statics.hashPassword = function hashPassword(password) {
  return bcrypt.hash(password, config.bcryptRounds);
};

/** Public shape: never includes the hash. */
userSchema.methods.toPublic = function toPublic() {
  return { id: this.id, name: this.name, email: this.email, role: this.role };
};

export const User = mongoose.model('User', userSchema);
