import crypto from "node:crypto";
import mongoose from "mongoose";
import PendingAction from "../../models/PendingAction.js";
import AuditLog from "../../models/AuditLog.js";
import { getAiConfig } from "../config/ai.config.js";
import { generateAgentTurn, isLlmConfigured } from "../providers/llm.provider.js";
import { buildSystemPrompt } from "../prompts/system.prompt.js";
import { getPublicToolDefinitions, executeRegisteredTool } from "../tools/tool.registry.js";
import { detectPromptInjection, redactSensitiveData, sanitizeText } from "../validators/tool.validators.js";
import {
  createOrLoadConversation,
  getAuthorizedConversation,
  appendConversationMessages,
} from "../memory/conversation.memory.js";

const memoryPendingActions = new Map();

const isDbReady = () => mongoose.connection.readyState === 1;

const writeAuditLog = async ({ userId, guestSessionId, conversationId, eventType, toolName = "", status = "success", details = {}, ip = "" }) => {
  const safeDetails = redactSensitiveData(details);
  if (isDbReady()) {
    await AuditLog.create({
      user: userId || undefined,
      guestSessionId: guestSessionId || "",
      conversationId: String(conversationId || ""),
      eventType,
      toolName,
      status,
      details: safeDetails,
      ip,
    }).catch(() => {});
  }
};

const createPendingActionRecord = async ({ user, conversationId, actionType, validatedParams, summary }) => {
  const { pendingActionTtlMs } = getAiConfig();
  const actionId = crypto.randomUUID();
  const idempotencyKey = `${user._id}:${conversationId}:${actionType}:${crypto.createHash("sha256").update(JSON.stringify(validatedParams)).digest("hex").slice(0, 12)}:${Date.now()}`;
  const expiresAt = new Date(Date.now() + pendingActionTtlMs);

  const docData = {
    actionId,
    user: user._id,
    conversationId: String(conversationId),
    actionType,
    validatedParams,
    summary,
    status: "pending",
    idempotencyKey,
    expiresAt,
  };

  if (isDbReady()) {
    await PendingAction.create(docData);
  } else {
    memoryPendingActions.set(actionId, { ...docData });
  }

  return {
    actionId,
    actionType,
    summary,
    expiresAt: expiresAt.toISOString(),
    status: "pending",
  };
};

