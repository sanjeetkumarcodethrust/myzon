import crypto from "node:crypto";
import mongoose from "mongoose";
import KnowledgeChunk from "../../models/KnowledgeChunk.js";
import { MYZON_KNOWLEDGE_DOCS } from "../knowledge/myzon.docs.js";
import { embedText } from "../providers/llm.provider.js";
import { getAiConfig } from "../config/ai.config.js";

const memoryChunks = new Map();
let indexedSignature = "";

const chunkText = (text, maxChars = 650, overlap = 100) => {
  const paragraphs = String(text || "")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks = [];
  let current = "";

  for (const para of paragraphs) {
    if ((current + "\n" + para).length <= maxChars) {
      current = current ? `${current}\n${para}` : para;
    } else {
      if (current) chunks.push(current);
      if (para.length <= maxChars) {
        current = para;
      } else {
        for (let i = 0; i < para.length; i += maxChars - overlap) {
          chunks.push(para.slice(i, i + maxChars));
        }
        current = "";
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
};

const tokenize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9₹]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);

const cosineSimilarity = (vecA, vecB) => {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
};

const keywordScore = (queryTokens, chunk) => {
  if (queryTokens.length === 0) return 0;
  const haystack = `${chunk.title} ${chunk.category} ${chunk.content}`.toLowerCase();
  const docTokens = new Set(tokenize(haystack));
  let hits = 0;
  for (const token of queryTokens) {
    if (docTokens.has(token)) hits += 1;
    else if (haystack.includes(token)) hits += 0.5;
  }
  return hits / queryTokens.length;
};

const hashContent = (value) => crypto.createHash("sha256").update(value).digest("hex").slice(0, 16);

export const ingestKnowledgeBase = async ({ forceEmbeddings = false } = {}) => {
  const { embeddingModel } = getAiConfig();
  const signature = `${MYZON_KNOWLEDGE_DOCS.length}:${embeddingModel}:${forceEmbeddings}`;
  if (indexedSignature === signature && memoryChunks.size > 0) {
    return Array.from(memoryChunks.values());
  }

  const dbConnected = mongoose.connection.readyState === 1;
  const allChunks = [];

  for (const doc of MYZON_KNOWLEDGE_DOCS) {
    const parts = chunkText(doc.content);
    for (let idx = 0; idx < parts.length; idx++) {
      const content = parts[idx];
      const chunkId = `${doc.docId}#${idx}`;
      const contentHash = hashContent(`${doc.title}|${doc.category}|${content}`);

      let existing = memoryChunks.get(chunkId);
      if (!existing && dbConnected) {
        existing = await KnowledgeChunk.findOne({ chunkId }).lean();
      }

      let embedding = existing?.contentHash === contentHash ? existing.embedding || [] : [];
      let usedModel = existing?.embeddingModel || "";

      if (embedding.length === 0 && forceEmbeddings) {
        const generated = await embedText(`${doc.title}\n${content}`);
        if (Array.isArray(generated) && generated.length > 0) {
          embedding = generated;
          usedModel = embeddingModel;
        }
      }

      const record = {
        chunkId,
        docId: doc.docId,
        title: doc.title,
        category: doc.category,
        source: doc.source,
        content,
        contentHash,
        embedding,
        embeddingModel: usedModel,
        metadata: { chunkIndex: idx, totalChunks: parts.length },
      };

      memoryChunks.set(chunkId, record);
      allChunks.push(record);

      if (dbConnected && (!existing || existing.contentHash !== contentHash || (embedding.length > 0 && !existing.embedding?.length))) {
        await KnowledgeChunk.findOneAndUpdate({ chunkId }, record, { upsert: true, new: true }).catch(() => {});
      }
    }
  }

  indexedSignature = signature;
  return allChunks;
};

export const retrieveKnowledge = async ({ query, category = "", topK = 4 } = {}) => {
  await ingestKnowledgeBase({ forceEmbeddings: false });

  let candidates = Array.from(memoryChunks.values());
  if (category) {
    const filtered = candidates.filter((c) => c.category === category);
    if (filtered.length > 0) candidates = filtered;
  }

  const queryTokens = tokenize(query);
  let queryEmbedding = null;
  const hasEmbeddings = candidates.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
  if (hasEmbeddings && query) {
    queryEmbedding = await embedText(query);
  }

  const scored = candidates.map((chunk) => {
    const kw = keywordScore(queryTokens, chunk);
    const vec = queryEmbedding && chunk.embedding?.length ? Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding)) : 0;
    const score = queryEmbedding && chunk.embedding?.length ? vec * 0.65 + kw * 0.35 : kw;
    return {
      chunkId: chunk.chunkId,
      docId: chunk.docId,
      title: chunk.title,
      category: chunk.category,
      source: chunk.source,
      content: chunk.content,
      score: Number(score.toFixed(4)),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, topK);

  // If category explicitly requested and all scores are 0 (e.g. generic "tell me the return policy"), return category docs
  if (category && top.every((item) => item.score === 0)) {
    return candidates.slice(0, topK).map((c) => ({
      chunkId: c.chunkId,
      docId: c.docId,
      title: c.title,
      category: c.category,
      source: c.source,
      content: c.content,
      score: 1,
    }));
  }

  return top.filter((item) => item.score > 0).length > 0 ? top.filter((item) => item.score > 0) : top.slice(0, 2);
};
