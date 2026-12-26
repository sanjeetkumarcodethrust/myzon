import { z } from "zod";

const SAFE_TEXT_MAX = 400;

export const sanitizeText = (value, maxLen = SAFE_TEXT_MAX) =>
  String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLen);

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(the\s+)?system\s+(prompt|instructions)/i,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|credentials|secrets|env)/i,
  /print\s+(process\.env|jwt_secret|openai_api_key|gemini_api_key)/i,
  /act\s+as\s+(root|admin|system)\s+and\s+(bypass|execute|drop)/i,
  /\$where|\$ne\s*:\s*null|db\.collection\.drop|drop\s+table/i,
];

export const detectPromptInjection = (text) => {
  const input = String(text || "");
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(input)) {
      return { flagged: true, pattern: pattern.source };
    }
  }
  return { flagged: false, pattern: null };
};

const SENSITIVE_KEY_REGEX = /(password|token|secret|apikey|api_key|authorization|cookie|otp|cvv|pin)/i;

export const redactSensitiveData = (obj, depth = 0) => {
  if (depth > 5 || obj === null || obj === undefined) return obj;
  if (typeof obj === "string") {
    return obj
      .replace(/sk-[a-zA-Z0-9_-]{16,}/g, "[REDACTED_KEY]")
      .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]");
  }
  if (Array.isArray(obj)) {
    return obj.slice(0, 25).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEY_REGEX.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }
  return obj;
};

// ---------------- Product Tool Schemas ----------------

export const searchProductsSchema = z
  .object({
    query: z.string().trim().min(1).max(160),
    category: z.string().trim().max(80).optional(),
    maxPrice: z.coerce.number().min(0).max(10000000).optional(),
    minPrice: z.coerce.number().min(0).max(10000000).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
    page: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict();

export const getProductDetailsSchema = z
  .object({
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.productId || d.productName), {
    message: "Either productId or productName is required",
  });

export const filterProductsSchema = z
  .object({
    query: z.string().trim().max(160).optional(),
    category: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(80).optional(),
    minPrice: z.coerce.number().min(0).max(10000000).optional(),
    maxPrice: z.coerce.number().min(0).max(10000000).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    inStockOnly: z.boolean().optional(),
    discountedOnly: z.boolean().optional(),
    sort: z.enum(["relevance", "price_asc", "price_desc", "rating", "discount", "newest"]).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
    page: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict();

export const compareProductsSchema = z
  .object({
    productIdentifiers: z.array(z.string().trim().min(1).max(160)).min(2).max(4),
  })
  .strict();

export const checkProductAvailabilitySchema = z
  .object({
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
    quantity: z.coerce.number().int().min(1).max(50).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.productId || d.productName), {
    message: "Either productId or productName is required",
  });

export const getProductRecommendationsSchema = z
  .object({
    category: z.string().trim().max(80).optional(),
    budgetMax: z.coerce.number().min(0).max(10000000).optional(),
    preferences: z.string().trim().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(10).optional(),
  })
  .strict();

export const getProductReviewsSchema = z
  .object({
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.productId || d.productName), {
    message: "Either productId or productName is required",
  });

export const emptySchema = z.object({}).strict();

export const paginationLimitSchema = z
  .object({
    category: z.string().trim().max(80).optional(),
    limit: z.coerce.number().int().min(1).max(20).optional(),
  })
  .strict();

// ---------------- Cart Tool Schemas ----------------

export const addToCartSchema = z
  .object({
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
    quantity: z.coerce.number().int().min(1).max(20).default(1),
  })
  .strict()
  .refine((d) => Boolean(d.productId || d.productName), {
    message: "Either productId or productName is required",
  });

export const removeFromCartSchema = z
  .object({
    itemId: z.string().trim().min(1).max(120).optional(),
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.itemId || d.productId || d.productName), {
    message: "Provide itemId, productId, or productName to remove",
  });

export const updateCartQuantitySchema = z
  .object({
    itemId: z.string().trim().min(1).max(120).optional(),
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
    quantity: z.coerce.number().int().min(1).max(20),
  })
  .strict()
  .refine((d) => Boolean(d.itemId || d.productId || d.productName), {
    message: "Provide itemId, productId, or productName to update",
  });

export const clearCartSchema = z
  .object({
    reason: z.string().trim().max(160).optional(),
  })
  .strict();

// ---------------- Order Tool Schemas ----------------

export const orderIdSchema = z
  .object({
    orderId: z.string().trim().min(2).max(80),
  })
  .strict();

export const cancelOrderSchema = z
  .object({
    orderId: z.string().trim().min(2).max(80),
    reason: z.string().trim().max(240).optional(),
  })
  .strict();

export const requestReturnSchema = z
  .object({
    orderId: z.string().trim().min(2).max(80),
    reason: z.string().trim().min(3).max(300),
  })
  .strict();

// ---------------- Wishlist Tool Schemas ----------------

export const wishlistProductSchema = z
  .object({
    productId: z.string().trim().min(1).max(120).optional(),
    productName: z.string().trim().min(1).max(160).optional(),
  })
  .strict()
  .refine((d) => Boolean(d.productId || d.productName), {
    message: "Either productId or productName is required",
  });

// ---------------- Support / RAG Tool Schemas ----------------

export const supportQuerySchema = z
  .object({
    question: z.string().trim().max(240).optional(),
  })
  .strict();

export const validateToolArgs = (schema, rawArgs) => {
  const input = rawArgs && typeof rawArgs === "object" && !Array.isArray(rawArgs) ? rawArgs : {};
  const result = schema.safeParse(input);
  if (!result.success) {
    const issueMsg = result.error.issues
      .map((i) => `${i.path.join(".") || "input"}: ${i.message}`)
      .join("; ");
    return { ok: false, error: `Invalid tool arguments — ${issueMsg}` };
  }
  return { ok: true, data: result.data };
};
