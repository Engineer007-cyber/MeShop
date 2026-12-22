import mongoose from 'mongoose';
import slugify from 'slugify';
import { z } from 'zod';
import { remember, invalidateCatalog } from '../config/cache.js';
import { env } from '../config/env.js';
import { Banner, Category, Order, Product, Review } from '../models/index.js';
import { ApiError, asyncHandler, escapeRegex, parsePagination } from '../utils/http.js';

const CATALOG_TTL = 120;

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { effectivePrice: 1 },
  price_desc: { effectivePrice: -1 },
  popularity: { sold: -1, 'ratings.count': -1 },
  rating: { 'ratings.average': -1, 'ratings.count': -1 },
};

const LIST_FIELDS = 'title slug price discountPrice effectivePrice stockSKU images ratings isFeatured category brand variants.sku variants.name variants.stock dealEndsAt createdAt';

const toSlug = (s) => slugify(s, { lower: true, strict: true, locale: 'fr' });

async function buildFilter(q) {
  const filter = { isActive: true };
  if (q.category) {
    const cat = await Category.findOne({ slug: q.category }).select('_id').lean();
    filter.category = cat?._id ?? new mongoose.Types.ObjectId();
  }
  const min = Number(q.minPrice);
  const max = Number(q.maxPrice);
  if (q.minPrice !== undefined && Number.isFinite(min)) filter.effectivePrice = { ...filter.effectivePrice, $gte: min };
  if (q.maxPrice !== undefined && Number.isFinite(max)) filter.effectivePrice = { ...filter.effectivePrice, $lte: max };
  if (Number(q.rating)) filter['ratings.average'] = { $gte: Number(q.rating) };
  if (q.inStock === 'true') filter.stockSKU = { $gt: 0 };
  if (q.featured === 'true') filter.isFeatured = true;
  if (q.onSale === 'true') filter.discountPrice = { $gt: 0 };
  return filter;
}

// FR-2.2: search (text index with partial-match fallback), filters, sorting, pagination.
export const listProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const key = `products:list:${JSON.stringify({ ...req.query, page, limit })}`;

  const data = await remember(key, CATALOG_TTL, async () => {
    const base = await buildFilter(req.query);
    const term = String(req.query.q || '').trim().slice(0, 80);
    const sort = SORTS[req.query.sort] || SORTS.newest;

    const run = async (filter) => {
      const [products, total] = await Promise.all([
        Product.find(filter).select(LIST_FIELDS).populate('category', 'name slug').sort(sort).skip(skip).limit(limit),
        Product.countDocuments(filter),
      ]);
      return { products, total };
    };

    let result;
    if (term) {
      result = await run({ ...base, $text: { $search: term } });
      if (!result.total) result = await run({ ...base, title: { $regex: escapeRegex(term), $options: 'i' } });
    } else {
      result = await run(base);
    }

    const [bounds] = await Product.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: null, min: { $min: '$effectivePrice' }, max: { $max: '$effectivePrice' } } },
    ]);

    return {
      products: result.products.map((p) => p.toJSON()),
      page,
      pages: Math.max(1, Math.ceil(result.total / limit)),
      total: result.total,
      priceRange: { min: Math.floor(bounds?.min ?? 0), max: Math.ceil(bounds?.max ?? 0) },
    };
  });

  res.json(data);
});

// Header search auto-suggestions.
export const suggest = asyncHandler(async (req, res) => {
  const term = String(req.query.q || '').trim().slice(0, 60);
  if (term.length < 2) return res.json({ suggestions: [] });
  const suggestions = await Product.find({ isActive: true, title: { $regex: escapeRegex(term), $options: 'i' } })
    .select('title slug images effectivePrice')
    .sort({ sold: -1 })
    .limit(6)
    .lean();
  res.json({ suggestions });
});

export const getProduct = asyncHandler(async (req, res) => {
  const data = await remember(`products:slug:${req.params.slug}`, CATALOG_TTL, async () => {
    const product = await Product.findOne({ slug: req.params.slug, isActive: true }).populate('category', 'name slug');
    if (!product) return null;
    const related = await Product.find({ category: product.category?._id, _id: { $ne: product._id }, isActive: true })
      .select(LIST_FIELDS)
      .sort({ sold: -1 })
      .limit(8);
    return { product: product.toJSON(), related: related.map((p) => p.toJSON()) };
  });
  if (!data) throw ApiError.notFound('Produit introuvable');
  res.json(data);
});

