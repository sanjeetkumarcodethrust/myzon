import mongoose from "mongoose";
import Cart from "../../models/Cart.js";
import Order from "../../models/Order.js";
import User from "../../models/User.js";
import {
  searchAndFilterProducts,
  findProductByIdOrName,
  getProductCategoriesList,
} from "../services/catalog.service.js";

const toCardProduct = (p) => ({
  id: p.id,
  catalogId: p.catalogId,
  mongoId: p.mongoId,
  title: p.title,
  brand: p.brand,
  category: p.category,
  price: p.price,
  originalPrice: p.originalPrice,
  discount: p.discount,
  discountPercent: p.discountPercent,
  rating: p.rating,
  reviewsCount: p.reviewsCount,
  image: p.image,
  inStock: p.inStock,
  countInStock: p.countInStock,
  specifications: p.specifications || [],
});

export const searchProductsTool = async (args) => {
  const res = await searchAndFilterProducts({
    query: args.query,
    category: args.category,
    minPrice: args.minPrice,
    maxPrice: args.maxPrice,
    minRating: args.minRating,
    limit: args.limit || 6,
    page: args.page || 1,
  });

  return {
    success: true,
    total: res.total,
    page: res.page,
    totalPages: res.totalPages,
    products: res.items.map(toCardProduct),
    uiCardType: "product_list",
  };
};

export const getProductDetailsTool = async (args) => {
  const ref = args.productId || args.productName;
  const { match, candidates } = await findProductByIdOrName(ref);

  if (!match && candidates.length > 1) {
    return {
      success: false,
      needsClarification: true,
      message: "Multiple products matched your request. Please specify which product you mean.",
      candidates: candidates.map(toCardProduct),
      uiCardType: "product_list",
    };
  }

  if (!match) {
    return {
      success: false,
      message: `No product found matching "${ref}".`,
    };
  }

  return {
    success: true,
    product: {
      ...toCardProduct(match),
      description: match.description,
      tags: match.tags || [],
      reviews: match.reviews || [],
    },
    products: [toCardProduct(match)],
    uiCardType: "product_list",
  };
};

export const filterProductsTool = async (args) => {
  const res = await searchAndFilterProducts(args);
  return {
    success: true,
    total: res.total,
    page: res.page,
    totalPages: res.totalPages,
    products: res.items.map(toCardProduct),
    uiCardType: "product_list",
  };
};

export const compareProductsTool = async (args) => {
  const resolved = [];
  const missing = [];

  for (const ident of args.productIdentifiers) {
    const { match, candidates } = await findProductByIdOrName(ident);
    if (match) {
      resolved.push(match);
    } else if (candidates.length > 0) {
      resolved.push(candidates[0]);
    } else {
      missing.push(ident);
    }
  }

  if (resolved.length < 2) {
    return {
      success: false,
      message: `Need at least 2 valid products to compare. Could not find: ${missing.join(", ")}`,
    };
  }

  const comparison = resolved.map((p) => ({
    ...toCardProduct(p),
    description: p.description,
    valueScore: Number(((p.rating || 4) * 20 + (p.discountPercent || 0) * 0.4).toFixed(1)),
  }));

  return {
    success: true,
    comparison,
    missing,
    uiCardType: "product_comparison",
  };
};

export const checkProductAvailabilityTool = async (args) => {
  const ref = args.productId || args.productName;
  const requestedQty = args.quantity || 1;
  const { match, candidates } = await findProductByIdOrName(ref);

  if (!match && candidates.length > 1) {
    return {
      success: false,
      needsClarification: true,
      message: "Multiple matching products found. Please specify which product to check.",
      candidates: candidates.map(toCardProduct),
      uiCardType: "product_list",
    };
  }

  if (!match) {
    return { success: false, message: `Product "${ref}" was not found in the catalog.` };
  }

  const available = match.countInStock >= requestedQty;
  return {
    success: true,
    productId: match.id,
    title: match.title,
    inStock: match.inStock,
    countInStock: match.countInStock,
    requestedQuantity: requestedQty,
    canFulfillRequestedQuantity: available,
    price: match.price,
  };
};

export const getProductReviewsTool = async (args) => {
  const ref = args.productId || args.productName;
  const { match } = await findProductByIdOrName(ref);
  if (!match) {
    return { success: false, message: `Product "${ref}" was not found.` };
  }

  return {
    success: true,
    productId: match.id,
    title: match.title,
    averageRating: match.rating,
    reviewsCount: match.reviewsCount,
    reviews: match.reviews || [],
    note:
      match.reviews?.length > 0
        ? "Verified customer reviews retrieved from database."
        : "Aggregate rating and review count retrieved; detailed written review text is not available for this catalog item.",
  };
};

