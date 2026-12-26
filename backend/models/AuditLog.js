import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false, index: true },
    guestSessionId: { type: String, default: "" },
    conversationId: { type: String, default: "" },
    eventType: {
      type: String,
      enum: [
        "chat_request",
        "tool_execution",
        "confirmation_requested",
        "confirmation_executed",
        "confirmation_cancelled",
        "security_block",
        "provider_error",
      ],
      required: true,
    },
    toolName: { type: String, default: "" },
    status: { type: String, enum: ["success", "denied", "error"], default: "success" },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: "" },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model("AuditLog", auditLogSchema);
export default AuditLog;
