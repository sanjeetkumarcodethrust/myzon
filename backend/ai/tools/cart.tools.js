import mongoose from "mongoose";
import Cart from "../../models/Cart.js";
import Product from "../../models/Product.js";
import { findProductByIdOrName } from "../services/catalog.service.js";

const requireAuth = (context) => {
  if (!context?.user?._id) {
    return {
      success: false,
      requiresAuth: true,
      message: "Please sign in to access or update your shopping cart.",
    };
  }
  return null;
};

const formatCartResponse = async (cart) => {
  if (cart && typeof cart.populate === "function") {
    await cart.populate("items.product", "name images price countInStock discountPrice brand category");
  }

  const items = (cart?.items || []).map((item) => {
    const prod = item.product;
    const isMongoProd = prod && typeof prod === "object" && prod.name;
    const title = isMongoProd ? prod.name : item.title || "Product";
    const image = isMongoProd ? prod.images?.[0] || "" : item.image || "";
    const brand = isMongoProd ? prod.brand || "" : item.brand || "";
    const category = isMongoProd ? prod.category || "" : item.category || "";
    const unitPrice = Number(item.price) || 0;
    const quantity = Number(item.quantity) || 1;

    return {
      itemId: String(item._id),
      productId: isMongoProd ? String(prod._id) : item.catalogId ? String(item.catalogId) : "",
      catalogId: item.catalogId || null,
      title,
      brand,
      category,
      image,
      price: unitPrice,
      quantity,
      subtotal: unitPrice * quantity,
    };
  });

  const subtotal = items.reduce((acc, i) => acc + i.subtotal, 0);
  const discount = Number(cart?.discount) || 0;
  const total = Math.max(0, subtotal - discount);
  const totalItems = items.reduce((acc, i) => acc + i.quantity, 0);

  return {
    items,
    totalItems,
    subtotal,
    discount,
    total,
  };
};

export const getCartTool = async (_args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  let cart = await Cart.findOne({ user: context.user._id });
  if (!cart) {
    cart = await Cart.create({ user: context.user._id, items: [] });
  }
  const formatted = await formatCartResponse(cart);

  return {
    success: true,
    ...formatted,
  };
};

export const getCartTotalTool = async (_args, context) => {
  const res = await getCartTool({}, context);
  if (!res.success) return res;
  return {
    success: true,
    totalItems: res.totalItems,
    subtotal: res.subtotal,
    discount: res.discount,
    total: res.total,
  };
};

