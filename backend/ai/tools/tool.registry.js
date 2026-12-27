import { getAiConfig } from "../config/ai.config.js";
import {
  searchProductsSchema,
  getProductDetailsSchema,
  filterProductsSchema,
  compareProductsSchema,
  checkProductAvailabilitySchema,
  getProductRecommendationsSchema,
  getProductReviewsSchema,
  emptySchema,
  paginationLimitSchema,
  addToCartSchema,
  removeFromCartSchema,
  updateCartQuantitySchema,
  clearCartSchema,
  orderIdSchema,
  cancelOrderSchema,
  requestReturnSchema,
  wishlistProductSchema,
  supportQuerySchema,
  validateToolArgs,
} from "../validators/tool.validators.js";
import {
  searchProductsTool,
  getProductDetailsTool,
  filterProductsTool,
  compareProductsTool,
  checkProductAvailabilityTool,
  getProductRecommendationsTool,
  getProductReviewsTool,
  getProductCategoriesTool,
  getLatestProductsTool,
  getDiscountedProductsTool,
} from "./product.tools.js";
import {
  getCartTool,
  addToCartTool,
  removeFromCartTool,
  updateCartQuantityTool,
  getCartTotalTool,
  clearCartTool,
} from "./cart.tools.js";
import {
  getUserOrdersTool,
  getOrderDetailsTool,
  trackOrderTool,
  checkCancellationEligibilityTool,
  cancelOrderTool,
  checkReturnEligibilityTool,
  requestReturnTool,
} from "./order.tools.js";
import { getWishlistTool, addToWishlistTool, removeFromWishlistTool } from "./wishlist.tools.js";
import {
  getApplicationFeaturesTool,
  getReturnPolicyTool,
  getRefundPolicyTool,
  getShippingPolicyTool,
  getPaymentMethodsTool,
  getFrequentlyAskedQuestionsTool,
  getSupportInformationTool,
} from "./support.tools.js";

