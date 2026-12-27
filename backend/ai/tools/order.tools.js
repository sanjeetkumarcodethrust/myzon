import mongoose from "mongoose";
import Order from "../../models/Order.js";

const RETURN_WINDOW_DAYS = 7;
const CANCELLABLE_STATUSES = new Set(["Pending", "Processing"]);

const findOrderScoped = async (rawOrderId) => {
  const cleanId = String(rawOrderId || "").replace(/^#/, "").trim();
  if (!cleanId) return { cleanId: "", order: null };

  const escaped = cleanId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`^${escaped}$`, "i");
  const isObjId = mongoose.isValidObjectId(cleanId);

  const order = await Order.findOne({
    $or: [
      { customOrderId: regex },
      { trackingNumber: regex },
      ...(isObjId ? [{ _id: cleanId }] : []),
    ],
  });

  return { cleanId, order };
};

const isOrderOwner = (order, user) => {
  if (!order || !user) return false;
  if (user.role === "admin") return true;
  if (!order.user) return false;
  return order.user.toString() === user._id.toString();
};

const formatOrderSummary = (order, includePrivateDetails = true) => {
  const base = {
    orderId: order.customOrderId || String(order._id),
    mongoId: String(order._id),
    status: order.status,
    trackingNumber: order.trackingNumber || "",
    totalPrice: order.totalPrice,
    paymentMethod: order.paymentMethod,
    isPaid: Boolean(order.isPaid),
    isDelivered: Boolean(order.isDelivered),
    deliveredAt: order.deliveredAt || null,
    createdAt: order.createdAt,
    returnRequest: order.returnRequest || { status: "None" },
    items: (order.orderItems || []).map((i) => ({
      name: i.name,
      quantity: i.quantity,
      price: i.price,
      image: i.image,
    })),
  };

  if (includePrivateDetails) {
    base.shippingAddress = {
      name: order.shippingAddress?.name || "",
      city: order.shippingAddress?.city || "",
      pincode: order.shippingAddress?.pincode || order.shippingAddress?.zip || "",
      country: order.shippingAddress?.country || "India",
    };
  }
  return base;
};

export const getUserOrdersTool = async (_args, context) => {
  if (!context?.user?._id) {
    return {
      success: false,
      requiresAuth: true,
      message: "Please sign in to view your orders.",
    };
  }

  const orders = await Order.find({ user: context.user._id }).sort("-createdAt").limit(20);
  const formatted = orders.map((o) => formatOrderSummary(o, true));
  return {
    success: true,
    total: formatted.length,
    orders: formatted,
    uiCardType: "order_list",
  };
};

export const getOrderDetailsTool = async (args, context) => {
  if (!context?.user?._id) {
    return {
      success: false,
      requiresAuth: true,
      message: "Please sign in to inspect order details.",
    };
  }

  const { cleanId, order } = await findOrderScoped(args.orderId);
  if (!order) {
    return { success: false, message: `Order #${cleanId} was not found.` };
  }

  if (!isOrderOwner(order, context.user)) {
    return {
      success: false,
      unauthorized: true,
      message: "You are not authorized to access another user's order.",
    };
  }

  const summary = formatOrderSummary(order, true);
  return {
    success: true,
    order: summary,
    orders: [summary],
    uiCardType: "order_tracking",
  };
};

export const trackOrderTool = async (args, context) => {
  const { cleanId, order } = await findOrderScoped(args.orderId);
  if (!order) {
    return {
      success: false,
      message: `No order found matching #${cleanId}.`,
    };
  }

  // If the order belongs to a user account, enforce ownership before exposing shipping details
  if (order.user && !isOrderOwner(order, context?.user)) {
    if (!context?.user?._id) {
      return {
        success: false,
        requiresAuth: true,
        message: "Please sign in to track this private order.",
      };
    }
    return {
      success: false,
      unauthorized: true,
      message: "You are not authorized to view another user's order.",
    };
  }

  const summary = formatOrderSummary(order, Boolean(context?.user?._id));
  return {
    success: true,
    order: summary,
    orders: [summary],
    uiCardType: "order_tracking",
  };
};

export const checkCancellationEligibilityTool = async (args, context) => {
  if (!context?.user?._id) {
    return { success: false, requiresAuth: true, message: "Please sign in to check order cancellation eligibility." };
  }

  const { cleanId, order } = await findOrderScoped(args.orderId);
  if (!order) return { success: false, message: `Order #${cleanId} was not found.` };
  if (!isOrderOwner(order, context.user)) {
    return { success: false, unauthorized: true, message: "You are not authorized to access this order." };
  }

  const eligible = CANCELLABLE_STATUSES.has(order.status);
  return {
    success: true,
    orderId: order.customOrderId || String(order._id),
    currentStatus: order.status,
    eligible,
    reason: eligible
      ? `Order #${order.customOrderId || order._id} is currently "${order.status}" and has not shipped yet, so it can be cancelled.`
      : `Order #${order.customOrderId || order._id} cannot be cancelled because its status is "${order.status}".`,
  };
};

