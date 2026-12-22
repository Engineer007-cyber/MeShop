import mongoose from 'mongoose';
import { env } from '../config/env.js';

// FR-2.1: multi-variant pricing with per-SKU stock.
const variantSchema = new mongoose.Schema({
  sku: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true }, // e.g. "M / Rouge"
  options: { type: Map, of: String }, // e.g. { taille: 'M', couleur: 'Rouge' }
  price: { type: Number, min: 0 },
  discountPrice: { type: Number, min: 0 },
  stock: { type: Number, default: 0, min: 0 },
});

const productSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, index: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    brand: { type: String, trim: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true },
    price: { type: Number, required: true, min: 0 },
    discountPrice: { type: Number, min: 0 },
    // Price actually charged (discountPrice if set), stored for price filters/sorting.
    effectivePrice: { type: Number, index: true },
    // SRS 5.2: total stock quantity. With variants it is the sum of variant stock.
    stockSKU: { type: Number, required: true, default: 0, min: 0 },
    sku: { type: String, trim: true },
    variants: [variantSchema],
    images: [String],
    attributes: [{ name: String, value: String, _id: false }],
    ratings: {
      average: { type: Number, default: 0 },
      count: { type: Number, default: 0 },
    },
    sold: { type: Number, default: 0, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isActive: { type: Boolean, default: true, index: true },
    dealEndsAt: Date,
  },
  { timestamps: true, toJSON: { virtuals: true, flattenMaps: true }, toObject: { virtuals: true } }
);

productSchema.index({ title: 'text', description: 'text', brand: 'text' }, { weights: { title: 5, brand: 2, description: 1 } });

const hasDiscount = (price, discount) => discount != null && discount > 0 && discount < price;

productSchema.pre('save', function syncDerived() {
  if (this.variants?.length) {
    this.stockSKU = this.variants.reduce((sum, v) => sum + (v.stock || 0), 0);
  }
  if (!hasDiscount(this.price, this.discountPrice)) this.discountPrice = undefined;
  this.effectivePrice = this.discountPrice ?? this.price;
});

productSchema.virtual('stockStatus').get(function stockStatus() {
  if (this.stockSKU <= 0) return 'out_of_stock';
  if (this.stockSKU <= env.lowStockThreshold) return 'low_stock';
  return 'in_stock';
});

/** Price/stock for a given variant SKU (or the base product). */
productSchema.methods.resolveVariant = function resolveVariant(variantSku) {
  if (!this.variants?.length) {
    return { variant: null, unitPrice: this.effectivePrice ?? this.price, stock: this.stockSKU };
  }
  const variant = this.variants.find((v) => v.sku === variantSku);
  if (!variant) return null;
  const base = variant.price ?? this.price;
  const discount = variant.discountPrice ?? (variant.price == null ? this.discountPrice : undefined);
  return { variant, unitPrice: hasDiscount(base, discount) ? discount : base, stock: variant.stock };
};

export const Product = mongoose.model('Product', productSchema);
