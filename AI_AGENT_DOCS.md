# MyZon AI Integration Documentation

## Overview
**MyZon AI** is a tool-calling, streaming LLM agent integrated directly into the MyZon Express + React/Vite stack. It supports OpenAI and Google Gemini via an environment-driven provider abstraction (`backend/ai/providers/llm.provider.js`), persistent MongoDB conversation memory, Zod-validated backend tools, server-side confirmation tokens for sensitive actions, and hybrid RAG over verified MyZon policies and documentation.

## Architecture
- **Provider Abstraction** (`backend/ai/providers/llm.provider.js`): Switch between `openai` and `gemini` via `AI_PROVIDER` and `AI_MODEL` without modifying agent logic. Includes exponential backoff, request timeouts, `AbortSignal` cancellation, and streaming SSE support.
- **Agent Loop** (`backend/ai/agents/myzon.agent.js`): Bounded multi-step tool-calling loop (`AI_MAX_TOOL_CALLS`) with prompt injection detection, audit logging (`AuditLog`), and server-side `PendingAction` confirmations.
- **Tools & Registry** (`backend/ai/tools/*` + `backend/ai/validators/tool.validators.js`):
  - **Product Tools**: `searchProducts`, `getProductDetails`, `filterProducts`, `compareProducts`, `checkProductAvailability`, `getProductRecommendations`, `getProductReviews`, `getProductCategories`, `getLatestProducts`, `getDiscountedProducts`.
  - **Cart Tools**: `getCart`, `addToCart`, `removeFromCart`, `updateCartQuantity`, `getCartTotal`, `clearCart` (requires confirmation).
  - **Order Tools**: `getUserOrders`, `getOrderDetails`, `trackOrder`, `checkCancellationEligibility`, `cancelOrder` (requires confirmation), `checkReturnEligibility`, `requestReturn` (requires confirmation).
  - **Wishlist Tools**: `getWishlist`, `addToWishlist`, `removeFromWishlist`.
  - **Support / RAG Tools**: `getApplicationFeatures`, `getReturnPolicy`, `getRefundPolicy`, `getShippingPolicy`, `getPaymentMethods`, `getFrequentlyAskedQuestions`, `getSupportInformation`.
- **RAG Service** (`backend/ai/services/rag.service.js`): Chunks and indexes `backend/ai/knowledge/myzon.docs.js` into MongoDB `KnowledgeChunk` with vector embeddings (when API keys are set) and hybrid keyword scoring + source citations.
- **Frontend Interface** (`frontend/src/components/ai/*`, `frontend/src/components/Chatbot.jsx`, `frontend/src/pages/AIChatPage.jsx`): Floating expandable panel + dedicated `/ai` route with streaming SSE rendering, stop/retry, dark/light toggle, conversation history, product/comparison/order/confirmation cards, and real-time Zustand cart/wishlist sync.

## API Endpoints
- `POST /api/ai/chat` — Body `{ message, conversationId?, stream? }`. Streams SSE events (`meta`, `token`, `tool_start`, `tool_result`, `cards`, `confirmation_required`, `client_action`, `done`, `error`) or returns JSON when `stream: false`.
- `GET /api/ai/conversations` — Lists conversations belonging strictly to the authenticated user or `x-ai-session` guest.
- `GET /api/ai/conversations/:id` — Returns a single conversation owned by the caller.
- `DELETE /api/ai/conversations/:id` — Soft-deletes a conversation owned by the caller.
- `POST /api/ai/actions/:id/confirm` — Requires JWT auth; executes or cancels a server-side `PendingAction` (`{ decision: "confirm" | "cancel" }`) with idempotency protection.

## Environment Variables (`backend/.env`)
```env
AI_PROVIDER=openai            # openai | gemini
AI_MODEL=                     # optional override (defaults: gpt-4o-mini or gemini-2.5-flash)
AI_EMBEDDING_MODEL=           # optional override
OPENAI_API_KEY=               # required when AI_PROVIDER=openai
GEMINI_API_KEY=               # required when AI_PROVIDER=gemini
AI_MAX_TOOL_CALLS=5
AI_MAX_OUTPUT_TOKENS=1500
AI_REQUEST_TIMEOUT_MS=30000
AI_RATE_LIMIT_PER_MINUTE=20
AI_MAX_CONTEXT_MESSAGES=24
```

## Local Development & Testing
```bash
# 1. Install dependencies
cd backend && npm install
cd ../frontend && npm install

# 2. Run automated AI test suite (mocked LLM provider)
cd backend && npm test

# 3. Run optional live-provider smoke test
RUN_LIVE_AI_TEST=1 node --test tests/ai/live.smoke.test.js

# 4. Run backend & frontend locally
cd backend && npm run dev
cd frontend && npm run dev
```

## Deployment
- **Backend (Render)**: Add `AI_PROVIDER`, `AI_MODEL`, and `OPENAI_API_KEY` or `GEMINI_API_KEY` in Render Environment Variables; deploy `backend/server.js`.
- **Frontend (Vercel)**: Ensure `VITE_API_URL` points to your Render backend URL and `frontend/vercel.json` rewrites `/api/:path*` to the backend; redeploy `frontend/`.
