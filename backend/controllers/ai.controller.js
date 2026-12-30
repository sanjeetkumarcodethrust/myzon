import asyncHandler from "express-async-handler";
import {
  processChatTurn,
  confirmAction,
  getUserConversations,
  getConversationById,
  removeConversationById,
} from "../ai/services/agent.service.js";
import { getAiConfig } from "../ai/config/ai.config.js";
import { isLlmConfigured } from "../ai/providers/llm.provider.js";

export const getAiHealth = (_req, res) => {
  const config = getAiConfig();
  res.status(200).json({
    success: true,
    configured: isLlmConfigured(),
    provider: config.provider,
    model: config.model,
  });
};

const getIdentityContext = (req) => {
  const user = req.user || null;
  const guestSessionId = user ? "" : String(req.headers["x-ai-session"] || "").trim().slice(0, 80);
  return { user, guestSessionId };
};

// @desc    Chat with MyZon AI (SSE streaming or JSON)
// @route   POST /api/ai/chat
// @access  Public / Optional Auth (Strict isolation per user or guest session)
export const chatWithAi = async (req, res) => {
  const { message, conversationId, stream = true } = req.body || {};
  const { user, guestSessionId } = getIdentityContext(req);
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "";

  if (!user && !guestSessionId) {
    return res.status(400).json({
      success: false,
      message: "Either sign in or provide an x-ai-session header.",
    });
  }

  if (!message || !String(message).trim()) {
    return res.status(400).json({
      success: false,
      message: "Message is required.",
    });
  }

  const abortController = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  if (!stream) {
    try {
      const result = await processChatTurn({
        message,
        conversationId,
        user,
        guestSessionId,
        ip,
        signal: abortController.signal,
      });
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        success: false,
        message: err.message || "MyZon AI could not process your request.",
      });
    }
  }

  // Server-Sent Events (SSE) Streaming
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const sendSseEvent = (eventObj) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(eventObj)}\n\n`);
  };

  try {
    await processChatTurn({
      message,
      conversationId,
      user,
      guestSessionId,
      ip,
      signal: abortController.signal,
      emit: sendSseEvent,
    });
    if (!res.writableEnded) res.end();
  } catch (err) {
    if (err?.name !== "AbortError") {
      sendSseEvent({
        type: "error",
        status: err.statusCode || 500,
        message: err.message || "MyZon AI encountered an unexpected error.",
      });
    }
    if (!res.writableEnded) res.end();
  }
};

// @desc    List conversations for authenticated user or guest session
// @route   GET /api/ai/conversations
// @access  Public / Optional Auth
export const listConversations = asyncHandler(async (req, res) => {
  const { user, guestSessionId } = getIdentityContext(req);
  const conversations = await getUserConversations({
    userId: user?._id ? String(user._id) : null,
    guestSessionId,
  });
  res.status(200).json({ success: true, data: conversations });
});

// @desc    Get single conversation with messages
// @route   GET /api/ai/conversations/:id
// @access  Public / Optional Auth
export const getConversation = asyncHandler(async (req, res) => {
  const { user, guestSessionId } = getIdentityContext(req);
  const conversation = await getConversationById({
    conversationId: req.params.id,
    userId: user?._id ? String(user._id) : null,
    guestSessionId,
  });

  if (!conversation) {
    res.status(404);
    throw new Error("Conversation not found");
  }

  res.status(200).json({
    success: true,
    data: {
      id: String(conversation._id),
      title: conversation.title,
      messages: conversation.messages || [],
      totalTokensUsed: conversation.totalTokensUsed || 0,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    },
  });
});

// @desc    Delete conversation
// @route   DELETE /api/ai/conversations/:id
// @access  Public / Optional Auth
export const deleteConversation = asyncHandler(async (req, res) => {
  const { user, guestSessionId } = getIdentityContext(req);
  const deleted = await removeConversationById({
    conversationId: req.params.id,
    userId: user?._id ? String(user._id) : null,
    guestSessionId,
  });

  if (!deleted) {
    res.status(404);
    throw new Error("Conversation not found");
  }

  res.status(200).json({ success: true, message: "Conversation deleted" });
});

// @desc    Confirm or cancel a sensitive pending action
// @route   POST /api/ai/actions/:id/confirm
// @access  Private (Authenticated User Only)
export const confirmPendingAction = asyncHandler(async (req, res) => {
  const decision = req.body?.decision === "cancel" ? "cancel" : "confirm";
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "";

  try {
    const out = await confirmAction({
      actionId: req.params.id,
      decision,
      user: req.user,
      ip,
    });
    res.status(200).json({ success: true, data: out });
  } catch (err) {
    res.status(err.statusCode || 400);
    throw new Error(err.message);
  }
});
