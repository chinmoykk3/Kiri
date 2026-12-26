import mongoose from 'mongoose';

const invoiceItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    pricePaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'pricePaise must be an integer.',
      },
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'qty must be an integer.',
      },
    },
    isCustom: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    invoiceNumber: {
      type: String,
      required: true,
      trim: true,
    },
    customerName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 100,
    },
    customerPhone: {
      type: String,
      default: '',
      trim: true,
      maxlength: 20,
    },
    items: {
      type: [invoiceItemSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: 'Invoice must contain at least one item.',
      },
    },
    subtotalPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'subtotalPaise must be an integer.',
      },
    },
    discountPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discountPaise must be an integer.',
      },
    },
    taxRatePercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 28,
    },
    taxPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'taxPaise must be an integer.',
      },
    },
    totalPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'totalPaise must be an integer.',
      },
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'card'],
      required: true,
    },
    amountTenderedPaise: {
      type: Number,
      default: null,
      min: 0,
    },
    changePaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    status: {
      type: String,
      enum: ['paid', 'void'],
      default: 'paid',
      required: true,
    },
    voidedAt: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      default: null,
      trim: true,
    },
    requestHash: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

invoiceSchema.index({ storeId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ storeId: 1, createdAt: -1 });
invoiceSchema.index({ storeId: 1, status: 1, createdAt: -1 });
invoiceSchema.index(
  { storeId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const Invoice = mongoose.model('Invoice', invoiceSchema);
