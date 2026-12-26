import mongoose from "mongoose";

const toolExecutionSchema = new mongoose.Schema(
  {
    toolCallId: { type: String, default: "" },
    name: { type: String, required: true },
    args: { type: mongoose.Schema.Types.Mixed, default: {} },
    success: { type: Boolean, default: true },
    durationMs: { type: Number, default: 0 },
    summary: { type: String, default: "" },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant", "system", "tool"], required: true },
    content: { type: String, default: "" },
    toolExecutions: [toolExecutionSchema],
    cards: { type: [mongoose.Schema.Types.Mixed], default: [] },
    citations: { type: [mongoose.Schema.Types.Mixed], default: [] },
    pendingAction: { type: mongoose.Schema.Types.Mixed, default: null },
    tokenUsage: {
      promptTokens: { type: Number, default: 0 },
      completionTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
    },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const conversationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false, index: true },
    guestSessionId: { type: String, default: "", index: true },
    title: { type: String, default: "New MyZon AI Chat", trim: true },
    summary: { type: String, default: "" },
    lastDisplayedProducts: { type: [mongoose.Schema.Types.Mixed], default: [] },
    messages: [messageSchema],
    totalTokensUsed: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

conversationSchema.index({ user: 1, updatedAt: -1 });
conversationSchema.index({ guestSessionId: 1, updatedAt: -1 });

const Conversation = mongoose.model("Conversation", conversationSchema);
export default Conversation;