export const runMyzonAgent = async ({
  message,
  conversationId,
  user = null,
  guestSessionId = "",
  ip = "",
  emit = () => {},
  signal,
}) => {
  const config = getAiConfig();
  const cleanUserText = sanitizeText(message, config.maxInputChars);
  if (!cleanUserText) {
    throw Object.assign(new Error("Message cannot be empty."), { statusCode: 400 });
  }

  if (!isLlmConfigured()) {
    throw Object.assign(
      new Error(`AI provider "${config.provider}" is not configured. Set ${config.provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"} on the server.`),
      { statusCode: 503 }
    );
  }

  const injectionCheck = detectPromptInjection(cleanUserText);
  if (injectionCheck.flagged) {
    await writeAuditLog({
      userId: user?._id,
      guestSessionId,
      conversationId,
      eventType: "security_block",
      status: "denied",
      details: { reason: "Prompt injection pattern flagged", pattern: injectionCheck.pattern },
      ip,
    });
  }

  const userId = user?._id ? String(user._id) : null;
  let conversation = await createOrLoadConversation({
    conversationId,
    userId,
    guestSessionId,
    initialTitle: cleanUserText.slice(0, 60),
  });

  if (conversationId && !conversation) {
    throw Object.assign(new Error("Conversation not found or access denied."), { statusCode: 404 });
  }

  const convId = String(conversation._id);
  emit({ type: "meta", conversationId: convId });

  await writeAuditLog({
    userId,
    guestSessionId,
    conversationId: convId,
    eventType: "chat_request",
    details: { messageLength: cleanUserText.length },
    ip,
  });

  const historyMessages = (conversation.messages || [])
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({ role: m.role, content: m.content }));

  const loopMessages = [...historyMessages, { role: "user", content: cleanUserText }];
  const systemPrompt = buildSystemPrompt({
    user,
    conversationSummary: conversation.summary || "",
    lastDisplayedProducts: conversation.lastDisplayedProducts || [],
  });
  const tools = getPublicToolDefinitions();

  const toolExecutions = [];
  const collectedCards = [];
  const collectedCitations = [];
  const collectedClientActions = [];
  let pendingAction = null;
  let latestDisplayedProducts = [];
  let finalAssistantText = "";
  let totalTokens = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  let toolSteps = 0;

  while (toolSteps <= config.maxToolCalls) {
    if (signal?.aborted) {
      throw Object.assign(new Error("Request cancelled by client."), { name: "AbortError" });
    }

    let turn;
    try {
      turn = await generateAgentTurn({
        systemPrompt,
        messages: loopMessages,
        tools,
        signal,
        onToken: (delta) => emit({ type: "token", content: delta }),
      });
    } catch (err) {
      await writeAuditLog({
        userId,
        guestSessionId,
        conversationId: convId,
        eventType: "provider_error",
        status: "error",
        details: { message: err.message },
        ip,
      });
      throw err;
    }

    totalTokens.promptTokens += turn.usage?.promptTokens || 0;
    totalTokens.completionTokens += turn.usage?.completionTokens || 0;
    totalTokens.totalTokens += turn.usage?.totalTokens || 0;

    if (!turn.toolCalls || turn.toolCalls.length === 0) {
      finalAssistantText = turn.content || "";
      break;
    }

    if (toolSteps >= config.maxToolCalls) {
      finalAssistantText =
        turn.content ||
        "I reached the maximum number of tool lookups for this turn. Please ask a follow-up question to continue.";
      break;
    }

    loopMessages.push({
      role: "assistant",
      content: turn.content || "",
      toolCalls: turn.toolCalls,
    });

    for (const tc of turn.toolCalls) {
      if (toolSteps >= config.maxToolCalls) break;
      toolSteps += 1;

      emit({ type: "tool_start", name: tc.name, args: redactSensitiveData(tc.arguments) });
      const t0 = Date.now();
      const result = await executeRegisteredTool(tc.name, tc.arguments, {
        user,
        guestSessionId,
        conversationId: convId,
        confirmedAction: false,
      });
      const durationMs = Date.now() - t0;

      await writeAuditLog({
        userId,
        guestSessionId,
        conversationId: convId,
        eventType: "tool_execution",
        toolName: tc.name,
        status: result.unauthorized ? "denied" : result.success ? "success" : "error",
        details: { args: tc.arguments, durationMs, success: Boolean(result.success) },
        ip,
      });

      let normalizedResult = result;

      // Create server-side PendingAction when sensitive operation requests confirmation
      if (result.requiresConfirmation && user?._id) {
        pendingAction = await createPendingActionRecord({
          user,
          conversationId: convId,
          actionType: result.actionType,
          validatedParams: result.validatedParams,
          summary: result.summary,
        });
        normalizedResult = { ...result, pendingAction };
        emit({ type: "confirmation_required", pendingAction });

        await writeAuditLog({
          userId,
          guestSessionId,
          conversationId: convId,
          eventType: "confirmation_requested",
          toolName: tc.name,
          details: { actionId: pendingAction.actionId, actionType: pendingAction.actionType },
          ip,
        });
      }

      if (Array.isArray(normalizedResult.products) && normalizedResult.products.length > 0) {
        latestDisplayedProducts = normalizedResult.products;
      }

      if (normalizedResult.uiCardType) {
        const cardPayload = {
          type: normalizedResult.uiCardType,
          products: normalizedResult.products || normalizedResult.candidates || [],
          comparison: normalizedResult.comparison || [],
          orders: normalizedResult.orders || (normalizedResult.order ? [normalizedResult.order] : []),
        };
        collectedCards.push(cardPayload);
        emit({ type: "cards", card: cardPayload });
      }

      if (Array.isArray(normalizedResult.citations) && normalizedResult.citations.length > 0) {
        collectedCitations.push(...normalizedResult.citations);
      }

      if (normalizedResult.clientAction) {
        collectedClientActions.push(normalizedResult.clientAction);
        emit({ type: "client_action", action: normalizedResult.clientAction });
      }

      toolExecutions.push({
        toolCallId: tc.id,
        name: tc.name,
        args: redactSensitiveData(tc.arguments),
        success: Boolean(normalizedResult.success),
        durationMs,
        summary: normalizedResult.message || `${tc.name} completed`,
      });

      emit({ type: "tool_result", name: tc.name, success: Boolean(normalizedResult.success) });

      loopMessages.push({
        role: "tool",
        toolCallId: tc.id,
        toolName: tc.name,
        content: JSON.stringify(normalizedResult),
      });
    }
  }

  const dedupedCitations = Array.from(
    new Map(collectedCitations.map((c) => [`${c.title}|${c.source}`, c])).values()
  );

  await appendConversationMessages({
    conversationId: convId,
    userId,
    guestSessionId,
    tokensAdded: totalTokens.totalTokens,
    lastDisplayedProducts: latestDisplayedProducts,
    titleIfNew: cleanUserText.slice(0, 60),
    newMessages: [
      { role: "user", content: cleanUserText },
      {
        role: "assistant",
        content: finalAssistantText,
        toolExecutions,
        cards: collectedCards,
        citations: dedupedCitations,
        pendingAction,
        tokenUsage: totalTokens,
      },
    ],
  });

  const finalPayload = {
    conversationId: convId,
    reply: finalAssistantText,
    cards: collectedCards,
    citations: dedupedCitations,
    pendingAction,
    clientActions: collectedClientActions,
    toolExecutions,
    tokenUsage: totalTokens,
  };

  emit({ type: "done", data: finalPayload });
  return finalPayload;
};

