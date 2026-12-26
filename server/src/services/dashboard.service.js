import { Order } from '../models/order.model.js';
import { Invoice } from '../models/invoice.model.js';
import { Product } from '../models/product.model.js';
import { Store } from '../models/store.model.js';
import { AppError } from '../middleware/error.js';
import { requireVendorStore, toStoreDto } from './catalog.service.js';

function toVendorOrderDto(order, storeIdStr) {
  const ownItems = order.items
    .filter((item) => item.storeId.toString() === storeIdStr)
    .map((item) => ({
      productId: item.productId.toString(),
      storeId: item.storeId.toString(),
      name: item.name,
      pricePaise: item.pricePaise,
      qty: item.qty,
      fulfilment: item.fulfilment,
    }));

  const vendorSubtotalPaise = ownItems.reduce((sum, item) => sum + item.pricePaise * item.qty, 0);

  return {
    id: order._id.toString(),
    status: order.status,
    items: ownItems,
    vendorSubtotalPaise,
    createdAt: order.createdAt,
    paidAt: order.paidAt ?? null,
  };
}

function capSegments(rows, maxSegments = 5) {
  if (rows.length <= maxSegments) return rows;
  const top = rows.slice(0, maxSegments - 1);
  const restValue = rows.slice(maxSegments - 1).reduce((sum, row) => sum + row.valuePaise, 0);
  return [...top, { key: 'other', label: 'Other', valuePaise: restValue }];
}

export async function listVendorOrders(ownerId) {
  const store = await requireVendorStore(ownerId);
  const storeIdStr = store._id.toString();

  const orders = await Order.find({ 'items.storeId': store._id }).sort({ createdAt: -1 }).lean();
  return orders.map((order) => toVendorOrderDto(order, storeIdStr));
}

export async function shipVendorOrderItems(ownerId, orderId) {
  const store = await requireVendorStore(ownerId);
  const storeIdStr = store._id.toString();

  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: 'paid', 'items.storeId': store._id },
    { $set: { 'items.$[mine].fulfilment': 'shipped' } },
    {
      arrayFilters: [{ 'mine.storeId': store._id }],
      returnDocument: 'after',
    }
  ).lean();

  if (!updated) {
    const existing = await Order.findOne({ _id: orderId, 'items.storeId': store._id })
      .select('status')
      .lean();
    if (existing) {
      throw new AppError(409, 'ORDER_NOT_PAID', 'Only paid orders can be marked as shipped.');
    }
    throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
  }

  return toVendorOrderDto(updated, storeIdStr);
}

