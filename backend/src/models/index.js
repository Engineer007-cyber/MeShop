import mongoose from 'mongoose';

export { User } from './User.js';
export { Category } from './Category.js';
export { Product } from './Product.js';
export { Order, ORDER_STATUSES } from './Order.js';

const { Schema, model } = mongoose;

// FR-3.1: persistent account cart.
const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        variantSku: { type: String, default: null },
        quantity: { type: Number, min: 1, default: 1 },
      },
    ],
  },
  { timestamps: true }
);
export const Cart = model('Cart', cartSchema);

const reviewSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: String,
    rating: { type: Number, min: 1, max: 5, required: true },
    title: { type: String, maxlength: 120 },
    comment: { type: String, maxlength: 2000 },
    verified: { type: Boolean, default: false },
  },
  { timestamps: true }
);
reviewSchema.index({ product: 1, user: 1 }, { unique: true });
export const Review = model('Review', reviewSchema);

// Hero slides, flash-deal cards and promo strips managed from the admin.
const bannerSchema = new Schema(
  {
    title: { type: String, required: true },
    subtitle: String,
    image: String,
    ctaText: { type: String, default: 'Acheter' },
    ctaLink: { type: String, default: '/shop' },
    placement: { type: String, enum: ['hero', 'deal'], default: 'hero', index: true },
    discountLabel: String,
    endsAt: Date,
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const Banner = model('Banner', bannerSchema);

const couponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
    value: { type: Number, required: true, min: 0 },
    minAmount: { type: Number, default: 0 },
    startsAt: Date,
    expiresAt: Date,
    usageLimit: Number,
    usedCount: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
export const Coupon = model('Coupon', couponSchema);

const subscriberSchema = new Schema(
  { email: { type: String, required: true, unique: true, lowercase: true, trim: true } },
  { timestamps: true }
);
export const Subscriber = model('Subscriber', subscriberSchema);