/* ---------- Admin product CRUD (FR-6.3) ---------- */

const variantInput = z.object({
  sku: z.string().trim().min(1),
  name: z.string().trim().min(1),
  options: z.record(z.string(), z.string()).optional(),
  price: z.coerce.number().min(0).optional().nullable(),
  discountPrice: z.coerce.number().min(0).optional().nullable(),
  stock: z.coerce.number().int().min(0).default(0),
});

export const productSchema = z.object({
  title: z.string().trim().min(2, 'Titre requis').max(160),
  slug: z.string().trim().max(180).optional(),
  description: z.string().max(10000).optional().default(''),
  brand: z.string().trim().max(80).optional(),
  category: z.string().refine((v) => mongoose.isValidObjectId(v), 'Catégorie invalide').optional().nullable(),
  price: z.coerce.number().min(0, 'Prix invalide'),
  discountPrice: z.coerce.number().min(0).optional().nullable(),
  stockSKU: z.coerce.number().int().min(0).default(0),
  sku: z.string().trim().max(60).optional(),
  variants: z.array(variantInput).max(100).optional().default([]),
  images: z.array(z.string().max(500)).max(12).optional().default([]),
  attributes: z.array(z.object({ name: z.string().trim().min(1), value: z.string().trim() })).max(40).optional().default([]),
  isFeatured: z.boolean().optional(),
  isActive: z.boolean().optional(),
  dealEndsAt: z.coerce.date().optional().nullable(),
});

const cleanNulls = (body) => {
  const out = { ...body };
  for (const k of ['discountPrice', 'category', 'dealEndsAt']) if (out[k] === null) out[k] = undefined;
  out.variants = (out.variants || []).map((v) => ({
    ...v,
    price: v.price ?? undefined,
    discountPrice: v.discountPrice ?? undefined,
  }));
  return out;
};

async function uniqueSlug(base, excludeId) {
  const root = toSlug(base) || 'produit';
  let slug = root;
  for (let i = 2; await Product.exists({ slug, _id: { $ne: excludeId } }); i += 1) slug = `${root}-${i}`;
  return slug;
}

export const adminListProducts = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 20 });
  const filter = {};
  if (req.query.q) filter.title = { $regex: escapeRegex(req.query.q), $options: 'i' };
  if (req.query.stock === 'low') filter.stockSKU = { $lte: env.lowStockThreshold };
  const [products, total] = await Promise.all([
    Product.find(filter).populate('category', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

export const adminGetProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Produit introuvable');
  res.json({ product });
});

export const createProduct = asyncHandler(async (req, res) => {
  const body = cleanNulls(req.body);
  body.slug = await uniqueSlug(body.slug || body.title);
  const product = await Product.create(body);
  await invalidateCatalog();
  res.status(201).json({ product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Produit introuvable');
  const body = cleanNulls(req.body);
  body.slug = await uniqueSlug(body.slug || body.title, product._id);
  product.set(body);
  for (const k of ['discountPrice', 'category', 'dealEndsAt']) if (req.body[k] === null) product[k] = undefined;
  await product.save();
  await invalidateCatalog();
  res.json({ product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Produit introuvable');
  // Products referenced by orders are archived rather than hard-deleted to keep order history intact.
  if (await Order.exists({ 'orderItems.product': product._id })) {
    product.isActive = false;
    await product.save();
  } else {
    await Review.deleteMany({ product: product._id });
    await product.deleteOne();
  }
  await invalidateCatalog();
  res.json({ message: 'Produit supprimé' });
});

/* ---------- Reviews ---------- */

export const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(3, 'Commentaire trop court').max(2000),
});

async function refreshRatings(productId) {
  const [agg] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(String(productId)) } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    { $set: { 'ratings.average': agg ? Math.round(agg.avg * 10) / 10 : 0, 'ratings.count': agg?.count || 0 } }
  );
  await invalidateCatalog();
}

export const listReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 10 });
  const filter = { product: req.params.id };
  const [reviews, total, counts] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Review.countDocuments(filter),
    Review.aggregate([
      { $match: { product: new mongoose.Types.ObjectId(String(req.params.id)) } },
      { $group: { _id: '$rating', count: { $sum: 1 } } },
    ]),
  ]);
  // Number of reviews per star (5 → 1) for the rating breakdown bars.
  const distribution = [5, 4, 3, 2, 1].map((stars) => ({ stars, count: counts.find((c) => c._id === stars)?.count || 0 }));
  res.json({ reviews, total, page, pages: Math.max(1, Math.ceil(total / limit)), distribution });
});

