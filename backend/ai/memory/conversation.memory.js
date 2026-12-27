import crypto from "node:crypto";
import mongoose from "mongoose";
import Conversation from "../../models/Conversation.js";
import { getAiConfig } from "../config/ai.config.js";

const memoryConversations = new Map();

const isDbReady = () => mongoose.connection.readyState === 1;

const isOwner = (conv, { userId, guestSessionId }) => {
  if (!conv) return false;
  if (userId) {
    return Boolean(conv.user && String(conv.user) === String(userId));
  }
  if (guestSessionId) {
    return !conv.user && conv.guestSessionId === guestSessionId;
  }
  return false;
};

const summarizeOlderMessages = (existingSummary, droppedMessages) => {
  const snippet = droppedMessages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${String(m.content || "").slice(0, 140)}`)
    .join(" | ");
  const combined = existingSummary ? `${existingSummary}\n${snippet}` : snippet;
  return combined.slice(-1600);
};

export const createOrLoadConversation = async ({ conversationId, userId, guestSessionId, initialTitle } = {}) => {
  if (conversationId) {
    const existing = await getAuthorizedConversation({ conversationId, userId, guestSessionId });
    if (existing) return existing;
    return null;
  }

  const cleanTitle = String(initialTitle || "New MyZon AI Chat").trim().slice(0, 80) || "New MyZon AI Chat";

  if (isDbReady()) {
    const doc = await Conversation.create({
      user: userId || undefined,
      guestSessionId: userId ? "" : guestSessionId || "",
      title: cleanTitle,
      messages: [],
      lastDisplayedProducts: [],
    });
    return doc.toObject();
  }

  const id = crypto.randomUUID();
  const memConv = {
    _id: id,
    user: userId || undefined,
    guestSessionId: userId ? "" : guestSessionId || "",
    title: cleanTitle,
    summary: "",
    lastDisplayedProducts: [],
    messages: [],
    totalTokensUsed: 0,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  memoryConversations.set(id, memConv);
  return memConv;
};

export const getAuthorizedConversation = async ({ conversationId, userId, guestSessionId }) => {
  if (!conversationId) return null;

  if (isDbReady()) {
    if (!mongoose.isValidObjectId(conversationId)) return null;
    const doc = await Conversation.findOne({ _id: conversationId, isActive: true }).lean();
    if (!doc || !isOwner(doc, { userId, guestSessionId })) return null;
    return doc;
  }

  const mem = memoryConversations.get(String(conversationId));
  if (!mem || !mem.isActive || !isOwner(mem, { userId, guestSessionId })) return null;
  return mem;
};

export const listAuthorizedConversations = async ({ userId, guestSessionId, limit = 25 }) => {
  const filter = userId
    ? { user: userId, isActive: true }
    : guestSessionId
      ? { user: { $exists: false }, guestSessionId, isActive: true }
      : null;

  if (!filter) return [];

  if (isDbReady()) {
    const docs = await Conversation.find(filter)
      .select("_id title summary totalTokensUsed createdAt updatedAt messages")
      .sort("-updatedAt")
      .limit(limit)
      .lean();

    return docs.map((d) => ({
      id: String(d._id),
      title: d.title,
      messageCount: d.messages?.length || 0,
      lastMessagePreview: d.messages?.length ? String(d.messages[d.messages.length - 1].content || "").slice(0, 90) : "",
      totalTokensUsed: d.totalTokensUsed || 0,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
  }

  return Array.from(memoryConversations.values())
    .filter((c) => c.isActive && isOwner(c, { userId, guestSessionId }))
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, limit)
    .map((d) => ({
      id: String(d._id),
      title: d.title,
      messageCount: d.messages?.length || 0,
      lastMessagePreview: d.messages?.length ? String(d.messages[d.messages.length - 1].content || "").slice(0, 90) : "",
      totalTokensUsed: d.totalTokensUsed || 0,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
    }));
};

export const deleteAuthorizedConversation = async ({ conversationId, userId, guestSessionId }) => {
  const existing = await getAuthorizedConversation({ conversationId, userId, guestSessionId });
  if (!existing) return false;

  if (isDbReady()) {
    await Conversation.findByIdAndUpdate(conversationId, { isActive: false });
    return true;
  }

  const mem = memoryConversations.get(String(conversationId));
  if (mem) mem.isActive = false;
  return true;
};

export const appendConversationMessages = async ({
  conversationId,
  userId,
  guestSessionId,
  newMessages,
  lastDisplayedProducts,
  tokensAdded = 0,
  titleIfNew,
}) => {
  const { maxContextMessages } = getAiConfig();
  const conv = await getAuthorizedConversation({ conversationId, userId, guestSessionId });
  if (!conv) return null;

  const updatedMessages = [...(conv.messages || []), ...newMessages];
  let summary = conv.summary || "";

  // Trim older turns when exceeding context window and summarize
  let trimmedMessages = updatedMessages;
  if (updatedMessages.length > maxContextMessages) {
    const cutCount = updatedMessages.length - maxContextMessages;
    const dropped = updatedMessages.slice(0, cutCount);
    summary = summarizeOlderMessages(summary, dropped);
    trimmedMessages = updatedMessages.slice(cutCount);
  }

  const nextProducts =
    Array.isArray(lastDisplayedProducts) && lastDisplayedProducts.length > 0
      ? lastDisplayedProducts.slice(0, 10)
      : conv.lastDisplayedProducts || [];

  const nextTitle =
    conv.title === "New MyZon AI Chat" && titleIfNew ? String(titleIfNew).trim().slice(0, 70) : conv.title;

  if (isDbReady()) {
    const saved = await Conversation.findByIdAndUpdate(
      conversationId,
      {
        title: nextTitle,
        summary,
        messages: trimmedMessages,
        lastDisplayedProducts: nextProducts,
        $inc: { totalTokensUsed: tokensAdded },
      },
      { new: true }
    ).lean();
    return saved;
  }

  conv.title = nextTitle;
  conv.summary = summary;
  conv.messages = trimmedMessages;
  conv.lastDisplayedProducts = nextProducts;
  conv.totalTokensUsed = (conv.totalTokensUsed || 0) + tokensAdded;
  conv.updatedAt = new Date();
  return conv;
};

export const clearMemoryConversationsForTests = () => {
  memoryConversations.clear();
};