export const cancelOrderTool = async (args, context) => {
  if (!context?.user?._id) {
    return { success: false, requiresAuth: true, message: "Please sign in to cancel an order." };
  }

  const { cleanId, order } = await findOrderScoped(args.orderId);
  if (!order) return { success: false, message: `Order #${cleanId} was not found.` };
  if (!isOrderOwner(order, context.user)) {
    return { success: false, unauthorized: true, message: "You are not authorized to cancel this order." };
  }

  if (!CANCELLABLE_STATUSES.has(order.status)) {
    return {
      success: false,
      message: `Order #${order.customOrderId || order._id} cannot be cancelled because it is already "${order.status}".`,
    };
  }

  const displayId = order.customOrderId || String(order._id);
  if (!context.confirmedAction) {
    return {
      success: false,
      requiresConfirmation: true,
      actionType: "cancelOrder",
      validatedParams: {
        orderId: displayId,
        reason: args.reason || "Customer requested cancellation via MyZon AI",
      },
      summary: `Cancel Order #${displayId} (₹${Number(order.totalPrice || 0).toLocaleString()}, status: ${order.status})?`,
      message: `Confirmation required to cancel Order #${displayId}.`,
    };
  }

  order.status = "Cancelled";
  await order.save();

  const summary = formatOrderSummary(order, true);
  return {
    success: true,
    message: `Order #${displayId} has been cancelled.`,
    order: summary,
    orders: [summary],
    uiCardType: "order_tracking",
  };
};

export const checkReturnEligibilityTool = async (args, context) => {
  if (!context?.user?._id) {
    return { success: false, requiresAuth: true, message: "Please sign in to check return eligibility." };
  }

  const { cleanId, order } = await findOrderScoped(args.orderId);
  if (!order) return { success: false, message: `Order #${cleanId} was not found.` };
  if (!isOrderOwner(order, context.user)) {
    return { success: false, unauthorized: true, message: "You are not authorized to access this order." };
  }

  const displayId = order.customOrderId || String(order._id);
  if (order.returnRequest?.status && order.returnRequest.status !== "None") {
    return {
      success: true,
      orderId: displayId,
      eligible: false,
      returnStatus: order.returnRequest.status,
      reason: `A return request (${order.returnRequest.status}) already exists for Order #${displayId}.`,
    };
  }

  if (!order.isDelivered && order.status !== "Delivered") {
    return {
      success: true,
      orderId: displayId,
      eligible: false,
      currentStatus: order.status,
      reason: `Order #${displayId} is currently "${order.status}" and has not been delivered yet. Returns are available within ${RETURN_WINDOW_DAYS} days after delivery.`,
    };
  }

  const deliveredDate = new Date(order.deliveredAt || order.updatedAt || order.createdAt);
  const daysSinceDelivery = (Date.now() - deliveredDate.getTime()) / (24 * 60 * 60 * 1000);
  const eligible = daysSinceDelivery <= RETURN_WINDOW_DAYS;

  return {
    success: true,
    orderId: displayId,
    eligible,
    deliveredAt: deliveredDate.toISOString(),
    daysSinceDelivery: Math.floor(daysSinceDelivery),
    returnWindowDays: RETURN_WINDOW_DAYS,
    reason: eligible
      ? `Order #${displayId} was delivered within the ${RETURN_WINDOW_DAYS}-day return window and is eligible for a return.`
      : `Order #${displayId} was delivered ${Math.floor(daysSinceDelivery)} days ago, outside MyZon's ${RETURN_WINDOW_DAYS}-day return window.`,
  };
};

export const requestReturnTool = async (args, context) => {
  if (!context?.user?._id) {
    return { success: false, requiresAuth: true, message: "Please sign in to submit a return request." };
  }

  const eligibility = await checkReturnEligibilityTool({ orderId: args.orderId }, context);
  if (!eligibility.success) return eligibility;
  if (!eligibility.eligible) {
    return { success: false, message: eligibility.reason };
  }

  const { order } = await findOrderScoped(args.orderId);
  const displayId = order.customOrderId || String(order._id);

  if (!context.confirmedAction) {
    return {
      success: false,
      requiresConfirmation: true,
      actionType: "requestReturn",
      validatedParams: {
        orderId: displayId,
        reason: args.reason,
      },
      summary: `Submit a return request for delivered Order #${displayId} (Reason: "${args.reason}")?`,
      message: `Confirmation required to submit return request for Order #${displayId}.`,
    };
  }

  order.returnRequest = {
    status: "Requested",
    reason: args.reason,
    requestedAt: new Date(),
  };
  await order.save();

  const summary = formatOrderSummary(order, true);
  return {
    success: true,
    message: `Return request submitted for Order #${displayId}. Pickup verification will be scheduled under MyZon's 7-day doorstep return policy.`,
    order: summary,
    orders: [summary],
    uiCardType: "order_tracking",
  };
};