export const addToCartTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const ref = args.productId || args.productName;
  const quantity = Math.min(Math.max(1, Number(args.quantity) || 1), 20);
  const { match, candidates } = await findProductByIdOrName(ref);

  if (!match && candidates.length > 1) {
    return {
      success: false,
      needsClarification: true,
      message: "Multiple products matched. Please ask the user which exact product they want to add to cart.",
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

  if (!match.inStock || match.countInStock < quantity) {
    return {
      success: false,
      message: `Insufficient stock for "${match.title}". Available stock: ${match.countInStock}.`,
    };
  }

  let cart = await Cart.findOne({ user: context.user._id });
  if (!cart) cart = new Cart({ user: context.user._id, items: [] });

  let isMongo = Boolean(match.mongoId && mongoose.isValidObjectId(match.mongoId));
  if (isMongo) {
    const dbProd = await Product.findById(match.mongoId).lean();
    if (!dbProd) isMongo = false;
  }

  const existingIndex = cart.items.findIndex((i) =>
    isMongo
      ? i.product && i.product.toString() === match.mongoId
      : i.catalogId !== undefined && i.catalogId !== null && Number(i.catalogId) === Number(match.catalogId)
  );

  if (existingIndex >= 0) {
    cart.items[existingIndex].quantity = Math.min(cart.items[existingIndex].quantity + quantity, match.countInStock);
    cart.items[existingIndex].price = match.price;
  } else {
    cart.items.push({
      product: isMongo ? match.mongoId : undefined,
      catalogId: match.catalogId ?? undefined,
      title: match.title,
      image: match.image,
      brand: match.brand,
      category: match.category,
      quantity,
      price: match.price,
    });
  }

  await cart.save();
  const formatted = await formatCartResponse(cart);

  return {
    success: true,
    message: `Added ${quantity} × ${match.title} to your cart.`,
    addedItem: {
      id: match.catalogId || match.id,
      title: match.title,
      brand: match.brand,
      category: match.category,
      price: match.price,
      originalPrice: match.originalPrice,
      image: match.image,
      qty: quantity,
    },
    ...formatted,
    clientAction: {
      type: "cart_add",
      product: {
        id: match.catalogId || match.id,
        title: match.title,
        brand: match.brand,
        category: match.category,
        price: match.price,
        originalPrice: match.originalPrice,
        image: match.image,
      },
      quantity,
    },
  };
};

const findCartItemIndex = (cart, { itemId, productId, productName }) => {
  return cart.items.findIndex((item) => {
    if (itemId && String(item._id) === String(itemId)) return true;
    if (productId) {
      if (item.product && String(item.product._id || item.product) === String(productId)) return true;
      if (item.catalogId !== undefined && String(item.catalogId) === String(productId)) return true;
    }
    if (productName) {
      const title = String(item.product?.name || item.title || "").toLowerCase();
      if (title.includes(String(productName).trim().toLowerCase())) return true;
    }
    return false;
  });
};

export const updateCartQuantityTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const cart = await Cart.findOne({ user: context.user._id });
  if (cart && typeof cart.populate === "function") {
    await cart.populate("items.product", "name countInStock");
  }
  if (!cart || cart.items.length === 0) {
    return { success: false, message: "Your cart is currently empty." };
  }

  const idx = findCartItemIndex(cart, args);
  if (idx < 0) {
    return { success: false, message: "That item was not found in your cart." };
  }

  const targetItem = cart.items[idx];
  const maxStock = targetItem.product?.countInStock ?? 20;
  const nextQty = Math.min(Number(args.quantity), maxStock);
  targetItem.quantity = nextQty;
  await cart.save();

  const formatted = await formatCartResponse(cart);
  const clientProductId = targetItem.catalogId || String(targetItem.product?._id || targetItem.product || "");

  return {
    success: true,
    message: `Updated quantity for "${targetItem.product?.name || targetItem.title}" to ${nextQty}.`,
    ...formatted,
    clientAction: {
      type: "cart_update",
      productId: clientProductId,
      quantity: nextQty,
    },
  };
};

export const removeFromCartTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const cart = await Cart.findOne({ user: context.user._id });
  if (cart && typeof cart.populate === "function") {
    await cart.populate("items.product", "name");
  }
  if (!cart || cart.items.length === 0) {
    return { success: false, message: "Your cart is already empty." };
  }

  const idx = findCartItemIndex(cart, args);
  if (idx < 0) {
    return { success: false, message: "That item was not found in your cart." };
  }

  const removed = cart.items[idx];
  const removedName = removed.product?.name || removed.title || "Item";
  const clientProductId = removed.catalogId || String(removed.product?._id || removed.product || "");
  cart.items.splice(idx, 1);
  await cart.save();

  const formatted = await formatCartResponse(cart);
  return {
    success: true,
    message: `Removed "${removedName}" from your cart.`,
    ...formatted,
    clientAction: {
      type: "cart_remove",
      productId: clientProductId,
    },
  };
};

export const clearCartTool = async (args, context) => {
  const authErr = requireAuth(context);
  if (authErr) return authErr;

  const cart = await Cart.findOne({ user: context.user._id });
  const itemCount = cart?.items?.length || 0;
  if (itemCount === 0) {
    return { success: false, message: "Your cart is already empty." };
  }

  if (!context.confirmedAction) {
    return {
      success: false,
      requiresConfirmation: true,
      actionType: "clearCart",
      validatedParams: { reason: args.reason || "User requested to clear cart" },
      summary: `Clear all ${itemCount} item(s) from your shopping cart?`,
      message: `Confirmation required before clearing ${itemCount} item(s) from your cart.`,
    };
  }

  await Cart.findOneAndUpdate({ user: context.user._id }, { items: [], discount: 0 });
  return {
    success: true,
    message: "Your shopping cart has been cleared.",
    items: [],
    totalItems: 0,
    subtotal: 0,
    discount: 0,
    total: 0,
    clientAction: { type: "cart_clear" },
  };
};
