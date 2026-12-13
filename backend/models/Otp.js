import mongoose from "mongoose";

const otpSchema = new mongoose.Schema(
  {
    target: { type: String, required: true, unique: true, index: true },
    gateway: { type: String, required: true },
    otp: { type: String, default: "" },
    sid: { type: String, default: "" },
    channel: { type: String, default: "sms" },
    attempts: { type: Number, default: 0 },
    createdAtMs: { type: Number, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

const Otp = mongoose.model("Otp", otpSchema);
export default Otp;
