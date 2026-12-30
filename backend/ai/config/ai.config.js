const parsePositiveInt = (val, fallback) => {
  const num = Number.parseInt(val, 10);
  return Number.isFinite(num) && num > 0 ? num : fallback;
};

const cleanApiKey = (val) => {
  const trimmed = String(val || "").trim();
  if (!trimmed || /^your_/i.test(trimmed) || trimmed === "undefined" || trimmed === "null") {
    return "";
  }
  return trimmed;
};

export const getAiConfig = () => {
  const openaiApiKey = cleanApiKey(process.env.OPENAI_API_KEY);
  const geminiApiKey = cleanApiKey(process.env.GEMINI_API_KEY);

  const provider = (process.env.AI_PROVIDER || (geminiApiKey && !openaiApiKey ? "gemini" : "openai"))
    .trim()
    .toLowerCase();

  const defaultModel = provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini";
  const defaultEmbeddingModel = provider === "gemini" ? "text-embedding-004" : "text-embedding-3-small";

  return {
    provider: provider === "gemini" ? "gemini" : "openai",
    model: (process.env.AI_MODEL || "").trim() || defaultModel,
    embeddingModel: (process.env.AI_EMBEDDING_MODEL || "").trim() || defaultEmbeddingModel,
    openaiApiKey,
    geminiApiKey,
    maxToolCalls: Math.min(parsePositiveInt(process.env.AI_MAX_TOOL_CALLS, 5), 10),
    maxOutputTokens: Math.min(parsePositiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 1500), 4096),
    requestTimeoutMs: parsePositiveInt(process.env.AI_REQUEST_TIMEOUT_MS, 30000),
    toolTimeoutMs: parsePositiveInt(process.env.AI_TOOL_TIMEOUT_MS, 8000),
    rateLimitPerMinute: parsePositiveInt(process.env.AI_RATE_LIMIT_PER_MINUTE, 20),
    maxContextMessages: parsePositiveInt(process.env.AI_MAX_CONTEXT_MESSAGES, 24),
    maxInputChars: parsePositiveInt(process.env.AI_MAX_INPUT_CHARS, 4000),
    maxRetries: 2,
    pendingActionTtlMs: 10 * 60 * 1000, // 10 minutes
  };
};