export const handlePendingActionConfirmation = async ({ actionId, decision, user, ip = "" }) => {
  if (!user?._id) {
    throw Object.assign(new Error("Authentication required to confirm actions."), { statusCode: 401 });
  }

  const record = isDbReady()
    ? await PendingAction.findOne({ actionId })
    : memoryPendingActions.get(actionId);

  if (!record) {
    throw Object.assign(new Error("Pending action not found or expired."), { statusCode: 404 });
  }

  if (String(record.user) !== String(user._id) && user.role !== "admin") {
    await writeAuditLog({
      userId: user._id,
      conversationId: record.conversationId,
      eventType: "security_block",
      status: "denied",
      details: { reason: "Cross-user confirmation attempt", actionId },
      ip,
    });
    throw Object.assign(new Error("Not authorized to confirm this action."), { statusCode: 403 });
  }

  if (new Date(record.expiresAt).getTime() <= Date.now() && record.status === "pending") {
    record.status = "expired";
    if (isDbReady()) await record.save();
    throw Object.assign(new Error("This confirmation has expired. Please ask MyZon AI again."), { statusCode: 410 });
  }

  // Idempotency guard: prevent duplicate execution
  if (record.status === "confirmed") {
    return {
      alreadyExecuted: true,
      status: "confirmed",
      result: record.result,
    };
  }
  if (record.status === "cancelled") {
    return {
      alreadyExecuted: true,
      status: "cancelled",
      result: { success: false, message: "This action was already cancelled." },
    };
  }

  if (decision === "cancel") {
    record.status = "cancelled";
    if (isDbReady()) await record.save();
    await writeAuditLog({
      userId: user._id,
      conversationId: record.conversationId,
      eventType: "confirmation_cancelled",
      toolName: record.actionType,
      details: { actionId },
      ip,
    });
    return {
      status: "cancelled",
      result: { success: true, message: "Action cancelled as requested." },
    };
  }

  // Atomically claim pending action when DB is active to prevent race duplicates
  if (isDbReady()) {
    const claimed = await PendingAction.findOneAndUpdate(
      { actionId, user: record.user, status: "pending" },
      { status: "confirmed", confirmedAt: new Date() },
      { new: true }
    );
    if (!claimed) {
      const latest = await PendingAction.findOne({ actionId }).lean();
      return {
        alreadyExecuted: true,
        status: latest?.status || "confirmed",
        result: latest?.result || { success: false, message: "Action already processed." },
      };
    }
  } else {
    record.status = "confirmed";
    record.confirmedAt = new Date();
  }

  const execResult = await executeRegisteredTool(record.actionType, record.validatedParams, {
    user,
    conversationId: record.conversationId,
    confirmedAction: true,
  });

  if (isDbReady()) {
    await PendingAction.updateOne({ actionId }, { result: execResult });
  } else {
    record.result = execResult;
  }

  await writeAuditLog({
    userId: user._id,
    conversationId: record.conversationId,
    eventType: "confirmation_executed",
    toolName: record.actionType,
    status: execResult.success ? "success" : "error",
    details: { actionId, success: Boolean(execResult.success) },
    ip,
  });

  return {
    status: "confirmed",
    result: execResult,
    clientAction: execResult.clientAction || null,
  };
};

export const clearPendingActionsForTests = () => {
  memoryPendingActions.clear();
};