export async function getVendorStats(ownerId) {
  const store = await requireVendorStore(ownerId);
  const oneYearAgo = new Date();
  oneYearAgo.setDate(oneYearAgo.getDate() - 364);
  oneYearAgo.setHours(0, 0, 0, 0);

  const [paidSummaryRows, productRows, dailyRows, products, offlineSummaryRows] = await Promise.all(
    [
      Order.aggregate([
        { $match: { status: 'paid', 'items.storeId': store._id } },
        { $unwind: '$items' },
        { $match: { 'items.storeId': store._id } },
        {
          $group: {
            _id: null,
            revenuePaise: { $sum: { $multiply: ['$items.pricePaise', '$items.qty'] } },
            unitsSold: { $sum: '$items.qty' },
            orderIds: { $addToSet: '$_id' },
          },
        },
        {
          $project: {
            _id: 0,
            revenuePaise: 1,
            unitsSold: 1,
            paidOrders: { $size: '$orderIds' },
          },
        },
      ]),
      Order.aggregate([
        { $match: { status: 'paid', 'items.storeId': store._id } },
        { $unwind: '$items' },
        { $match: { 'items.storeId': store._id } },
        {
          $group: {
            _id: '$items.productId',
            label: { $first: '$items.name' },
            valuePaise: { $sum: { $multiply: ['$items.pricePaise', '$items.qty'] } },
          },
        },
        { $sort: { valuePaise: -1 } },
      ]),
      Order.aggregate([
        {
          $match: {
            'items.storeId': store._id,
            createdAt: { $gte: oneYearAgo },
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
        { $project: { _id: 0, date: '$_id', count: 1 } },
      ]),
      Product.find({ storeId: store._id }).lean(),
      Invoice.aggregate([
        { $match: { storeId: store._id, status: 'paid' } },
        {
          $group: {
            _id: null,
            offlineRevenuePaise: { $sum: '$totalPaise' },
            offlineBillsCount: { $sum: 1 },
            offlineUnitsSold: {
              $sum: {
                $sum: '$items.qty',
              },
            },
          },
        },
      ]),
    ]
  );

  const summary = paidSummaryRows[0] || { revenuePaise: 0, unitsSold: 0, paidOrders: 0 };
  const offlineSummary = offlineSummaryRows[0] || {
    offlineRevenuePaise: 0,
    offlineBillsCount: 0,
    offlineUnitsSold: 0,
  };
  const heldNow = products.reduce((sum, product) => sum + (product.reserved || 0), 0);
  const lowStockCount = products.filter(
    (product) => product.active && product.stock - product.reserved <= 3
  ).length;

  const revenueByProduct = capSegments(
    productRows.map((row) => ({
      key: row._id.toString(),
      label: row.label,
      valuePaise: row.valuePaise,
    }))
  );

  return {
    store: toStoreDto(store),
    revenuePaise: summary.revenuePaise,
    paidOrders: summary.paidOrders,
    unitsSold: summary.unitsSold,
    offlineRevenuePaise: offlineSummary.offlineRevenuePaise,
    offlineBillsCount: offlineSummary.offlineBillsCount,
    offlineUnitsSold: offlineSummary.offlineUnitsSold,
    combinedRevenuePaise: summary.revenuePaise + offlineSummary.offlineRevenuePaise,
    lowStockCount,
    heldNow,
    totalProducts: products.length,
    dailyOrders: dailyRows,
    revenueByProduct,
  };
}

export async function getAdminStats() {
  const [orderSummaryRows, storeStatusRows, revenueByStoreRows, refundRequiredCount] =
    await Promise.all([
      Order.aggregate([
        { $match: { status: 'paid' } },
        {
          $group: {
            _id: null,
            revenuePaise: { $sum: '$totalPaise' },
            paidOrders: { $sum: 1 },
          },
        },
      ]),
      Store.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: { status: 'paid' } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.storeId',
            valuePaise: { $sum: { $multiply: ['$items.pricePaise', '$items.qty'] } },
          },
        },
        {
          $lookup: {
            from: 'stores',
            localField: '_id',
            foreignField: '_id',
            as: 'store',
          },
        },
        { $unwind: { path: '$store', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 1,
            label: { $ifNull: ['$store.name', 'Unknown store'] },
            valuePaise: 1,
          },
        },
        { $sort: { valuePaise: -1 } },
      ]),
      Order.countDocuments({ status: 'refund_required' }),
    ]);

  const orderSummary = orderSummaryRows[0] || { revenuePaise: 0, paidOrders: 0 };
  const storesByStatus = { pending: 0, approved: 0, suspended: 0 };
  for (const row of storeStatusRows) {
    if (row._id in storesByStatus) {
      storesByStatus[row._id] = row.count;
    }
  }

  return {
    revenuePaise: orderSummary.revenuePaise,
    paidOrders: orderSummary.paidOrders,
    refundRequiredCount,
    stores: {
      total: storesByStatus.pending + storesByStatus.approved + storesByStatus.suspended,
      ...storesByStatus,
    },
    revenueByStore: capSegments(
      revenueByStoreRows.map((row) => ({
        key: row._id.toString(),
        label: row.label,
        valuePaise: row.valuePaise,
      }))
    ),
  };
}
