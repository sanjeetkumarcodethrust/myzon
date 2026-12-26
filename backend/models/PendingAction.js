import mongoose from "mongoose";

const pendingActionSchema = new mongoose.Schema(
  {
    actionId: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    conversationId: { type: String, required: true },
    actionType: {
      type: String,
      enum: ["clearCart", "cancelOrder", "requestReturn"],
      required: true,
    },
    validatedParams: { type: mongoose.Schema.Types.Mixed, required: true },
    summary: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled", "expired"],
      default: "pending",
    },
    idempotencyKey: { type: String, required: true, unique: true },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    confirmedAt: { type: Date, default: null },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

const PendingAction = mongoose.model("PendingAction", pendingActionSchema);
export default PendingAction;
