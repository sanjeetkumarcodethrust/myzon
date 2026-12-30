import { getAiConfig } from "../config/ai.config.js";

let providerOverride = null;

export const setLlmProviderOverride = (customProvider) => {
  providerOverride = customProvider;
};

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      return reject(Object.assign(new Error("Request aborted"), { name: "AbortError" }));
    }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(Object.assign(new Error("Request aborted"), { name: "AbortError" }));
      },
      { once: true }
    );
  });

const isRetryableStatus = (status) => [408, 429, 500, 502, 503, 504].includes(status);

const fetchWithBackoff = async (url, options, { timeoutMs, maxRetries, signal }) => {
  let attempt = 0;
  let lastError;

  while (attempt <= maxRetries) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(new Error("LLM request timed out")), timeoutMs);
    const onParentAbort = () => controller.abort(signal.reason || new Error("Request aborted"));
    signal?.addEventListener("abort", onParentAbort, { once: true });

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onParentAbort);

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        const err = new Error(`LLM provider HTTP ${response.status}: ${errBody.slice(0, 300)}`);
        err.status = response.status;
        if (isRetryableStatus(response.status) && attempt < maxRetries) {
          lastError = err;
          await sleep(400 * Math.pow(2, attempt), signal);
          attempt += 1;
          continue;
        }
        throw err;
      }

      return response;
    } catch (err) {
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onParentAbort);

      if (err?.name === "AbortError" && signal?.aborted) {
        throw err;
      }
      lastError = err;
      if (attempt < maxRetries && (!err.status || isRetryableStatus(err.status))) {
        await sleep(400 * Math.pow(2, attempt), signal);
        attempt += 1;
        continue;
      }
      throw err;
    }
  }

  throw lastError || new Error("LLM request failed");
};

const parseSseLines = async (bodyStream, onEvent) => {
  const reader = bodyStream.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data:")) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === "[DONE]") return;
      try {
        await onEvent(JSON.parse(payload));
      } catch {
        // Ignore partial JSON frames
      }
    }
  }
};

// ---------------- OpenAI Provider ----------------

const toOpenAiMessages = (systemPrompt, messages) => {
  const out = [{ role: "system", content: systemPrompt }];
  for (const msg of messages) {
    if (msg.role === "tool") {
      out.push({
        role: "tool",
        tool_call_id: msg.toolCallId,
        content: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content),
      });
    } else if (msg.role === "assistant" && msg.toolCalls?.length) {
      out.push({
        role: "assistant",
        content: msg.content || null,
        tool_calls: msg.toolCalls.map((tc) => ({
          id: tc.id,
          type: "function",
          function: {
            name: tc.name,
            arguments: typeof tc.arguments === "string" ? tc.arguments : JSON.stringify(tc.arguments || {}),
          },
        })),
      });
    } else {
      out.push({
        role: msg.role === "assistant" ? "assistant" : "user",
        content: msg.content || "",
      });
    }
  }
  return out;
};

const toOpenAiTools = (toolDefs) =>
  toolDefs.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

