import { retrieveKnowledge } from "../services/rag.service.js";

const runKnowledgeLookup = async (category, defaultQuery, userQuestion) => {
  const chunks = await retrieveKnowledge({
    query: userQuestion || defaultQuery,
    category,
    topK: 3,
  });

  return {
    success: true,
    category,
    excerpts: chunks.map((c) => ({
      title: c.title,
      source: c.source,
      content: c.content,
      score: c.score,
    })),
    citations: chunks.map((c) => ({
      title: c.title,
      source: c.source,
      category: c.category,
    })),
  };
};

export const getApplicationFeaturesTool = (args) =>
  runKnowledgeLookup("features", "MyZon application features OTP tracking vault", args.question);

export const getReturnPolicyTool = (args) =>
  runKnowledgeLookup("return_policy", "7 day return exchange policy eligibility", args.question);

export const getRefundPolicyTool = (args) =>
  runKnowledgeLookup("refund_policy", "refund cancellation policy timeline", args.question);

export const getShippingPolicyTool = (args) =>
  runKnowledgeLookup("shipping_policy", "shipping express delivery OTP free delivery", args.question);

export const getPaymentMethodsTool = (args) =>
  runKnowledgeLookup("payment_methods", "payment methods COD UPI card net banking", args.question);

export const getFrequentlyAskedQuestionsTool = (args) =>
  runKnowledgeLookup("", args.question || "FAQ track order cancel return OTP", args.question);

export const getSupportInformationTool = (args) =>
  runKnowledgeLookup("support", "customer support concierge help", args.question);
