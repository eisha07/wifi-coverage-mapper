import mongoose from 'mongoose';
import { BUILDINGS, TYPES, DEVICES, STATUSES, calculateSeverity, normaliseSpot } from '../lib/rules.js';

const { ObjectId } = mongoose.Schema.Types;

// One entry in a report's timeline (new in Assignment 3).
const eventSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    by: { type: ObjectId, ref: 'User', default: null },
    kind: { type: String, enum: ['created', 'edited', 'confirmed', 'status', 'assigned', 'comment'], required: true },
    from: { type: String, default: null },
    to: { type: String, default: null },
    text: { type: String, maxlength: 500, default: '' },
  },
  { _id: true },
);

// Mirrors the Assignment 2 SQLite CHECK constraints so bad data cannot be written even if route validation is bypassed.
const reportSchema = new mongoose.Schema(
  {
    building: { type: String, enum: BUILDINGS, required: true },
    floor: { type: Number, min: -1, max: 6, required: true, validate: Number.isInteger },
    spot: { type: String, required: true, trim: true, minlength: 2, maxlength: 40 },
    spotKey: { type: String, required: true },
    type: { type: String, enum: TYPES, required: true },
    bars: { type: Number, min: 0, max: 4, required: true, validate: Number.isInteger },
    speed: { type: Number, min: 0, max: 1000, required: true },
    observedAt: { type: Date, required: true },
    device: { type: String, enum: DEVICES, required: true },
    note: { type: String, maxlength: 280, default: '' },
    status: { type: String, enum: STATUSES, default: 'open' },
    confirms: { type: Number, min: 0, default: 0 },
    confirmedBy: { type: [{ type: ObjectId, ref: 'User' }], default: [], select: false },
    severity: { type: Number, min: 0, max: 100, default: 0 },
    owner: { type: ObjectId, ref: 'User', required: true },
    assignedTo: { type: ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    history: { type: [eventSchema], default: [] },
  },
  { timestamps: true },
);

reportSchema.index({ building: 1, status: 1 });
reportSchema.index({ building: 1, floor: 1, spotKey: 1, status: 1 });
reportSchema.index({ severity: -1 });

// Derived fields are always recomputed on save, so the score can't drift from its inputs.
reportSchema.pre('validate', function derive() {
  if (this.spot) this.spotKey = normaliseSpot(this.spot);
  this.severity = calculateSeverity(this);
  if (this.isModified('status')) {
    const keepSeeded = this.isNew && this.resolvedAt; // seed data may supply its own resolution time
    if (this.status !== 'resolved') this.resolvedAt = null;
    else if (!keepSeeded) this.resolvedAt = new Date();
  }
});

export const Report = mongoose.model('Report', reportSchema);
