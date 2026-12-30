import express from "express";
import {
  getAiHealth,
  chatWithAi,
  listConversations,
  getConversation,
  deleteConversation,
  confirmPendingAction,
} from "../controllers/ai.controller.js";
import { protect, optionalProtect } from "../middleware/authMiddleware.js";
import { aiRateLimiter } from "../middleware/aiRateLimiter.js";

const router = express.Router();

router.get("/health", getAiHealth);
router.post("/chat", express.json({ limit: "32kb" }), optionalProtect, aiRateLimiter, chatWithAi);
router.get("/conversations", optionalProtect, listConversations);
router.get("/conversations/:id", optionalProtect, getConversation);
router.delete("/conversations/:id", optionalProtect, deleteConversation);
router.post("/actions/:id/confirm", express.json({ limit: "16kb" }), protect, aiRateLimiter, confirmPendingAction);

export default router;
