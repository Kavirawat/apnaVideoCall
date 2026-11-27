const DEFAULT_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const RENDER_ORIGIN = /^https:\/\/[a-z0-9-]+\.onrender\.com$/i;

function normalizeOrigin(origin) {
  return origin.trim().replace(/\/+$/, '');
}

function getAllowedOrigins() {
  const raw = process.env.FRONTEND_URL;
  if (!raw) return DEFAULT_ORIGINS;
  const parsed = raw.split(',').map(normalizeOrigin).filter(Boolean);
  return parsed.length ? parsed : DEFAULT_ORIGINS;
}

/**
 * Allows configured frontend origins, local dev origins, and Render HTTPS deployments.
 */
export function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  const normalized = normalizeOrigin(origin);
  if (getAllowedOrigins().includes(normalized) || DEFAULT_ORIGINS.includes(normalized) || RENDER_ORIGIN.test(normalized)) {
    return callback(null, true);
  }
  return callback(null, false);
}
