import mongoose from 'mongoose';
const roomSchema = new mongoose.Schema({
  code: { type: String, unique: true, required: true },
  title: { type: String, default: 'Team meeting', trim: true, maxlength: 80 },
  status: { type: String, enum: ['upcoming', 'live', 'ended', 'cancelled'], default: 'upcoming' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  hostKeyHash: { type: String, select: false },
  scheduledAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
});
export const Room = mongoose.model('Room', roomSchema);
