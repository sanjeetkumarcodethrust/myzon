import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import Product from "../../models/Product.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const JSON_CATALOG_PATH = path.resolve(__dirname, "../../../frontend/src/data/products.json");

const AUDIO_KEYWORDS_REGEX = /\b(headphone|headphones|earphone|earphones|earbud|earbuds|airpods|headset)\b/i;

let cachedJsonProducts = null;
let categoryCache = { data: null, expiresAt: 0 };

const parseDiscountPercent = (discountStr, price, originalPrice) => {
  if (originalPrice && price && originalPrice > price) {
    return Math.round(((originalPrice - price) / originalPrice) * 100);
  }
  const match = String(discountStr || "").match(/(\d+)/);
  return match ? Number(match[1]) : 0;
};

const normalizeJsonProduct = (item) => {
  const price = Number(item.price) || 0;
  const originalPrice = Number(item.originalPrice) || price;
  return {
    id: String(item.id),
    catalogId: Number(item.id),
    mongoId: null,
    source: "catalog",
    title: item.title || "Product",
    brand: item.brand || "Myzon",
    category: item.category || "other",
    price,
    originalPrice,
    discountPercent: parseDiscountPercent(item.discount, price, originalPrice),
    discount: item.discount || (originalPrice > price ? `-${Math.round(((originalPrice - price) / originalPrice) * 100)}%` : "0%"),
    rating: Number(item.rating) || 4.5,
    reviewsCount: item.reviews || "100+",
    reviews: [],
    image: item.image || "",
    images: item.image ? [item.image] : [],
    description: `${item.brand || "Myzon"} ${item.title} in ${String(item.category || "").replace(/-/g, " ")}.`,
    countInStock: item.countInStock ?? 25,
    inStock: (item.countInStock ?? 25) > 0,
    isFeatured: Number(item.id) <= 24 || Number(item.id) >= 4025,
    specifications: item.specifications || [],
    tags: item.tags || [],
  };
};

const normalizeMongoProduct = (doc) => {
  const price = doc.discountPrice > 0 ? Number(doc.discountPrice) : Number(doc.price) || 0;
  const originalPrice = Number(doc.price) || price;
  return {
    id: String(doc._id),
    catalogId: null,
    mongoId: String(doc._id),
    source: "mongodb",
    title: doc.name,
    brand: doc.brand || "Myzon",
    category: String(doc.category || "other").toLowerCase(),
    price,
    originalPrice,
    discountPercent: parseDiscountPercent("", price, originalPrice),
    discount: originalPrice > price ? `-${Math.round(((originalPrice - price) / originalPrice) * 100)}%` : "0%",
    rating: Number(doc.rating) || 0,
    reviewsCount: String(doc.numReviews || doc.reviews?.length || 0),
    reviews: (doc.reviews || []).map((r) => ({
      name: r.name,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
    })),
    image: doc.images?.[0] || "",
    images: doc.images || [],
    description: doc.description || "",
    countInStock: Number(doc.countInStock ?? 0),
    inStock: Number(doc.countInStock ?? 0) > 0,
    isFeatured: Boolean(doc.isFeatured),
    specifications: (doc.specifications || []).map((s) => ({ key: s.key, value: s.value })),
    tags: doc.tags || [],
    slug: doc.slug,
  };
};

