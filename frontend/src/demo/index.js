/**
 * Showcase mode: answers the public API calls from data.json, in the browser.
 * Nothing typed by the visitor leaves the page. Mirrors the shapes returned by
 * backend catalogController / pricing (keep them in step).
 */
import data from './data.json';

const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString();
const withDeadline = (item, key) => (item.endsInDays ? { ...item, [key]: inDays(item.endsInDays) } : item);

// Deadlines are relative to the visit, so the flash sales never look expired.
const products = data.products.map((p) => withDeadline(p, 'dealEndsAt'));
const banners = data.banners.map((b) => withDeadline(b, 'endsAt'));

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const normalize = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const bySold = (a, b) => b.sold - a.sold || b.ratings.count - a.ratings.count;

const SORTS = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  price_asc: (a, b) => a.effectivePrice - b.effectivePrice,
  price_desc: (a, b) => b.effectivePrice - a.effectivePrice,
  popularity: bySold,
  rating: (a, b) => b.ratings.average - a.ratings.average || b.ratings.count - a.ratings.count,
};

function listProducts(q) {
  const words = normalize(q.q).split(/\s+/).filter(Boolean);
  const has = (v) => v !== undefined && Number.isFinite(Number(v));
  const found = products
    .filter((p) => {
      const text = normalize(`${p.title} ${p.brand} ${p.category?.name} ${p.description}`);
      return (
        words.every((w) => text.includes(w)) &&
        (!q.category || p.category?.slug === q.category) &&
        (!has(q.minPrice) || p.effectivePrice >= Number(q.minPrice)) &&
        (!has(q.maxPrice) || p.effectivePrice <= Number(q.maxPrice)) &&
        (!Number(q.rating) || p.ratings.average >= Number(q.rating)) &&
        (q.inStock !== 'true' || p.stockSKU > 0) &&
        (q.featured !== 'true' || p.isFeatured) &&
        (q.onSale !== 'true' || p.discountPrice > 0)
      );
    })
    .sort(SORTS[q.sort] || SORTS.newest);
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Number(q.limit) || 12;
  return {
    products: found.slice((page - 1) * limit, page * limit),
    page,
    pages: Math.max(1, Math.ceil(found.length / limit)),
    total: found.length,
    priceRange: data.priceRange,
  };
}

function resolveVariant(product, sku) {
  if (!product.variants.length) return { variant: null, unitPrice: product.effectivePrice, stock: product.stockSKU };
  const variant = product.variants.find((v) => v.sku === sku);
  if (!variant) return null;
  const base = variant.price ?? product.price;
  const discount = variant.discountPrice ?? (variant.price == null ? product.discountPrice : undefined);
  return { variant, unitPrice: discount > 0 && discount < base ? discount : base, stock: variant.stock };
}

function quote({ items = [] }) {
  const { currency, taxRate, freeShippingThreshold, shippingMethods } = data.config;
  const lines = [];
  const issues = [];
  for (const { productId, variantSku, quantity: requested } of items) {
    const product = products.find((p) => p._id === productId);
    const resolved = product && resolveVariant(product, variantSku);
    if (!resolved) {
      issues.push({ productId, message: 'Produit indisponible' });
      continue;
    }
    const quantity = Math.min(requested, resolved.stock);
    if (quantity < requested) issues.push({ productId, message: `Stock limité pour ${product.title} (${resolved.stock} disponible(s))` });
    lines.push({
      productId,
      slug: product.slug,
      title: product.title,
      image: product.images[0] || null,
      variantSku: resolved.variant?.sku || null,
      variantName: resolved.variant?.name || null,
      unitPrice: resolved.unitPrice,
      compareAtPrice: resolved.variant?.price ?? product.price,
      stock: resolved.stock,
      requestedQuantity: requested,
      quantity,
      lineTotal: round2(resolved.unitPrice * quantity),
    });
  }
  const itemsCount = lines.reduce((s, l) => s + l.quantity, 0);
  const itemsPrice = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const shippingPrice = !itemsCount || itemsPrice >= freeShippingThreshold ? 0 : shippingMethods[0].price;
  return {
    lines, issues, currency, itemsCount, itemsPrice, shippingPrice, taxRate, freeShippingThreshold,
    discountPrice: 0, couponCode: null, couponError: null, shippingMethod: 'standard',
    taxPrice: round2(itemsPrice - itemsPrice / (1 + taxRate)),
    totalPrice: round2(itemsPrice + shippingPrice),
  };
}

function productPage(slug) {
  const product = products.find((p) => p.slug === slug);
  if (!product) return null;
  const related = products.filter((p) => p._id !== product._id && p.category?._id === product.category?._id).sort(bySold);
  return { product, related: related.slice(0, 8) };
}

function reviewsPage(id, page = 1) {
  const { reviews = [], distribution = [] } = data.reviews[id] || {};
  const n = Number(page) || 1;
  return { reviews: reviews.slice((n - 1) * 10, n * 10), total: reviews.length, page: n, pages: Math.max(1, Math.ceil(reviews.length / 10)), distribution };
}

function answer(method, url, params, body) {
  if (method === 'POST' && url === '/cart/quote') return quote(body);
  if (method !== 'GET') return null;
  switch (url) {
    case '/config': return data.config;
    case '/auth/me': return { user: null };
    case '/categories': return { categories: data.categories };
    case '/banners': return { banners: banners.filter((b) => !params.placement || b.placement === params.placement) };
    case '/reviews/testimonials': return { reviews: data.testimonials };
    case '/products': return listProducts(params);
    case '/products/suggest':
      return { suggestions: products.filter((p) => normalize(p.title).includes(normalize(params.q).trim())).sort(bySold).slice(0, 6) };
    default: {
      const [, id, reviews] = url.match(/^\/products\/([^/]+)(\/reviews)?$/) || [];
      if (!id) return null;
      return reviews ? reviewsPage(id, params.page) : productPage(id);
    }
  }
}

/** Drop-in replacement for RTK Query's fetchBaseQuery. */
export function demoBaseQuery(args) {
  const { url, method = 'GET', params = {}, body } = typeof args === 'string' ? { url: args } : args;
  const result = answer(method, url, params, body);
  if (result) return { data: result };
  if (method === 'GET') return { error: { status: 404, data: { message: 'Page introuvable' } } };
  return { error: { status: 503, data: { message: 'Version de démonstration : cette action n’est pas encore disponible. Rien n’a été envoyé.' } } };
}
