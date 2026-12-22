import mongoose from 'mongoose';

export const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

const orderItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    title: String,
    slug: String,
    variantSku: String,
    variantName: String,
    quantity: { type: Number, min: 1 },
    price: Number,
    image: String,
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    orderItems: [orderItemSchema],
    shippingAddress: {
      fullName: String,
      phone: String,
      street: String,
      city: String,
      state: String,
      postalCode: String,
      country: String,
    },
    shippingMethod: { type: String, enum: ['standard', 'express'], default: 'standard' },
    paymentMethod: { type: String, enum: ['Stripe', 'Razorpay', 'Mock'], required: true },
    paymentResult: {
      id: String,
      status: String,
      updateTime: String,
      email: String,
    },
    gatewayRef: { type: String, index: true }, // Stripe session id / Razorpay order id
    currency: String,
    itemsPrice: Number,
    discountPrice: { type: Number, default: 0 },
    couponCode: String,
    taxPrice: Number,
    shippingPrice: Number,
    totalPrice: Number,
    isPaid: { type: Boolean, default: false },
    paidAt: Date,
    orderStatus: { type: String, enum: ORDER_STATUSES, default: 'Pending', index: true },
    statusHistory: [{ status: String, at: { type: Date, default: Date.now }, note: String, _id: false }],
    carrier: String,
    trackingNumber: String,
    deliveredAt: Date,
    invoiceNumber: String,
    invoicePath: String,
    stockReleased: { type: Boolean, default: false },
  },
  { timestamps: true }
);

orderSchema.pre('validate', function assignNumber() {
  if (!this.orderNumber) {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    this.orderNumber = `MS-${stamp}-${rand}`;
  }

});

export const Order = mongoose.model('Order', orderSchema);
