import mongoose from "mongoose";

const knowledgeChunkSchema = new mongoose.Schema(
  {
    chunkId: { type: String, required: true, unique: true, index: true },
    docId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    category: {
      type: String,
      enum: ["features", "return_policy", "refund_policy", "shipping_policy", "payment_methods", "faq", "support", "product_guide"],
      required: true,
      index: true,
    },
    source: { type: String, required: true },
    content: { type: String, required: true },
    contentHash: { type: String, required: true },
    embedding: { type: [Number], default: [] },
    embeddingModel: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const KnowledgeChunk = mongoose.model("KnowledgeChunk", knowledgeChunkSchema);
export default KnowledgeChunk;