const callOpenAiChat = async ({ systemPrompt, messages, tools, onToken, signal, config }) => {
  if (!config.openaiApiKey) {
    throw new Error("OPENAI_API_KEY is not configured on the server.");
  }

  const stream = typeof onToken === "function";
  const body = {
    model: config.model,
    messages: toOpenAiMessages(systemPrompt, messages),
    max_tokens: config.maxOutputTokens,
    temperature: 0.3,
    stream,
  };

  if (tools?.length) {
    body.tools = toOpenAiTools(tools);
    body.tool_choice = "auto";
  }
  if (stream) {
    body.stream_options = { include_usage: true };
  }

  const response = await fetchWithBackoff(
    "https://api.openai.com/v1/chat/completions",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify(body),
    },
    { timeoutMs: config.requestTimeoutMs, maxRetries: config.maxRetries, signal }
  );

  if (!stream) {
    const data = await response.json();
    const choice = data.choices?.[0]?.message || {};
    const toolCalls = (choice.tool_calls || []).map((tc) => {
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(tc.function?.arguments || "{}");
      } catch {
        parsedArgs = {};
      }
      return {
        id: tc.id,
        name: tc.function?.name,
        arguments: parsedArgs,
      };
    });

    return {
      provider: "openai",
      model: data.model || config.model,
      content: choice.content || "",
      toolCalls,
      usage: {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0,
      },
    };
  }

  let fullContent = "";
  const toolCallBuffers = new Map();
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  await parseSseLines(response.body, async (chunk) => {
    if (chunk.usage) {
      usage = {
        promptTokens: chunk.usage.prompt_tokens || 0,
        completionTokens: chunk.usage.completion_tokens || 0,
        totalTokens: chunk.usage.total_tokens || 0,
      };
    }

    const delta = chunk.choices?.[0]?.delta;
    if (!delta) return;

    if (delta.content) {
      fullContent += delta.content;
      onToken(delta.content);
    }

    if (Array.isArray(delta.tool_calls)) {
      for (const tcDelta of delta.tool_calls) {
        const idx = tcDelta.index ?? 0;
        const entry = toolCallBuffers.get(idx) || { id: "", name: "", argumentsText: "" };
        if (tcDelta.id) entry.id = tcDelta.id;
        if (tcDelta.function?.name) entry.name += tcDelta.function.name;
        if (tcDelta.function?.arguments) entry.argumentsText += tcDelta.function.arguments;
        toolCallBuffers.set(idx, entry);
      }
    }
  });

  const toolCalls = Array.from(toolCallBuffers.values()).map((tc, index) => {
    let parsedArgs = {};
    try {
      parsedArgs = JSON.parse(tc.argumentsText || "{}");
    } catch {
      parsedArgs = {};
    }
    return {
      id: tc.id || `call_${Date.now()}_${index}`,
      name: tc.name,
      arguments: parsedArgs,
    };
  });

  return {
    provider: "openai",
    model: config.model,
    content: fullContent,
    toolCalls,
    usage,
  };
};

// ---------------- Google Gemini Provider ----------------

const sanitizeSchemaForGemini = (schema) => {
  if (!schema || typeof schema !== "object") return schema;
  const clone = { ...schema };
  delete clone.additionalProperties;
  if (clone.properties && typeof clone.properties === "object") {
    const cleanProps = {};
    for (const [k, v] of Object.entries(clone.properties)) {
      cleanProps[k] = sanitizeSchemaForGemini(v);
    }
    clone.properties = cleanProps;
  }
  if (clone.items) {
    clone.items = sanitizeSchemaForGemini(clone.items);
  }
  return clone;
};

const toGeminiContents = (messages) => {
  const contents = [];
  const callIdToName = new Map();

  for (const msg of messages) {
    if (msg.role === "user") {
      contents.push({ role: "user", parts: [{ text: msg.content || "" }] });
    } else if (msg.role === "assistant") {
      const parts = [];
      if (msg.content) parts.push({ text: msg.content });
      if (Array.isArray(msg.toolCalls)) {
        for (const tc of msg.toolCalls) {
          callIdToName.set(tc.id, tc.name);
          const part = {
            functionCall: {
              name: tc.name,
              args: tc.arguments || {},
            },
          };
          if (tc.thoughtSignature) {
            part.thoughtSignature = tc.thoughtSignature;
          }
          parts.push(part);
        }
      }
      if (parts.length > 0) contents.push({ role: "model", parts });
    } else if (msg.role === "tool") {
      const name = msg.toolName || callIdToName.get(msg.toolCallId) || "tool";
      let parsed = msg.content;
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = { output: parsed };
        }
      }
      const fnRespPart = {
        functionResponse: {
          name,
          response: { result: parsed },
        },
      };
      const prev = contents[contents.length - 1];
      if (prev && prev.role === "user" && prev.parts?.some((p) => p.functionResponse)) {
        prev.parts.push(fnRespPart);
      } else {
        contents.push({ role: "user", parts: [fnRespPart] });
      }
    }
  }
  return contents;
};

