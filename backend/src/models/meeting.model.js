import { Schema } from "mongoose";
import mongoose from "mongoose";


/* =================== Meeting Schema ========================== */
const meetingSchema = new mongoose.Schema({
  user_id: { type: String },
  meetingCode: { type: String, required: true },
  roomId: { type: String },
  title: { type: String, default: 'Team meeting', trim: true, maxlength: 80 },
  activity: { type: String, default: 'Joined' },
  date: { type: Date, default: Date.now, required: true },
});

const Meeting = mongoose.model("Meeting", meetingSchema);

export  {Meeting}; 
