import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
const secret = randomBytes(32);
export function createAdmission(roomId, isHost = false) {
  const payload = Buffer.from(JSON.stringify({ roomId, isHost, expires: Date.now() + 2 * 60 * 60 * 1000 })).toString('base64url');
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}
export function isHostAdmission(ticket, roomId) {
  if (!verifyAdmission(ticket, roomId)) return false;
  return JSON.parse(Buffer.from(ticket.split('.')[0], 'base64url').toString()).isHost === true;
}
export function verifyAdmission(ticket, roomId) {
  try {
    if (typeof ticket !== 'string' || ticket.length > 1000) return false;
    const [payload, signature] = ticket.split('.');
    const expected = createHmac('sha256', secret).update(payload).digest();
    const received = Buffer.from(signature, 'base64url');
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return false;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.roomId === roomId && data.expires > Date.now();
  } catch { return false; }
}
