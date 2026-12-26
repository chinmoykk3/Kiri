import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Invoice } from '../models/invoice.model.js';
import { Product } from '../models/product.model.js';
import { AppError } from '../middleware/error.js';
import { requireVendorStore } from './catalog.service.js';

function escapeRegex(input) {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateInvoiceNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${datePart}-${suffix}`;
}

function toInvoiceDto(doc) {
  return {
    id: doc._id.toString(),
    storeId: doc.storeId.toString(),
    invoiceNumber: doc.invoiceNumber,
    customerName: doc.customerName || '',
    customerPhone: doc.customerPhone || '',
    items: (doc.items || []).map((item) => ({
      productId: item.productId ? item.productId.toString() : null,
      name: item.name,
      pricePaise: item.pricePaise,
      qty: item.qty,
      isCustom: Boolean(item.isCustom),
    })),
    subtotalPaise: doc.subtotalPaise,
    discountPaise: doc.discountPaise || 0,
    taxRatePercent: doc.taxRatePercent || 0,
    taxPaise: doc.taxPaise || 0,
    totalPaise: doc.totalPaise,
    paymentMethod: doc.paymentMethod,
    amountTenderedPaise: doc.amountTenderedPaise ?? null,
    changePaise: doc.changePaise || 0,
    notes: doc.notes || '',
    status: doc.status,
    voidedAt: doc.voidedAt ?? null,
    createdAt: doc.createdAt,
  };
}

function canonicalizeBillRequest(payload) {
  const catalogMerged = new Map();
  const customItems = [];

  for (const item of payload.items) {
    if (item.productId) {
      const id = item.productId.toLowerCase();
      catalogMerged.set(id, (catalogMerged.get(id) || 0) + item.qty);
    } else {
      customItems.push({
        name: item.name.trim(),
        pricePaise: item.pricePaise,
        qty: item.qty,
      });
    }
  }

  const catalogItems = [...catalogMerged.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([productId, qty]) => ({ productId, qty }));

  customItems.sort(
    (a, b) => a.name.localeCompare(b.name) || a.pricePaise - b.pricePaise || a.qty - b.qty
  );

  const normalized = {
    catalogItems,
    customItems,
    paymentMethod: payload.paymentMethod,
    discountPaise: payload.discountPaise || 0,
    taxRatePercent: payload.taxRatePercent || 0,
    customerName: payload.customerName || '',
    customerPhone: payload.customerPhone || '',
    amountTenderedPaise: payload.amountTenderedPaise ?? null,
    notes: payload.notes || '',
  };

  const hash = crypto.createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
  return { catalogItems, customItems, hash };
}

export async function createVendorBill(ownerId, payload, rawIdempotencyKey = '') {
  const store = await requireVendorStore(ownerId);
  const idempotencyKey =
    typeof rawIdempotencyKey === 'string' && rawIdempotencyKey.trim()
      ? rawIdempotencyKey.trim()
      : null;

  const { catalogItems, customItems, hash } = canonicalizeBillRequest(payload);

  if (idempotencyKey) {
    const existing = await Invoice.findOne({ storeId: store._id, idempotencyKey }).lean();
    if (existing) {
      if (existing.requestHash !== hash) {
        throw new AppError(
          409,
          'IDEMPOTENCY_MISMATCH',
          'Idempotency key was already used for a different bill.'
        );
      }
      return { invoice: toInvoiceDto(existing), idempotentReplay: true };
    }
  }

  const session = await mongoose.startSession();
  let createdInvoice = null;

  try {
    await session.withTransaction(async () => {
      const snappedItems = [];

      for (const line of catalogItems) {
        const updatedProduct = await Product.findOneAndUpdate(
          {
            _id: line.productId,
            storeId: store._id,
            $expr: { $gte: [{ $subtract: ['$stock', '$reserved'] }, line.qty] },
          },
          { $inc: { stock: -line.qty } },
          { session, returnDocument: 'after' }
        ).lean();

        if (!updatedProduct) {
          const exists = await Product.findOne({ _id: line.productId, storeId: store._id })
            .select('name stock reserved')
            .session(session)
            .lean();

          if (!exists) {
            throw new AppError(404, 'PRODUCT_NOT_FOUND', 'One or more products were not found.');
          }
          const avail = Math.max(0, exists.stock - exists.reserved);
          throw new AppError(
            409,
            'OUT_OF_STOCK',
            `Not enough unreserved stock for "${exists.name}" (${avail} available).`
          );
        }

        snappedItems.push({
          productId: updatedProduct._id,
          name: updatedProduct.name,
          pricePaise: updatedProduct.pricePaise,
          qty: line.qty,
          isCustom: false,
        });
      }

      for (const line of customItems) {
        snappedItems.push({
          productId: null,
          name: line.name,
          pricePaise: line.pricePaise,
          qty: line.qty,
          isCustom: true,
        });
      }

      const subtotalPaise = snappedItems.reduce((sum, item) => sum + item.pricePaise * item.qty, 0);
      const discountPaise = payload.discountPaise || 0;

      if (discountPaise > subtotalPaise) {
        throw new AppError(400, 'INVALID_DISCOUNT', 'Discount cannot exceed the bill subtotal.');
      }

      const taxRatePercent = payload.taxRatePercent || 0;
      const taxablePaise = subtotalPaise - discountPaise;
      const taxPaise = Math.round((taxablePaise * taxRatePercent) / 100);
      const totalPaise = taxablePaise + taxPaise;

      if (totalPaise < 1) {
        throw new AppError(400, 'INVALID_TOTAL', 'Bill total must be at least ₹0.01.');
      }

      let amountTenderedPaise = null;
      let changePaise = 0;

      if (payload.paymentMethod === 'cash' && payload.amountTenderedPaise != null) {
        if (payload.amountTenderedPaise < totalPaise) {
          throw new AppError(
            400,
            'INSUFFICIENT_CASH',
            'Cash received cannot be less than the grand total.'
          );
        }
        amountTenderedPaise = payload.amountTenderedPaise;
        changePaise = amountTenderedPaise - totalPaise;
      }

      const [created] = await Invoice.create(
        [
          {
            storeId: store._id,
            invoiceNumber: generateInvoiceNumber(),
            customerName: payload.customerName || '',
            customerPhone: payload.customerPhone || '',
            items: snappedItems,
            subtotalPaise,
            discountPaise,
            taxRatePercent,
            taxPaise,
            totalPaise,
            paymentMethod: payload.paymentMethod,
            amountTenderedPaise,
            changePaise,
            notes: payload.notes || '',
            status: 'paid',
            idempotencyKey,
            requestHash: idempotencyKey ? hash : null,
          },
        ],
        { session }
      );

      createdInvoice = created.toObject();
    });
  } catch (err) {
    if (err?.code === 11000 && idempotencyKey) {
      const existing = await Invoice.findOne({ storeId: store._id, idempotencyKey }).lean();
      if (existing) {
        if (existing.requestHash !== hash) {
          throw new AppError(
            409,
            'IDEMPOTENCY_MISMATCH',
            'Idempotency key was already used for a different bill.'
          );
        }
        return { invoice: toInvoiceDto(existing), idempotentReplay: true };
      }
    }
    throw err;
  } finally {
    await session.endSession();
  }

  return { invoice: toInvoiceDto(createdInvoice), idempotentReplay: false };
}

export async function listVendorBills(ownerId, query = {}) {
  const store = await requireVendorStore(ownerId);
  const filter = { storeId: store._id };

  if (query.status) filter.status = query.status;
  if (query.paymentMethod) filter.paymentMethod = query.paymentMethod;
  if (query.q && query.q.trim()) {
    const regex = new RegExp(escapeRegex(query.q.trim()), 'i');
    filter.$or = [{ invoiceNumber: regex }, { customerName: regex }, { customerPhone: regex }];
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [bills, summaryRows] = await Promise.all([
    Invoice.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
    Invoice.aggregate([
      { $match: { storeId: store._id, status: 'paid' } },
      {
        $group: {
          _id: '$paymentMethod',
          count: { $sum: 1 },
          totalPaise: { $sum: '$totalPaise' },
          todayPaise: {
            $sum: {
              $cond: [{ $gte: ['$createdAt', startOfToday] }, '$totalPaise', 0],
            },
          },
        },
      },
    ]),
  ]);

  const byPaymentMethod = { cash: 0, upi: 0, card: 0 };
  let totalBills = 0;
  let paidRevenuePaise = 0;
  let todayRevenuePaise = 0;

  for (const row of summaryRows) {
    totalBills += row.count;
    paidRevenuePaise += row.totalPaise;
    todayRevenuePaise += row.todayPaise;
    if (row._id in byPaymentMethod) {
      byPaymentMethod[row._id] = row.totalPaise;
    }
  }

  return {
    bills: bills.map(toInvoiceDto),
    summary: {
      totalBills,
      paidRevenuePaise,
      todayRevenuePaise,
      byPaymentMethod,
    },
  };
}

export async function getVendorBill(ownerId, billId) {
  const store = await requireVendorStore(ownerId);
  const bill = await Invoice.findOne({ _id: billId, storeId: store._id }).lean();
  if (!bill) {
    throw new AppError(404, 'BILL_NOT_FOUND', 'Bill not found.');
  }
  return toInvoiceDto(bill);
}

export async function voidVendorBill(ownerId, billId) {
  const store = await requireVendorStore(ownerId);
  const session = await mongoose.startSession();
  let voidedDoc = null;

  try {
    await session.withTransaction(async () => {
      const updated = await Invoice.findOneAndUpdate(
        { _id: billId, storeId: store._id, status: 'paid' },
        { $set: { status: 'void', voidedAt: new Date() } },
        { session, returnDocument: 'after' }
      ).lean();

      if (!updated) {
        const existing = await Invoice.findOne({ _id: billId, storeId: store._id })
          .select('status')
          .session(session)
          .lean();
        if (existing) {
          throw new AppError(409, 'ALREADY_VOID', 'This bill has already been voided.');
        }
        throw new AppError(404, 'BILL_NOT_FOUND', 'Bill not found.');
      }

      for (const item of updated.items) {
        if (item.productId) {
          await Product.findOneAndUpdate(
            { _id: item.productId, storeId: store._id },
            { $inc: { stock: item.qty } },
            { session }
          );
        }
      }

      voidedDoc = updated;
    });
  } finally {
    await session.endSession();
  }

  return toInvoiceDto(voidedDoc);
}