export const upsertReview = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id).select('_id');
  if (!product) throw ApiError.notFound('Produit introuvable');
  const verified = Boolean(
    await Order.exists({ user: req.user._id, isPaid: true, 'orderItems.product': product._id })
  );
  const review = await Review.findOneAndUpdate(
    { product: product._id, user: req.user._id },
    { ...req.body, name: req.user.name, verified },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  await refreshRatings(product._id);
  res.status(201).json({ review });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.reviewId);
  if (!review) throw ApiError.notFound('Avis introuvable');
  if (!review.user.equals(req.user._id) && req.user.role !== 'admin') throw ApiError.forbidden();
  await review.deleteOne();
  await refreshRatings(review.product);
  res.json({ message: 'Avis supprimé' });
});

export const testimonials = asyncHandler(async (_req, res) => {
  const reviews = await remember('products:testimonials', CATALOG_TTL, () =>
    Review.find({ rating: { $gte: 4 }, comment: { $exists: true } })
      .sort({ verified: -1, createdAt: -1 })
      .limit(8)
      .populate('product', 'title slug images')
      .lean()
  );
  res.json({ reviews });
});

/* ---------- Categories ---------- */

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().max(500).optional(),
  image: z.string().max(500).optional(),
  icon: z.string().max(40).optional(),
  order: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const listCategories = asyncHandler(async (req, res) => {
  const all = req.query.all === 'true' && req.user?.role === 'admin';
  const categories = await remember(`categories:${all}`, CATALOG_TTL, async () => {
    const cats = await Category.find(all ? {} : { isActive: true }).sort({ order: 1, name: 1 }).lean();
    const counts = await Product.aggregate([{ $match: { isActive: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]);
    const byId = new Map(counts.map((c) => [String(c._id), c.n]));
    return cats.map((c) => ({ ...c, productCount: byId.get(String(c._id)) || 0 }));
  });
  res.json({ categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await Category.create({ ...req.body, slug: toSlug(req.body.name) });
  await invalidateCatalog();
  res.status(201).json({ category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Catégorie introuvable');
  category.set({ ...req.body, slug: toSlug(req.body.name) });
  await category.save();
  await invalidateCatalog();
  res.json({ category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  if (await Product.exists({ category: req.params.id })) {
    throw ApiError.conflict('Des produits utilisent encore cette catégorie');
  }
  await Category.findByIdAndDelete(req.params.id);
  await invalidateCatalog();
  res.json({ message: 'Catégorie supprimée' });
});

/* ---------- Banners ---------- */

export const bannerSchema = z.object({
  title: z.string().trim().min(2).max(120),
  subtitle: z.string().max(300).optional(),
  image: z.string().max(500).optional(),
  ctaText: z.string().max(40).optional(),
  ctaLink: z.string().max(300).optional(),
  placement: z.enum(['hero', 'deal']).optional(),
  discountLabel: z.string().max(40).optional(),
  endsAt: z.coerce.date().optional().nullable(),
  order: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

export const listBanners = asyncHandler(async (req, res) => {
  const all = req.query.all === 'true' && req.user?.role === 'admin';
  const filter = all ? {} : { isActive: true, $or: [{ endsAt: null }, { endsAt: { $gt: new Date() } }] };
  if (req.query.placement) filter.placement = req.query.placement;
  const banners = await Banner.find(filter).sort({ placement: 1, order: 1 }).lean();
  res.json({ banners });
});

export const createBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.create({ ...req.body, endsAt: req.body.endsAt || undefined });
  res.status(201).json({ banner });
});

export const updateBanner = asyncHandler(async (req, res) => {
  const banner = await Banner.findByIdAndUpdate(req.params.id, { ...req.body, endsAt: req.body.endsAt || null }, { returnDocument: 'after', runValidators: true });
  if (!banner) throw ApiError.notFound('Bannière introuvable');
  res.json({ banner });
});

export const deleteBanner = asyncHandler(async (req, res) => {
  await Banner.findByIdAndDelete(req.params.id);
  res.json({ message: 'Bannière supprimée' });
});