export const getProductCategoriesTool = async () => {
  const categories = await getProductCategoriesList();
  return {
    success: true,
    categories,
  };
};

export const getLatestProductsTool = async (args) => {
  const res = await searchAndFilterProducts({
    category: args.category,
    sort: "newest",
    limit: args.limit || 6,
  });
  return {
    success: true,
    total: res.total,
    products: res.items.map(toCardProduct),
    uiCardType: "product_list",
  };
};

export const getDiscountedProductsTool = async (args) => {
  const res = await searchAndFilterProducts({
    category: args.category,
    discountedOnly: true,
    sort: "discount",
    limit: args.limit || 6,
  });
  return {
    success: true,
    total: res.total,
    products: res.items.map(toCardProduct),
    uiCardType: "product_list",
  };
};

export const getProductRecommendationsTool = async (args, context) => {
  const preferredCategories = new Set();
  const preferredBrands = new Set();
  const excludeTitles = new Set();

  if (args.category) preferredCategories.add(args.category.toLowerCase());

  // Use ONLY authorized authenticated user signals
  if (context?.user?._id && mongoose.connection.readyState === 1) {
    try {
      const [userDoc, cartDoc, orders] = await Promise.all([
        User.findById(context.user._id).populate("wishlist", "category brand name").lean(),
        Cart.findOne({ user: context.user._id }).populate("items.product", "category brand name").lean(),
        Order.find({ user: context.user._id }).sort("-createdAt").limit(5).lean(),
      ]);

      for (const w of userDoc?.wishlist || []) {
        if (w.category) preferredCategories.add(String(w.category).toLowerCase());
        if (w.brand) preferredBrands.add(String(w.brand).toLowerCase());
        if (w.name) excludeTitles.add(String(w.name).toLowerCase());
      }
      for (const cw of userDoc?.catalogWishlist || []) {
        if (cw.category) preferredCategories.add(String(cw.category).toLowerCase());
        if (cw.brand) preferredBrands.add(String(cw.brand).toLowerCase());
        if (cw.title) excludeTitles.add(String(cw.title).toLowerCase());
      }
      for (const ci of cartDoc?.items || []) {
        if (ci.category || ci.product?.category) {
          preferredCategories.add(String(ci.category || ci.product.category).toLowerCase());
        }
        if (ci.title || ci.product?.name) {
          excludeTitles.add(String(ci.title || ci.product.name).toLowerCase());
        }
      }
      for (const ord of orders || []) {
        for (const oi of ord.orderItems || []) {
          if (oi.name) excludeTitles.add(String(oi.name).toLowerCase());
        }
      }
    } catch {
      // Proceed gracefully with conversation preferences
    }
  }

  const targetCategory = args.category || Array.from(preferredCategories)[0] || "";
  const res = await searchAndFilterProducts({
    query: args.preferences || "",
    category: targetCategory,
    maxPrice: args.budgetMax,
    minRating: 4.0,
    inStockOnly: true,
    sort: "rating",
    limit: Math.min((args.limit || 5) + 4, 15),
  });

  const filtered = res.items.filter((p) => !excludeTitles.has(p.title.toLowerCase()));
  const finalItems = (filtered.length > 0 ? filtered : res.items).slice(0, args.limit || 5);

  const recommendations = finalItems.map((p) => {
    const reasons = [];
    if (args.budgetMax && p.price <= args.budgetMax) reasons.push(`fits within your ₹${args.budgetMax.toLocaleString()} budget`);
    if (preferredCategories.has(p.category.toLowerCase())) reasons.push(`matches your interest in ${p.category.replace(/-/g, " ")}`);
    if (preferredBrands.has(p.brand.toLowerCase())) reasons.push(`from ${p.brand}, a brand you've saved`);
    if (p.rating >= 4.5) reasons.push(`highly rated (${p.rating}★)`);
    if (p.discountPercent > 0) reasons.push(`${p.discountPercent}% discount available`);
    if (reasons.length === 0) reasons.push("in stock and top-rated in the MyZon catalog");

    return {
      ...toCardProduct(p),
      matchReason: reasons.join(", "),
    };
  });

  return {
    success: true,
    personalizedForUser: Boolean(context?.user?._id),
    recommendations,
    products: recommendations,
    uiCardType: "product_list",
  };
};
