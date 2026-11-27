import dotenv from 'dotenv';
import express from 'express';
import { createServer } from 'node:http';
import { connectToSocket } from './controllers/socketManager.js';
import mongoose from 'mongoose';
import cors from 'cors';
import userRoutes from './routes/users.routes.js';
import meetingRoutes from './routes/meetings.routes.js';

// Resolve configuration relative to this file, even when started from the repo root.
dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });

const app = express();
const server = createServer(app);
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE'
    ? `Port ${process.env.PORT || 8000} is already in use. Stop the other backend instance before starting this one.`
    : `Server could not start (${error.code || 'unknown error'}).`);
  process.exit(1);
});
connectToSocket(server);
app.use(cors({ origin: process.env.FRONTEND_URL?.split(',') || ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json({ limit: '40kb' }));
app.use(express.urlencoded({ limit: '40kb', extended: true }));
app.get('/health', (_req, res) => res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable' }));
app.use('/api/v1', (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ message: 'Account services unavailable. Configure MONGODB_URL on the server. You can still join a guest meeting.' });
  next();
});
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/meetings', meetingRoutes);
server.listen(process.env.PORT || 8000, () => console.log(`Server running at http://localhost:${process.env.PORT || 8000}`));
if (process.env.MONGODB_URL) {
  mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 5000 }).then(() => console.log('Database connected')).catch(() => console.error('Database connection failed. Guest calls remain available.'));
} else console.log('MONGODB_URL not configured. Guest calls available; account services disabled.');
