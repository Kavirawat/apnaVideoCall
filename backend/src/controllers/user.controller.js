import httpStatus from "http-status";
import bcrypt from "bcrypt";
import { User } from "../models/users.model.js";
import crypto from "crypto";
import { Meeting } from "../models/meeting.model.js";
import { Room } from "../models/room.model.js";
import { isRoomActive } from "./socketManager.js";

/* ================= LOGIN ================= */
const login = async (req, res) => {
  const { username, password } = req.body;

  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return res
      .status(httpStatus.BAD_REQUEST)
      .json({ message: "Please provide credentials" });
  }

  try {
    const user = await User.findOne({ username });
    if (!user) {
      return res
        .status(httpStatus.NOT_FOUND)
        .json({ message: "User not found" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (isPasswordValid) {
      const token = crypto.randomBytes(20).toString("hex");
      user.token = token;
      await user.save();
      return res.status(httpStatus.OK).json({ token });
    } else {
      return res
        .status(httpStatus.UNAUTHORIZED)
        .json({ message: "Invalid UserName Or Password!" });
    }
  } catch (error) {
    console.error(error);
    return res
      .status(httpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};

/* ================= REGISTER ================= */
const register = async (req, res) => {
  const { name, username, password } = req.body;

  if (![name, username, password].every(value => typeof value === 'string' && value.trim())) {
    return res
      .status(httpStatus.BAD_REQUEST)
      .json({ message: "All fields are required" });
  }
  try {
    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res
        .status(httpStatus.CONFLICT)
        .json({ message: "User already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      username,
      password: hashedPassword,
    });

    return res
      .status(httpStatus.CREATED)
      .json({ message: "User registered successfully" });
  } catch (error) {
    console.error(error);
    return res
      .status(httpStatus.INTERNAL_SERVER_ERROR)
      .json({ message: "Something went wrong" });
  }
};

/* =================== History ========================== */
const getUserHistory = async (req, res) => {
  const { token } = req.query;
  if (typeof token !== 'string' || !token) return res.status(401).json({ message: 'Please sign in again' });

  try {
    const user = await User.findOne({ token: token });
    if (!user) return res.status(401).json({ message: 'Please sign in again' });
    const meetings = await Meeting.find({ user_id: user.username }).sort({ date: -1 }).limit(100).lean();
    const roomIds = [...new Set(meetings.map(m => m.roomId).filter(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id)))];
    const rooms = roomIds.length ? await Room.find({ _id: { $in: roomIds } }).select('status scheduledAt ownerId title').lean() : [];
    const roomStatus = new Map(rooms.map(r => [String(r._id), r]));
    const withStatus = meetings.map(m => {
      const room = roomStatus.get(String(m.roomId));
      let status = room?.status === 'cancelled' ? 'cancelled' : 'ended';
      if (status !== 'cancelled' && m.roomId && isRoomActive(m.roomId)) status = 'live';
      else if (m.roomId && room?.status === 'upcoming') status = 'upcoming';
      return { ...m, title: room?.title || m.title || 'Team meeting', status, scheduledAt: room?.scheduledAt || null, canCancel: room?.status === 'upcoming' && String(room.ownerId) === user.id };
    });
    res.json(withStatus);
  } catch {
    res.status(500).json({ message: 'Could not load meeting history' });
  }
};

/* =================== Add History ========================== */
const addToHistory = async (req, res) => {
  const { token, meeting_code } = req.body;
  if (typeof token !== 'string' || !token) return res.status(401).json({ message: 'Please sign in again' });
  if (typeof meeting_code !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(meeting_code)) return res.status(400).json({ message: 'Invalid meeting code' });

  try {
    const user = await User.findOne({ token: token });
    if (!user) return res.status(401).json({ message: 'Please sign in again' });

    const newMeeting = new Meeting({
      user_id: user.username,
      meetingCode: meeting_code,
    });

    await newMeeting.save();

    res.status(httpStatus.CREATED).json({ message: "Added code to history" });
  } catch {
    res.status(500).json({ message: 'Could not save meeting history' });
  }
};

/* =================== Delete History ========================== */
const deleteHistory = async (req, res) => {
  const token = req.query.token || req.body?.token;
  const { id } = req.params;
  if (typeof token !== 'string' || !token) return res.status(401).json({ message: 'Please sign in again' });
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) return res.status(400).json({ message: 'Invalid history entry' });

  try {
    const user = await User.findOne({ token });
    if (!user) return res.status(401).json({ message: 'Please sign in again' });

    const deleted = await Meeting.findOneAndDelete({ _id: id, user_id: user.username });
    if (!deleted) return res.status(404).json({ message: 'History entry not found' });

    res.json({ message: 'Deleted from history' });
  } catch {
    res.status(500).json({ message: 'Could not delete history entry' });
  }
};

export { login, register, getUserHistory, addToHistory, deleteHistory };
