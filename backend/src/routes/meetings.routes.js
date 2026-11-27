import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { Room } from '../models/room.model.js';
import { User } from '../models/users.model.js';
import { Meeting } from '../models/meeting.model.js';
import { createAdmission } from '../services/admission.js';
const router = Router();
router.post('/', async (req, res) => {
  try {
    let user;
    if (req.body.token) {
      if (typeof req.body.token !== 'string') return res.status(401).json({ message: 'Please sign in again.' });
      user = await User.findOne({ token: req.body.token });
      if (!user) return res.status(401).json({ message: 'Please sign in again.' });
    }
    let room;
    const title = typeof req.body.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
    if (!title) return res.status(400).json({ message: 'Please enter a meeting title.' });
    const hostKey = user ? undefined : randomBytes(32).toString('hex');
    for (let attempt = 0; attempt < 5; attempt++) {
      const raw = randomBytes(6).toString('hex');
      try {
        room = await Room.create({ code: `${raw.slice(0,4)}-${raw.slice(4,8)}-${raw.slice(8)}`, title, ownerId: user?._id, hostKeyHash: hostKey ? createHash('sha256').update(hostKey).digest('hex') : undefined });
        break;
      } catch (error) { if (error.code !== 11000) throw error; }
    }
    if (!room) return res.status(503).json({ message: 'Could not allocate a unique code. Please retry.' });
    if (user) await Meeting.create({ user_id: user.username, meetingCode: room.code, roomId: room.id, title: room.title, activity: 'Created' });
    res.status(201).json({ id: room.id, code: room.code, title: room.title, canSchedule: !!user, scheduledAt: null, hostKey });
  } catch { res.status(500).json({ message: 'Could not create the meeting. Please retry.' }); }
});
const CODE_PATTERN = /^[a-z0-9][a-z0-9-]{2,31}$/;
router.post('/access', async (req, res) => {
  const { code, roomId } = req.body;
  if (typeof code !== 'string' || !CODE_PATTERN.test(code.trim().toLowerCase())) return res.status(400).json({ message: 'Enter a valid meeting code (3-32 letters, numbers, or hyphens).' });
  if (roomId && (typeof roomId !== 'string' || !/^[a-f0-9]{24}$/.test(roomId))) return res.status(400).json({ message: 'This meeting link is invalid. Ask the host for a new link.' });
  try {
    const room = await Room.findOne({ code: code.trim().toLowerCase(), ...(roomId ? { _id: roomId } : {}) }).select('+hostKeyHash');
    if (!room) return res.status(404).json({ message: 'Meeting code does not match. Check the code with your host.' });
    if (room.status === 'cancelled') return res.status(410).json({ message: 'This meeting was cancelled by its creator.' });
    if (room.scheduledAt && room.scheduledAt > new Date()) return res.status(409).json({ message: 'This meeting has not started yet.', scheduledAt: room.scheduledAt });
    const user = typeof req.body.token === 'string' && req.body.token ? await User.findOne({ token: req.body.token }) : null;
    const ownsAccount = !!user && String(room.ownerId) === user.id;
    const ownsGuestMeeting = !room.ownerId && typeof req.body.hostKey === 'string' && req.body.hostKey.length === 64 && room.hostKeyHash === createHash('sha256').update(req.body.hostKey).digest('hex');
    res.json({ id: room.id, title: room.title || 'Team meeting', ticket: createAdmission(room.id, ownsAccount || ownsGuestMeeting) });
  } catch { res.status(503).json({ message: 'Could not verify the meeting. Please retry.' }); }
});
// All mutations verify the creator on the server, independent of visible UI controls.
router.patch('/:id/:action', async (req, res) => {
  const { id, action } = req.params;
  const { token, scheduledAt, code, hostKey } = req.body;
  if (!/^[a-f0-9]{24}$/i.test(id) || !['schedule', 'cancel', 'code'].includes(action)) return res.status(400).json({ message: 'Invalid meeting request.' });
  try {
    const room = await Room.findById(id).select('+hostKeyHash');
    if (!room) return res.status(404).json({ message: 'Meeting not found.' });
    let user = null;
    if (typeof token === 'string' && token) {
      user = await User.findOne({ token });
      if (!user) return res.status(401).json({ message: 'Please sign in again.' });
    }
    const ownsAccount = !!user && String(room.ownerId) === user.id;
    const ownsGuest = action === 'code' && !room.ownerId && typeof hostKey === 'string' && hostKey.length === 64 && room.hostKeyHash === createHash('sha256').update(hostKey).digest('hex');
    if (!ownsAccount && !ownsGuest) {
      return res.status(!token && action !== 'code' ? 401 : 403).json({ message: !token && action !== 'code' ? 'Sign in to manage your meeting.' : 'Only the creator can update this meeting.' });
    }
    let patch;
    if (action === 'cancel') patch = { status: 'cancelled' };
    else if (action === 'schedule') {
      const date = typeof scheduledAt === 'string' ? new Date(scheduledAt) : null;
      if (!date || !Number.isFinite(date.getTime()) || date <= new Date()) return res.status(400).json({ message: 'Choose a date and time in the future.' });
      patch = { scheduledAt: date };
    } else {
      const nextCode = typeof code === 'string' ? code.trim().toLowerCase() : '';
      if (!CODE_PATTERN.test(nextCode)) return res.status(400).json({ message: 'Use 3-32 letters, numbers, or hyphens for the meeting code.' });
      patch = { code: nextCode };
    }
    const updated = await Room.findOneAndUpdate({ _id: id, status: 'upcoming' }, patch, { new: true, runValidators: true });
    if (!updated) return res.status(409).json({ message: 'This meeting has already started, ended or been cancelled.' });
    if (action === 'code') await Meeting.updateMany({ roomId: updated.id }, { meetingCode: updated.code });
    res.json({ id: updated.id, code: updated.code, title: updated.title || 'Team meeting', scheduledAt: updated.scheduledAt, status: updated.status, canSchedule: updated.status === 'upcoming' && !!updated.ownerId });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This meeting code is already in use. Choose another code.' });
    res.status(503).json({ message: 'Could not update the meeting. Please retry.' });
  }
});
export default router;