const callGeminiChat = async ({ systemPrompt, messages, tools, onToken, signal, config }) => {
  if (!config.geminiApiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }

  const stream = typeof onToken === "function";
  const action = stream ? "streamGenerateContent?alt=sse" : "generateContent";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:${action}`;

  const body = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: toGeminiContents(messages),
    generationConfig: {
      maxOutputTokens: config.maxOutputTokens,
      temperature: 0.3,
    },
  };

  if (tools?.length) {
    body.tools = [
      {
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: sanitizeSchemaForGemini(t.parameters),
        })),
      },
    ];
  }

  const response = await fetchWithBackoff(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.geminiApiKey,
      },
      body: JSON.stringify(body),
    },
    { timeoutMs: config.requestTimeoutMs, maxRetries: config.maxRetries, signal }
  );

  const extractParts = (data, emitTokens) => {
    let text = "";
    const calls = [];
    const parts = data.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      if (part.thought) continue;
      if (part.text) {
        text += part.text;
        if (emitTokens) onToken(part.text);
      }
      if (part.functionCall) {
        calls.push({
          id: `gemini_${Date.now()}_${calls.length}_${Math.random().toString(36).slice(2, 6)}`,
          name: part.functionCall.name,
          arguments: part.functionCall.args || {},
          ...(part.thoughtSignature ? { thoughtSignature: part.thoughtSignature } : {}),
        });
      }
    }
    const meta = data.usageMetadata || {};
    return {
      text,
      calls,
      usage: {
        promptTokens: meta.promptTokenCount || 0,
        completionTokens: meta.candidatesTokenCount || 0,
        totalTokens: meta.totalTokenCount || 0,
      },
    };
  };

  if (!stream) {
    const data = await response.json();
    const parsed = extractParts(data, false);
    return {
      provider: "gemini",
      model: config.model,
      content: parsed.text,
      toolCalls: parsed.calls,
      usage: parsed.usage,
    };
  }

  let fullContent = "";
  const allCalls = [];
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  await parseSseLines(response.body, async (chunk) => {
    const parsed = extractParts(chunk, true);
    fullContent += parsed.text;
    allCalls.push(...parsed.calls);
    if (parsed.usage.totalTokens > 0) usage = parsed.usage;
  });

  return {
    provider: "gemini",
    model: config.model,
    content: fullContent,
    toolCalls: allCalls,
    usage,
  };
};

// ---------------- Embeddings ----------------

export const embedText = async (text, { signal } = {}) => {
  if (providerOverride?.embedText) {
    return providerOverride.embedText(text, { signal });
  }

  const config = getAiConfig();
  const cleanText = String(text || "").slice(0, 8000);
  if (!cleanText.trim()) return null;

  if (config.provider === "openai" && config.openaiApiKey) {
    try {
      const response = await fetchWithBackoff(
        "https://api.openai.com/v1/embeddings",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.openaiApiKey}`,
          },
          body: JSON.stringify({
            model: config.embeddingModel,
            input: cleanText,
          }),
        },
        { timeoutMs: config.requestTimeoutMs, maxRetries: 1, signal }
      );
      const data = await response.json();
      return data.data?.[0]?.embedding || null;
    } catch {
      return null;
    }
  }

  if (config.provider === "gemini" && config.geminiApiKey) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.embeddingModel)}:embedContent`;
      const response = await fetchWithBackoff(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.geminiApiKey,
          },
          body: JSON.stringify({
            content: { parts: [{ text: cleanText }] },
          }),
        },
        { timeoutMs: config.requestTimeoutMs, maxRetries: 1, signal }
      );
      const data = await response.json();
      return data.embedding?.values || null;
    } catch {
      return null;
    }
  }

  return null;
};

// ---------------- Unified Entry Point ----------------

export const generateAgentTurn = async ({ systemPrompt, messages, tools, onToken, signal }) => {
  if (providerOverride?.generateAgentTurn) {
    return providerOverride.generateAgentTurn({ systemPrompt, messages, tools, onToken, signal });
  }

  const config = getAiConfig();
  if (config.provider === "gemini") {
    return callGeminiChat({ systemPrompt, messages, tools, onToken, signal, config });
  }
  return callOpenAiChat({ systemPrompt, messages, tools, onToken, signal, config });
};

export const isLlmConfigured = () => {
  if (providerOverride) return true;
  const config = getAiConfig();
  return config.provider === "gemini" ? Boolean(config.geminiApiKey) : Boolean(config.openaiApiKey);
};
