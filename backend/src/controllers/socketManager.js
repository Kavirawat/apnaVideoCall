import { Server } from "socket.io";
import { verifyAdmission, isHostAdmission } from '../services/admission.js';
import { Room } from '../models/room.model.js';
import { User } from '../models/users.model.js';
import { Meeting } from '../models/meeting.model.js';

const rooms = new Map();

export const isRoomActive = (roomId) => (rooms.get(String(roomId))?.members.size || 0) > 0;

export const connectToSocket = (server) => {
  const io = new Server(server, { cors: { origin: process.env.FRONTEND_URL?.split(',') || ['http://localhost:5173', 'http://127.0.0.1:5173'], methods: ['GET', 'POST'] } });
  const members = room => [...(rooms.get(room)?.members.values() || [])];
  io.on('connection', socket => {
    socket.on('join-call', async (room, profile = {}) => {
      if (socket.data.room || socket.data.joining) return;
      if (!profile || typeof profile !== 'object' || typeof room !== 'string' || !verifyAdmission(profile.ticket, room)) {
        socket.emit('join-error', 'Enter the meeting code to join this call.');
        return;
      }
      socket.data.joining = true;
      try {
        const available = await Room.findOneAndUpdate({ _id: room, status: { $ne: 'cancelled' }, $or: [{ scheduledAt: null }, { scheduledAt: { $lte: new Date() } }] }, { status: 'live' });
        if (!available) { socket.emit('join-error', 'Meeting unavailable or not started yet.'); return; }
        if (!socket.connected) return;
      } catch { socket.emit('join-error', 'Could not verify meeting availability.'); return; }
      finally { socket.data.joining = false; }
      socket.data.room = room;
      const name = typeof profile.name === 'string' ? profile.name.trim().slice(0, 40) : '';
      socket.data.profile = { id: socket.id, name: name || 'Guest', audio: !!profile.audio, video: !!profile.video, hand: false, screen: false, isHost: isHostAdmission(profile.ticket, room) };
      if (!rooms.has(room)) rooms.set(room, { members: new Map(), messages: [] });
      rooms.get(room).members.set(socket.id, socket.data.profile);
      socket.join(room);
      io.to(room).emit('user-joined', socket.id, members(room));
      socket.emit('chat-history', rooms.get(room).messages);
      if (typeof profile.authToken === 'string' && profile.authToken) {
        Promise.all([User.findOne({ token: profile.authToken }), Room.findById(room)])
          .then(([user, meeting]) => {
            if (user && meeting) return Meeting.create({ user_id: user.username, meetingCode: meeting.code, roomId: room, title: meeting.title || 'Team meeting', activity: 'Joined' });
          }).catch(() => socket.emit('history-error', 'Call connected, but meeting history could not be saved.'));
      }
    });
    socket.on('signal', (toId, message) => {
      const room = rooms.get(socket.data.room);
      if (room?.members.has(toId) && typeof message === 'string' && message.length < 100000) io.to(toId).emit('signal', socket.id, message);
    });
    socket.on('participant-state', state => {
      const room = socket.data.room;
      if (!rooms.has(room) || !state || typeof state !== 'object') return;
      for (const key of ['audio', 'video', 'hand', 'screen']) if (typeof state[key] === 'boolean') socket.data.profile[key] = state[key];
      io.to(room).emit('participants', members(room));
    });
    socket.on('moderate-participant', (request, acknowledge) => {
      const reply = typeof acknowledge === 'function' ? acknowledge : () => {};
      const room = rooms.get(socket.data.room);
      if (!socket.data.profile?.isHost) return reply({ ok: false, message: 'Only the host can control another participant.' });
      if (!request || !['audio', 'video'].includes(request.kind) || !room?.members.has(request.targetId)) return reply({ ok: false, message: 'Invalid participant or control.' });
      const target = room.members.get(request.targetId);
      target[request.kind] = false;
      io.to(request.targetId).emit('media-disabled', { kind: request.kind });
      io.to(socket.data.room).emit('participants', members(socket.data.room));
      reply({ ok: true });
    });
    socket.on('chat-message', data => {
      const room = rooms.get(socket.data.room);
      if (!room || typeof data !== 'string' || !data.trim() || data.length > 2000) return;
      const now = Date.now();
      if (now - (socket.data.lastMessage || 0) < 300) return;
      socket.data.lastMessage = now;
      const message = { id: `${socket.id}-${now}`, sender: socket.data.profile.name, senderId: socket.id, data: data.trim(), time: now };
      room.messages.push(message);
      if (room.messages.length > 100) room.messages.shift();
      io.to(socket.data.room).emit('chat-message', message);
    });
    socket.on('disconnect', () => {
      const room = rooms.get(socket.data.room);
      if (!room) return;
      room.members.delete(socket.id);
      io.to(socket.data.room).emit('user-left', socket.id, members(socket.data.room));
      if (!room.members.size) {
        rooms.delete(socket.data.room);
        Room.findByIdAndUpdate(socket.data.room, { status: 'ended' }).catch(() => {});
      }
    });
  });
  return io;
};
