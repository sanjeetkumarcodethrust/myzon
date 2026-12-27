import mongoose from "mongoose";
import User from "../../models/User.js";
import Product from "../../models/Product.js";
import { findProductByIdOrName } from "../services/catalog.service.js";

const requireAuth = (context) => {
  if (!context?.user?._id) {
    return {
      success: false,
      requiresAuth: true,
      message: "Please sign in to access or update your wishlist.",
    };
  }
  return null;
};

const formatWishlist = (userDoc) => {
  const mongoItems = (userDoc.wishlist || []).map((p) => ({
    id: String(p._id),
    title: p.name,
    brand: p.brand || "",
    category: p.category || "",
    price: p.discountPrice > 0 ? p.discountPrice : p.price,
    originalPrice: p.price,
    image: p.images?.[0] || "",
    rating: p.rating || 0,
    inStock: (p.countInStock ?? 0) > 0,
  }));

  const catalogItems = (userDoc.catalogWishlist || []).map((c) => ({
    id: String(c.catalogId),
    catalogId: c.catalogId,
    title: c.title,
    brand: c.brand || "",
    category: c.category || "",
    price: c.price,
    originalPrice: c.originalPrice || c.price,
    image: c.image || "",
    rating: c.rating || 4.5,
    inStock: true,
  }));

  return [...mongoItems, ...catalogItems];
};

export const getWishlistTool = async (_args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const user = await User.findById(context.user._id).populate(
    "wishlist",
    "name images price discountPrice rating countInStock category brand"
  );
  if (!user) return { success: false, message: "User account not found." };

  const items = formatWishlist(user);
  return {
    success: true,
    total: items.length,
    products: items,
    uiCardType: items.length > 0 ? "product_list" : undefined,
  };
};

export const addToWishlistTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const ref = args.productId || args.productName;
  const { match, candidates } = await findProductByIdOrName(ref);

  if (!match && candidates.length > 1) {
    return {
      success: false,
      needsClarification: true,
      message: "Multiple products matched. Please specify which product you want to save to your wishlist.",
      candidates: candidates.map((p) => ({
        id: p.id,
        title: p.title,
        brand: p.brand,
        price: p.price,
        image: p.image,
      })),
      uiCardType: "product_list",
    };
  }

  if (!match) {
    return { success: false, message: `Product "${ref}" was not found.` };
  }

  const user = await User.findById(context.user._id);
  if (!user) return { success: false, message: "User account not found." };

  let isMongo = Boolean(match.mongoId && mongoose.isValidObjectId(match.mongoId));
  if (isMongo) {
    const dbProd = await Product.findById(match.mongoId).lean();
    if (!dbProd) isMongo = false;
  }

  if (isMongo) {
    const exists = user.wishlist.some((id) => id.toString() === match.mongoId);
    if (!exists) user.wishlist.push(match.mongoId);
  } else {
    const exists = (user.catalogWishlist || []).some((c) => Number(c.catalogId) === Number(match.catalogId));
    if (!exists) {
      user.catalogWishlist = user.catalogWishlist || [];
      user.catalogWishlist.push({
        catalogId: match.catalogId,
        title: match.title,
        brand: match.brand,
        category: match.category,
        price: match.price,
        originalPrice: match.originalPrice,
        image: match.image,
        rating: match.rating,
        reviews: match.reviewsCount,
        discount: match.discount,
      });
    }
  }

  await user.save();

  return {
    success: true,
    message: `Saved "${match.title}" to your wishlist.`,
    clientAction: {
      type: "wishlist_add",
      product: {
        id: match.catalogId || match.id,
        title: match.title,
        brand: match.brand,
        category: match.category,
        price: match.price,
        originalPrice: match.originalPrice,
        image: match.image,
        rating: match.rating,
        reviews: match.reviewsCount,
        discount: match.discount,
      },
    },
  };
};

export const removeFromWishlistTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const ref = args.productId || args.productName;
  const user = await User.findById(context.user._id).populate("wishlist", "name");
  if (!user) return { success: false, message: "User account not found." };

  let removedTitle = "";
  let clientProductId = ref;

  const mongoIdx = user.wishlist.findIndex((p) => {
    const idMatch = String(p._id) === String(ref);
    const nameMatch = p.name && p.name.toLowerCase().includes(String(ref).toLowerCase());
    return idMatch || nameMatch;
  });

  if (mongoIdx >= 0) {
    removedTitle = user.wishlist[mongoIdx].name || ref;
    clientProductId = String(user.wishlist[mongoIdx]._id);
    user.wishlist.splice(mongoIdx, 1);
  } else {
    const catIdx = (user.catalogWishlist || []).findIndex((c) => {
      const idMatch = String(c.catalogId) === String(ref);
      const nameMatch = c.title && c.title.toLowerCase().includes(String(ref).toLowerCase());
      return idMatch || nameMatch;
    });
    if (catIdx >= 0) {
      removedTitle = user.catalogWishlist[catIdx].title || ref;
      clientProductId = user.catalogWishlist[catIdx].catalogId;
      user.catalogWishlist.splice(catIdx, 1);
    }
  }

  if (!removedTitle) {
    return { success: false, message: `"${ref}" was not found in your wishlist.` };
  }

  await user.save();
  return {
    success: true,
    message: `Removed "${removedTitle}" from your wishlist.`,
    clientAction: {
      type: "wishlist_remove",
      productId: clientProductId,
    },
  };
};