export const loadJsonCatalog = () => {
  if (cachedJsonProducts) return cachedJsonProducts;
  try {
    const raw = fs.readFileSync(JSON_CATALOG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    cachedJsonProducts = Array.isArray(parsed) ? parsed.map(normalizeJsonProduct) : [];
  } catch (err) {
    console.warn("Catalog JSON load warning:", err.message);
    cachedJsonProducts = [];
  }
  return cachedJsonProducts;
};

export const setJsonCatalogOverrideForTests = (items) => {
  cachedJsonProducts = Array.isArray(items) ? items.map(normalizeJsonProduct) : null;
  categoryCache = { data: null, expiresAt: 0 };
};

const getAllCatalogProducts = async () => {
  const jsonItems = loadJsonCatalog();
  if (mongoose.connection.readyState !== 1) {
    return jsonItems;
  }

  try {
    const mongoDocs = await Product.find({}).lean();
    if (!mongoDocs.length) return jsonItems;
    const mongoItems = mongoDocs.map(normalizeMongoProduct);
    return [...mongoItems, ...jsonItems];
  } catch {
    return jsonItems;
  }
};

const matchesQuery = (product, rawQuery) => {
  if (!rawQuery) return true;
  const q = String(rawQuery).trim().toLowerCase();
  if (!q) return true;

  const title = (product.title || "").toLowerCase();
  const brand = (product.brand || "").toLowerCase();
  const category = (product.category || "").toLowerCase().replace(/-/g, " ");
  const desc = (product.description || "").toLowerCase();
  const tags = (product.tags || []).join(" ").toLowerCase();

  // Smartphone-safe search matching (prevents "phone" matching "Headphones")
  if (/\b(smart\s*phones?|mobile\s*phones?|phones?)\b/i.test(q) && !AUDIO_KEYWORDS_REGEX.test(q)) {
    if (AUDIO_KEYWORDS_REGEX.test(title)) return false;
    if (/^phones?$/i.test(q)) {
      return /\bphones?\b/i.test(title) || category.includes("smartphone") || product.category === "smartphones";
    }
    if (/^smart\s*phones?$/i.test(q)) {
      return /\bsmart\s*phones?\b/i.test(title) || /\bmobile\s*phones?\b/i.test(title) || product.category === "smartphones";
    }
  }

  // Support multi-word queries cleanly
  const tokens = q.split(/\s+/).filter(Boolean);
  const fullText = `${title} ${brand} ${category} ${desc} ${tags}`;
  if (fullText.includes(q)) return true;
  return tokens.every((tok) => fullText.includes(tok));
};

const normalizeCategoryInput = (cat) => {
  if (!cat) return "";
  const lower = String(cat).trim().toLowerCase();
  const aliases = {
    smartphone: "smartphones",
    "smart phones": "smartphones",
    phones: "smartphones",
    mobile: "smartphones",
    mobiles: "smartphones",
    pooja: "pooja-samagri",
    "pooja samagri": "pooja-samagri",
    "home & kitchen": "home-kitchen",
    "home and kitchen": "home-kitchen",
    "beauty & health": "beauty-health",
    "sports & outdoors": "sports-outdoors",
    "toys & games": "toys-games",
    "books & stationery": "books-stationery",
  };
  return aliases[lower] || lower.replace(/\s+/g, "-");
};

export const searchAndFilterProducts = async ({
  query = "",
  category = "",
  brand = "",
  minPrice,
  maxPrice,
  minRating,
  inStockOnly = false,
  discountedOnly = false,
  sort = "relevance",
  page = 1,
  limit = 8,
} = {}) => {
  const all = await getAllCatalogProducts();
  const normCat = normalizeCategoryInput(category);
  const normBrand = String(brand || "").trim().toLowerCase();

  let results = all.filter((p) => {
    if (query && !matchesQuery(p, query)) return false;
    if (normCat && p.category.toLowerCase().replace(/\s+/g, "-") !== normCat && !p.category.toLowerCase().includes(normCat)) {
      return false;
    }
    if (normBrand && !p.brand.toLowerCase().includes(normBrand)) return false;
    if (minPrice !== undefined && minPrice !== null && p.price < Number(minPrice)) return false;
    if (maxPrice !== undefined && maxPrice !== null && p.price > Number(maxPrice)) return false;
    if (minRating !== undefined && minRating !== null && p.rating < Number(minRating)) return false;
    if (inStockOnly && !p.inStock) return false;
    if (discountedOnly && p.discountPercent <= 0) return false;
    return true;
  });

  if (sort === "price_asc") {
    results.sort((a, b) => a.price - b.price);
  } else if (sort === "price_desc") {
    results.sort((a, b) => b.price - a.price);
  } else if (sort === "rating") {
    results.sort((a, b) => b.rating - a.rating);
  } else if (sort === "discount") {
    results.sort((a, b) => b.discountPercent - a.discountPercent);
  } else if (sort === "newest") {
    results.sort((a, b) => Number(b.catalogId || 0) - Number(a.catalogId || 0));
  } else {
    // Relevance: prioritize featured/exact matches & higher rating
    const qLower = String(query || "").trim().toLowerCase();
    results.sort((a, b) => {
      const aExact = qLower && a.title.toLowerCase().includes(qLower) ? 1 : 0;
      const bExact = qLower && b.title.toLowerCase().includes(qLower) ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      if (b.isFeatured !== a.isFeatured) return Number(b.isFeatured) - Number(a.isFeatured);
      return b.rating - a.rating;
    });
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 8), 20);
  const safePage = Math.max(1, Number(page) || 1);
  const total = results.length;
  const start = (safePage - 1) * safeLimit;
  const items = results.slice(start, start + safeLimit);

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit),
  };
};

export const findProductByIdOrName = async (productRef) => {
  const raw = String(productRef || "").trim();
  if (!raw) return { match: null, candidates: [] };

  if (mongoose.connection.readyState === 1 && mongoose.isValidObjectId(raw)) {
    const doc = await Product.findById(raw).lean();
    if (doc) return { match: normalizeMongoProduct(doc), candidates: [] };
  }

  const all = await getAllCatalogProducts();

  // Exact ID or slug match
  const exactId = all.find(
    (p) => p.id === raw || String(p.catalogId) === raw || (p.slug && p.slug.toLowerCase() === raw.toLowerCase())
  );
  if (exactId) return { match: exactId, candidates: [] };

  // Exact title match
  const exactTitle = all.find((p) => p.title.toLowerCase() === raw.toLowerCase());
  if (exactTitle) return { match: exactTitle, candidates: [] };

  // Search candidates
  const { items } = await searchAndFilterProducts({ query: raw, limit: 5 });
  if (items.length === 1) return { match: items[0], candidates: [] };
  return { match: null, candidates: items };
};

export const getProductCategoriesList = async () => {
  if (categoryCache.data && Date.now() < categoryCache.expiresAt) {
    return categoryCache.data;
  }

  const all = await getAllCatalogProducts();
  const counts = new Map();
  for (const item of all) {
    const cat = item.category || "other";
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }

  const categories = Array.from(counts.entries()).map(([slug, count]) => ({
    slug,
    name: slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
    count,
  }));

  categoryCache = { data: categories, expiresAt: Date.now() + 60 * 1000 };
  return categories;
};
