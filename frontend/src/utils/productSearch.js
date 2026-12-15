const AUDIO_KEYWORDS_REGEX = /\b(headphone|headphones|earphone|earphones|earbud|earbuds|airpods|headset)\b/i;

export const matchesProductQuery = (product, rawQuery) => {
  if (!rawQuery) return true;
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  const title = (product.title || '').toLowerCase();
  const brand = (product.brand || '').toLowerCase();
  const category = (product.category || '').toLowerCase().replace('-', ' ');

  // Prevent "phone" / "smartphone" queries from matching "Headphones" or "Earphones"
  if (/\b(smart\s*phones?|mobile\s*phones?|phones?)\b/i.test(q) && !AUDIO_KEYWORDS_REGEX.test(q)) {
    if (AUDIO_KEYWORDS_REGEX.test(title)) {
      return false;
    }
    if (/^phones?$/i.test(q)) {
      return (
        /\bphones?\b/i.test(title) ||
        category.includes('smartphone') ||
        product.category === 'smartphones'
      );
    }
    if (/^smart\s*phones?$/i.test(q)) {
      return (
        /\bsmart\s*phones?\b/i.test(title) ||
        /\bmobile\s*phones?\b/i.test(title) ||
        product.category === 'smartphones'
      );
    }
  }

  return title.includes(q) || brand.includes(q) || category.includes(q.replace('-', ' '));
};