export const TOOL_DEFINITIONS = [
  // Product Tools
  {
    name: "searchProducts",
    description: "Search MyZon products by keyword, category, price range, or rating.",
    schema: searchProductsSchema,
    handler: searchProductsTool,
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keywords (e.g. 'smartphones', 'wireless headphones', 'brass diya')" },
        category: { type: "string", description: "Optional category slug (smartphones, electronics, fashion, pooja-samagri, home-kitchen, beauty-health, sports-outdoors, toys-games, books-stationery)" },
        minPrice: { type: "number", description: "Minimum price in INR" },
        maxPrice: { type: "number", description: "Maximum price in INR" },
        minRating: { type: "number", description: "Minimum star rating (0 to 5)" },
        limit: { type: "integer", description: "Results per page (1-20)" },
        page: { type: "integer", description: "Page number (1-50)" },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "getProductDetails",
    description: "Get full details, price, stock, and specifications of a specific product by ID or name.",
    schema: getProductDetailsSchema,
    handler: getProductDetailsTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string", description: "Exact product ID or slug" },
        productName: { type: "string", description: "Product title or name" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "filterProducts",
    description: "Filter and sort products by category, brand, price range, rating, stock availability, or discount.",
    schema: filterProductsSchema,
    handler: filterProductsTool,
    parameters: {
      type: "object",
      properties: {
        query: { type: "string" },
        category: { type: "string" },
        brand: { type: "string" },
        minPrice: { type: "number" },
        maxPrice: { type: "number" },
        minRating: { type: "number" },
        inStockOnly: { type: "boolean" },
        discountedOnly: { type: "boolean" },
        sort: { type: "string", enum: ["relevance", "price_asc", "price_desc", "rating", "discount", "newest"] },
        limit: { type: "integer" },
        page: { type: "integer" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "compareProducts",
    description: "Compare 2 to 4 products side by side by product IDs or product names.",
    schema: compareProductsSchema,
    handler: compareProductsTool,
    parameters: {
      type: "object",
      properties: {
        productIdentifiers: {
          type: "array",
          items: { type: "string" },
          description: "Array of 2 to 4 product IDs or names to compare",
        },
      },
      required: ["productIdentifiers"],
      additionalProperties: false,
    },
  },
  {
    name: "checkProductAvailability",
    description: "Check whether a product is currently in stock for a requested quantity.",
    schema: checkProductAvailabilitySchema,
    handler: checkProductAvailabilityTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        productName: { type: "string" },
        quantity: { type: "integer" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getProductRecommendations",
    description: "Recommend products personalized using user budget, preferences, and authenticated history (cart, wishlist, past orders).",
    schema: getProductRecommendationsSchema,
    handler: getProductRecommendationsTool,
    parameters: {
      type: "object",
      properties: {
        category: { type: "string" },
        budgetMax: { type: "number" },
        preferences: { type: "string", description: "Keywords describing user preferences" },
        limit: { type: "integer" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getProductReviews",
    description: "Retrieve product rating and customer reviews for a given product ID or name.",
    schema: getProductReviewsSchema,
    handler: getProductReviewsTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        productName: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getProductCategories",
    description: "List all available MyZon product categories and item counts.",
    schema: emptySchema,
    handler: getProductCategoriesTool,
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "getLatestProducts",
    description: "Get the newest products added to the MyZon catalog.",
    schema: paginationLimitSchema,
    handler: getLatestProductsTool,
    parameters: {
      type: "object",
      properties: {
        category: { type: "string" },
        limit: { type: "integer" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "getDiscountedProducts",
    description: "Get products currently on sale or featuring the highest discounts.",
    schema: paginationLimitSchema,
    handler: getDiscountedProductsTool,
    parameters: {
      type: "object",
      properties: {
        category: { type: "string" },
        limit: { type: "integer" },
      },
      additionalProperties: false,
    },
  },

  // Cart Tools
  {
    name: "getCart",
    description: "Retrieve the authenticated user's current shopping cart items and totals.",
    schema: emptySchema,
    handler: getCartTool,
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "addToCart",
    description: "Add a product to the authenticated user's shopping cart by productId or productName.",
    schema: addToCartSchema,
    handler: addToCartTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        productName: { type: "string" },
        quantity: { type: "integer", description: "Quantity to add (default 1)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "removeFromCart",
    description: "Remove an item from the authenticated user's shopping cart.",
    schema: removeFromCartSchema,
    handler: removeFromCartTool,
    parameters: {
      type: "object",
      properties: {
        itemId: { type: "string" },
        productId: { type: "string" },
        productName: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "updateCartQuantity",
    description: "Update the quantity of an item in the authenticated user's shopping cart.",
    schema: updateCartQuantitySchema,
    handler: updateCartQuantityTool,
    parameters: {
      type: "object",
      properties: {
        itemId: { type: "string" },
        productId: { type: "string" },
        productName: { type: "string" },
        quantity: { type: "integer", description: "New quantity (1-20)" },
      },
      required: ["quantity"],
      additionalProperties: false,
    },
  },
  {
    name: "getCartTotal",
    description: "Get the total price, discount, and item count of the authenticated user's cart.",
    schema: emptySchema,
    handler: getCartTotalTool,
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "clearCart",
    description: "Clear all items from the authenticated user's cart (always requires explicit user confirmation).",
    schema: clearCartSchema,
    handler: clearCartTool,
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string" },
      },
      additionalProperties: false,
    },
  },

  // Order Tools
  {
    name: "getUserOrders",
    description: "Get the authenticated user's order history.",
    schema: emptySchema,
    handler: getUserOrdersTool,
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "getOrderDetails",
    description: "Get full details for a specific order belonging to the authenticated user.",
    schema: orderIdSchema,
    handler: getOrderDetailsTool,
    parameters: {
      type: "object",
      properties: { orderId: { type: "string", description: "Order ID (e.g. MZ-123456) or AWB tracking number" } },
      required: ["orderId"],
      additionalProperties: false,
    },
  },
  {
    name: "trackOrder",
    description: "Track shipment status and tracking number for an order ID or AWB number.",
    schema: orderIdSchema,
    handler: trackOrderTool,
    parameters: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
      additionalProperties: false,
    },
  },
  {
    name: "checkCancellationEligibility",
    description: "Check whether an authenticated user's order can still be cancelled.",
    schema: orderIdSchema,
    handler: checkCancellationEligibilityTool,
    parameters: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
      additionalProperties: false,
    },
  },
  {
    name: "cancelOrder",
    description: "Cancel an eligible order belonging to the authenticated user (requires explicit user confirmation).",
    schema: cancelOrderSchema,
    handler: cancelOrderTool,
    parameters: {
      type: "object",
      properties: {
        orderId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["orderId"],
      additionalProperties: false,
    },
  },
  {
    name: "checkReturnEligibility",
    description: "Check whether a delivered order is eligible for return under the 7-day return policy.",
    schema: orderIdSchema,
    handler: checkReturnEligibilityTool,
    parameters: {
      type: "object",
      properties: { orderId: { type: "string" } },
      required: ["orderId"],
      additionalProperties: false,
    },
  },
  {
    name: "requestReturn",
    description: "Submit a return request for an eligible delivered order (requires explicit user confirmation).",
    schema: requestReturnSchema,
    handler: requestReturnTool,
    parameters: {
      type: "object",
      properties: {
        orderId: { type: "string" },
        reason: { type: "string" },
      },
      required: ["orderId", "reason"],
      additionalProperties: false,
    },
  },

  // Wishlist Tools
  {
    name: "getWishlist",
    description: "Get the authenticated user's saved wishlist items.",
    schema: emptySchema,
    handler: getWishlistTool,
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "addToWishlist",
    description: "Save a product to the authenticated user's wishlist.",
    schema: wishlistProductSchema,
    handler: addToWishlistTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        productName: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "removeFromWishlist",
    description: "Remove a product from the authenticated user's wishlist.",
    schema: wishlistProductSchema,
    handler: removeFromWishlistTool,
    parameters: {
      type: "object",
      properties: {
        productId: { type: "string" },
        productName: { type: "string" },
      },
      additionalProperties: false,
    },
  },

  // Application Support / RAG Tools
  {
    name: "getApplicationFeatures",
    description: "Retrieve verified documentation about MyZon application features.",
    schema: supportQuerySchema,
    handler: getApplicationFeaturesTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getReturnPolicy",
    description: "Retrieve MyZon's verified return and exchange policy from official docs.",
    schema: supportQuerySchema,
    handler: getReturnPolicyTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getRefundPolicy",
    description: "Retrieve MyZon's verified refund and cancellation policy from official docs.",
    schema: supportQuerySchema,
    handler: getRefundPolicyTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getShippingPolicy",
    description: "Retrieve MyZon's verified shipping, express delivery, and Doorstep Delivery OTP policy.",
    schema: supportQuerySchema,
    handler: getShippingPolicyTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getPaymentMethods",
    description: "Retrieve accepted payment methods supported on MyZon checkout.",
    schema: supportQuerySchema,
    handler: getPaymentMethodsTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getFrequentlyAskedQuestions",
    description: "Search MyZon's verified FAQ and knowledge base for general application questions.",
    schema: supportQuerySchema,
    handler: getFrequentlyAskedQuestionsTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
  {
    name: "getSupportInformation",
    description: "Retrieve MyZon customer support channels and self-service portal information.",
    schema: supportQuerySchema,
    handler: getSupportInformationTool,
    parameters: {
      type: "object",
      properties: { question: { type: "string" } },
      additionalProperties: false,
    },
  },
];

const TOOL_MAP = new Map(TOOL_DEFINITIONS.map((t) => [t.name, t]));

export const getPublicToolDefinitions = () =>
  TOOL_DEFINITIONS.map(({ name, description, parameters }) => ({
    name,
    description,
    parameters,
  }));

export const executeRegisteredTool = async (toolName, rawArgs, context = {}) => {
  const tool = TOOL_MAP.get(toolName);
  if (!tool) {
    return {
      success: false,
      error: `Unknown tool "${toolName}".`,
    };
  }

  const validation = validateToolArgs(tool.schema, rawArgs);
  if (!validation.ok) {
    return {
      success: false,
      validationError: true,
      message: validation.error,
    };
  }

  const { toolTimeoutMs } = getAiConfig();
  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error(`Tool "${toolName}" timed out after ${toolTimeoutMs}ms`)), toolTimeoutMs)
  );

  try {
    return await Promise.race([tool.handler(validation.data, context), timeoutPromise]);
  } catch (err) {
    return {
      success: false,
      message: err?.message || `Tool "${toolName}" failed.`,
    };
  }
};
