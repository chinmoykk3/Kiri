import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createMyProduct,
  createMyStore,
  deleteMyProduct,
  getMyOrders,
  getMyProducts,
  getMyStats,
  getMyStore,
  shipOrder,
  updateMyProduct,
  updateMyStore,
} from '../../api/vendor.js';
import { Card } from '../../components/ui/Card.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { AvatarPicker } from '../../components/ui/AvatarPicker.jsx';
import { ProductImageInput } from '../../components/ui/ProductImageInput.jsx';
import { Heatmap } from '../../components/charts/Heatmap.jsx';
import { SegmentBar } from '../../components/charts/SegmentBar.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

const INVENTORY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'low', label: 'Low stock' },
  { id: 'reserved', label: 'Reserved' },
];

const ORDER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'paid', label: 'Paid' },
  { id: 'pending', label: 'Pending' },
  { id: 'failed', label: 'Failed' },
  { id: 'expired', label: 'Expired' },
];

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadOrdersCsv(orders, slug) {
  const headers = ['Order ID', 'Date', 'Status', 'Fulfilment', 'Items', 'Subtotal (INR)'];
  const rows = orders.map((order) => {
    const allShipped = order.items.every((item) => item.fulfilment === 'shipped');
    const itemsText = order.items.map((item) => `${item.name} x${item.qty}`).join('; ');
    return [
      order.id,
      new Date(order.createdAt).toISOString().slice(0, 10),
      order.status,
      allShipped ? 'shipped' : 'pending',
      itemsText,
      (order.vendorSubtotalPaise / 100).toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}-orders.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const EMPTY_PRODUCT_FORM = {
  name: '',
  priceRupees: '',
  stock: '1',
  imageUrl: '',
  active: true,
};

export function VendorDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState(null);
  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [storeForm, setStoreForm] = useState({
    name: '',
    slug: '',
    bio: '',
    avatarUrl: '/avatars/avatar-01.svg',
  });
  const [editingStore, setEditingStore] = useState(false);
  const [storeEditForm, setStoreEditForm] = useState({
    name: '',
    bio: '',
    avatarUrl: '',
    bannerUrl: '',
    adBannerUrl: '',
  });

  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [editingProductId, setEditingProductId] = useState(null);
  const [stockEdits, setStockEdits] = useState({});
  const [inventoryQuery, setInventoryQuery] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('all');
  const [orderFilter, setOrderFilter] = useState('all');

  const refreshStats = useCallback(async () => {
    try {
      const statsRes = await getMyStats();
      setStats(statsRes);
    } catch {
      // Keep existing stats visible on background refresh errors
    }
  }, []);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [storeResult, statsResult, productsResult, ordersResult] = await Promise.allSettled([
        getMyStore(),
        getMyStats(),
        getMyProducts(),
        getMyOrders(),
      ]);

      if (storeResult.status === 'rejected') {
        throw storeResult.reason;
      }

      const nextStore = storeResult.value.store;
      setStore(nextStore);

      if (nextStore) {
        setStoreEditForm({
          name: nextStore.name,
          bio: nextStore.bio || '',
          avatarUrl: nextStore.avatarUrl || '',
          bannerUrl: nextStore.bannerUrl || '',
          adBannerUrl: nextStore.adBannerUrl || '',
        });
        if (statsResult.status === 'fulfilled') setStats(statsResult.value);
        if (productsResult.status === 'fulfilled') setProducts(productsResult.value.products || []);
        if (ordersResult.status === 'fulfilled') setOrders(ordersResult.value.orders || []);
      }
    } catch (err) {
      setError(err.message || 'Could not load vendor dashboard.');
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'vendor') {
      setLoading(false);
      return;
    }
    loadAll();
  }, [user, authLoading, loadAll]);

  const filteredProducts = useMemo(() => {
    const q = inventoryQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (q && !product.name.toLowerCase().includes(q)) return false;
      if (inventoryFilter === 'active') return product.active;
      if (inventoryFilter === 'hidden') return !product.active;
      if (inventoryFilter === 'low') return product.active && product.available <= 3;
      if (inventoryFilter === 'reserved') return product.reserved > 0;
      return true;
    });
  }, [products, inventoryQuery, inventoryFilter]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((order) => order.status === orderFilter);
  }, [orders, orderFilter]);

  async function handleCreateStore(e) {
    e.preventDefault();
    setError(null);
    try {
      await createMyStore(storeForm);
      setNotice('Store created. Ask an admin to approve it before buyers can see it.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not create store.');
    }
  }

  async function handleSaveStoreProfile(e) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await updateMyStore(storeEditForm);
      setStore(res.store);
      setStoreEditForm({
        name: res.store.name,
        bio: res.store.bio || '',
        avatarUrl: res.store.avatarUrl || '',
        bannerUrl: res.store.bannerUrl || '',
        adBannerUrl: res.store.adBannerUrl || '',
      });
      setEditingStore(false);
      setNotice('Store profile updated.');
    } catch (err) {
      setError(err.message || 'Could not update store profile.');
    }
  }

  function startEditProduct(product) {
    setEditingProductId(product.id);
    setProductForm({
      name: product.name,
      priceRupees: String(product.pricePaise / 100),
      stock: String(product.stock),
      imageUrl: product.imageUrl || '',
      active: product.active,
    });
    setError(null);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEditProduct() {
    setEditingProductId(null);
    setProductForm(EMPTY_PRODUCT_FORM);
  }

  async function handleSubmitProduct(e) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const pricePaise = Math.round(Number(productForm.priceRupees) * 100);
    const stock = Number(productForm.stock);

    if (!Number.isInteger(pricePaise) || pricePaise <= 0) {
      setError('Enter a valid price in rupees.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setError('Stock must be a non-negative integer.');
      return;
    }

    const payload = {
      name: productForm.name,
      pricePaise,
      stock,
      imageUrl: productForm.imageUrl,
      active: productForm.active,
    };

    try {
      if (editingProductId) {
        const res = await updateMyProduct(editingProductId, payload);
        setProducts((prev) => prev.map((p) => (p.id === res.product.id ? res.product : p)));
        setNotice(`Updated "${res.product.name}".`);
        setEditingProductId(null);
      } else {
        const res = await createMyProduct(payload);
        setProducts((prev) => [res.product, ...prev]);
        setNotice(`Added "${res.product.name}".`);
      }
      setProductForm(EMPTY_PRODUCT_FORM);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not save product.');
    }
  }

  async function handleSaveStock(product) {
    const raw = stockEdits[product.id];
    const nextStock = Number(raw);
    if (!Number.isInteger(nextStock) || nextStock < 0) {
      setError('Enter a valid non-negative integer for stock.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const res = await updateMyProduct(product.id, { stock: nextStock });
      setProducts((prev) => prev.map((p) => (p.id === res.product.id ? res.product : p)));
      setStockEdits((prev) => ({ ...prev, [product.id]: undefined }));
      setNotice(`Updated stock for ${res.product.name}.`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not update stock.');
    }
  }

  async function handleToggleActive(product) {
    setError(null);
    try {
      const res = await updateMyProduct(product.id, { active: !product.active });
      setProducts((prev) => prev.map((p) => (p.id === res.product.id ? res.product : p)));
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not update product status.');
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteMyProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (editingProductId === product.id) cancelEditProduct();
      setNotice(`Deleted "${product.name}".`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not delete product.');
    }
  }

  async function handleShip(orderId) {
    setError(null);
    setNotice(null);
    try {
      const res = await shipOrder(orderId);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setNotice('Marked your items as shipped.');
    } catch (err) {
      setError(err.message || 'Could not mark order shipped.');
    }
  }

  if (!authLoading && (!user || user.role !== 'vendor')) {
    return (
      <Card className="state-card">
        <p className="card-title">Vendor access required.</p>
        <p className="muted-copy">Sign in with a vendor account to manage your stall.</p>
        <div className="actions-row">
          <Link to="/login" className="btn btn--primary btn--link">
            Sign in
          </Link>
        </div>
      </Card>
    );
  }

  if (loading) {
    return <div className="skeleton skeleton-hero" aria-label="Loading vendor dashboard" />;
  }

  if (!store) {
    return (
      <div className="vendor-onboarding-shell">
        <Card className="stack-md">
          <div>
            <p className="section-label">Vendor onboarding</p>
            <h1 className="card-title auth-title">Open your stall on Kiri.</h1>
          </div>
          {error && <p className="form-error">{error}</p>}
          <form className="stack-sm" onSubmit={handleCreateStore}>
            <label className="field">
              <span className="mono-meta">Store name</span>
              <input
                type="text"
                className="text-input"
                required
                minLength={2}
                value={storeForm.name}
                onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
              />
            </label>
            <label className="field">
              <span className="mono-meta">Handle / slug (e.g. maya-ceramics)</span>
              <input
                type="text"
                className="text-input"
                required
                value={storeForm.slug}
                onChange={(e) => setStoreForm({ ...storeForm, slug: e.target.value.toLowerCase() })}
              />
            </label>
            <label className="field">
              <span className="mono-meta">Bio</span>
              <input
                type="text"
                className="text-input"
                value={storeForm.bio}
                onChange={(e) => setStoreForm({ ...storeForm, bio: e.target.value })}
              />
            </label>
            <AvatarPicker
              value={storeForm.avatarUrl}
              onChange={(avatarUrl) => setStoreForm({ ...storeForm, avatarUrl })}
            />
            <Button type="submit">Create store</Button>
          </form>
        </Card>
      </div>
    );
  }

  const currentYear = new Date().getFullYear();

  return (
    <div className="vendor-shell">
      <section className="stack-sm">
        <div className="section-header">
          <p className="section-label">Vendor Dashboard</p>
          <p className="section-label">{currentYear} IN REVIEW</p>
        </div>

        <div className="section-header">
          <div className="store-identity">
            <div className="avatar avatar--md">
              {store.avatarUrl ? (
                <img src={store.avatarUrl} alt="" className="avatar-img" />
              ) : (
                store.name.slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <p className="mono-meta">
                @{store.slug} ·{' '}
                <span className={`status-badge status-badge--${store.status}`}>{store.status}</span>
              </p>
              <h1 className="vendor-headline">{store.name}</h1>
              {store.bio && <p className="muted-copy">{store.bio}</p>}
            </div>
          </div>

          <div className="actions-inline">
            <Link to="/vendor/billing" className="btn btn--primary btn--sm">
              Offline Billing (POS)
            </Link>
            <Button
              variant="outline"
              className="btn--sm"
              onClick={() => setEditingStore((prev) => !prev)}
            >
              {editingStore ? 'Close profile' : 'Edit stall'}
            </Button>
            {store.status === 'approved' && (
              <Link to={`/s/${store.slug}`} className="btn btn--outline btn--sm">
                View storefront →
              </Link>
            )}
          </div>
        </div>

        {editingStore && (
          <Card className="stack-md vendor-card">
            <p className="section-label">Edit Store Profile</p>
            <form className="stack-sm" onSubmit={handleSaveStoreProfile}>
              <div className="vendor-form-grid">
                <label className="field">
                  <span className="mono-meta">Store name</span>
                  <input
                    type="text"
                    className="text-input"
                    required
                    minLength={2}
                    value={storeEditForm.name}
                    onChange={(e) => setStoreEditForm({ ...storeEditForm, name: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="mono-meta">Bio</span>
                  <input
                    type="text"
                    className="text-input"
                    maxLength={400}
                    value={storeEditForm.bio}
                    onChange={(e) => setStoreEditForm({ ...storeEditForm, bio: e.target.value })}
                  />
                </label>
              </div>
              <AvatarPicker
                value={storeEditForm.avatarUrl}
                onChange={(avatarUrl) => setStoreEditForm({ ...storeEditForm, avatarUrl })}
              />
              <div className="vendor-form-grid">
                <ProductImageInput
                  label="Storefront background banner (optional)"
                  hint="Shown behind your name and bio on /s/:slug (wide landscape works best)."
                  maxDimension={1280}
                  previewClassName="photo-preview--wide"
                  value={storeEditForm.bannerUrl}
                  onChange={(bannerUrl) => setStoreEditForm({ ...storeEditForm, bannerUrl })}
                />
                <ProductImageInput
                  label="Marketplace advertisement banner (optional)"
                  hint="Shown on your rotating slide in the Marketplace banner carousel."
                  maxDimension={1280}
                  previewClassName="photo-preview--wide"
                  value={storeEditForm.adBannerUrl}
                  onChange={(adBannerUrl) => setStoreEditForm({ ...storeEditForm, adBannerUrl })}
                />
              </div>
              <div className="actions-inline">
                <Button type="submit" className="btn--sm">
                  Save profile
                </Button>
                <Button
                  variant="outline"
                  className="btn--sm"
                  onClick={() => setEditingStore(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </Card>
        )}

        {store.status !== 'approved' && (
          <Card variant="yellow" className="vendor-card-compact">
            <p className="mono-meta">
              Store status is <strong>{store.status}</strong>. An admin must approve your stall
              before it appears publicly or accepts checkouts.
            </p>
          </Card>
        )}

        {error && <p className="form-error">{error}</p>}
        {notice && <p className="mono-meta stock-ok">{notice}</p>}
      </section>

      {stats && (
        <section className="bento-grid vendor-bento">
          <StatCard
            variant="dark"
            className="span-6 vendor-stat"
            label="Revenue"
            value={formatPaise(stats.combinedRevenuePaise ?? stats.revenuePaise)}
            context={`Online: ${formatPaise(stats.revenuePaise)} · Offline: ${formatPaise(stats.offlineRevenuePaise || 0)} (${stats.offlineBillsCount || 0} bills)`}
          />
          <StatCard
            variant="white"
            className="span-3 vendor-stat"
            label="Orders"
            value={stats.paidOrders}
            context="paid orders"
          />
          <StatCard
            variant="mint"
            className="span-3 vendor-stat"
            label="Units Sold"
            value={stats.unitsSold}
            context={`${stats.totalProducts} products`}
          />
          <StatCard
            variant="yellow"
            className="span-3 vendor-stat"
            label="Low Stock"
            value={stats.lowStockCount}
            context="active items ≤ 3 left"
          />
          <StatCard
            variant="white"
            className="span-3 vendor-stat"
            label="Held Now"
            value={stats.heldNow}
            context="units in checkouts"
          />
          <Card className="span-6 stack-sm vendor-card">
            <p className="section-label">Revenue by Product</p>
            <SegmentBar
              segments={stats.revenueByProduct}
              emptyText="Complete your first paid order to see product revenue breakdown."
            />
          </Card>

          <Card className="span-12 stack-sm vendor-card">
            <p className="section-label">Daily Orders — Heatmap</p>
            <Heatmap data={stats.dailyOrders} />
          </Card>
        </section>
      )}

      <section className="stack-sm">
        <p className="section-label">{editingProductId ? 'Edit Product' : 'Add New Product'}</p>

        <Card className="stack-md vendor-card">
          <form className="stack-md" onSubmit={handleSubmitProduct}>
            <div className="vendor-product-fields">
              <label className="field">
                <span className="mono-meta">Product name</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="e.g. Speckled Ceramic Mug"
                  required
                  minLength={2}
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="mono-meta">Price (₹)</span>
                <input
                  type="number"
                  className="text-input"
                  placeholder="499"
                  required
                  min="1"
                  step="0.01"
                  value={productForm.priceRupees}
                  onChange={(e) => setProductForm({ ...productForm, priceRupees: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="mono-meta">Stock</span>
                <input
                  type="number"
                  className="text-input"
                  required
                  min="0"
                  step="1"
                  value={productForm.stock}
                  onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
                />
              </label>
            </div>

            <ProductImageInput
              value={productForm.imageUrl}
              onChange={(imageUrl) => setProductForm({ ...productForm, imageUrl })}
            />

            <div className="section-header">
              <label className="checkbox-row mono-meta">
                <input
                  type="checkbox"
                  checked={productForm.active}
                  onChange={(e) => setProductForm({ ...productForm, active: e.target.checked })}
                />
                Visible on storefront
              </label>

              <div className="actions-inline">
                {editingProductId && (
                  <Button variant="outline" className="btn--sm" onClick={cancelEditProduct}>
                    Cancel edit
                  </Button>
                )}
                <Button type="submit" className="btn--sm">
                  {editingProductId ? 'Save changes' : 'Add product'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </section>

      <section className="stack-sm">
        <div className="section-header">
          <p className="section-label">
            Inventory ({filteredProducts.length} / {products.length})
          </p>

          <div className="vendor-toolbar">
            <input
              type="search"
              className="text-input vendor-filter-search"
              placeholder="Filter products..."
              aria-label="Filter inventory"
              value={inventoryQuery}
              onChange={(e) => setInventoryQuery(e.target.value)}
            />
            <div className="view-toggle" role="group" aria-label="Inventory filter">
              {INVENTORY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`view-toggle-btn mono-meta ${inventoryFilter === f.id ? 'view-toggle-btn--active' : ''}`}
                  aria-pressed={inventoryFilter === f.id}
                  onClick={() => setInventoryFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredProducts.length === 0 ? (
            <p className="muted-copy">
              {products.length === 0
                ? 'Add your first product above to start selling.'
                : 'No products match the current filter.'}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th className="num">Price</th>
                    <th className="num">Stock</th>
                    <th className="num">Reserved</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.map((product) => (
                    <tr key={product.id}>
                      <td>
                        <div className="table-product-cell">
                          <div className="table-thumb">
                            {product.imageUrl ? (
                              <img src={product.imageUrl} alt="" className="product-img" />
                            ) : (
                              <span className="mono-meta">—</span>
                            )}
                          </div>
                          <span>{product.name}</span>
                        </div>
                      </td>
                      <td className="num mono-meta">{formatPaise(product.pricePaise)}</td>
                      <td className="num">
                        <div className="inline-stock">
                          <input
                            type="number"
                            min={product.reserved}
                            className="stock-input mono-meta"
                            aria-label={`Stock for ${product.name}`}
                            value={stockEdits[product.id] ?? product.stock}
                            onChange={(e) =>
                              setStockEdits((prev) => ({ ...prev, [product.id]: e.target.value }))
                            }
                          />
                          {stockEdits[product.id] !== undefined && (
                            <Button
                              variant="outline"
                              className="btn--sm"
                              onClick={() => handleSaveStock(product)}
                            >
                              Save
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="num mono-meta">{product.reserved}</td>
                      <td className="mono-meta">{product.active ? 'active' : 'hidden'}</td>
                      <td>
                        <div className="actions-inline">
                          <Button
                            variant="outline"
                            className="btn--sm"
                            onClick={() => startEditProduct(product)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            className="btn--sm"
                            onClick={() => handleToggleActive(product)}
                          >
                            {product.active ? 'Hide' : 'Show'}
                          </Button>
                          <Button
                            variant="outline"
                            className="btn--sm btn--danger"
                            disabled={product.reserved > 0}
                            title={
                              product.reserved > 0
                                ? 'Cannot delete while units are reserved'
                                : 'Delete product'
                            }
                            onClick={() => handleDeleteProduct(product)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <section className="stack-sm">
        <div className="section-header">
          <p className="section-label">
            Orders ({filteredOrders.length} / {orders.length})
          </p>

          <div className="vendor-toolbar">
            <div className="view-toggle" role="group" aria-label="Order status filter">
              {ORDER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`view-toggle-btn mono-meta ${orderFilter === f.id ? 'view-toggle-btn--active' : ''}`}
                  aria-pressed={orderFilter === f.id}
                  onClick={() => setOrderFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              className="btn--sm"
              disabled={filteredOrders.length === 0}
              onClick={() => downloadOrdersCsv(filteredOrders, store.slug)}
            >
              Export CSV
            </Button>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredOrders.length === 0 ? (
            <p className="muted-copy">
              {orders.length === 0
                ? 'No orders include your items yet.'
                : 'No orders match the selected status.'}
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Status</th>
                    <th>Your items</th>
                    <th>Fulfilment</th>
                    <th className="num">Your subtotal</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => {
                    const allShipped = order.items.every((item) => item.fulfilment === 'shipped');
                    return (
                      <tr key={order.id}>
                        <td className="mono-meta">{order.id.slice(-8)}</td>
                        <td>
                          <span className={`status-badge status-badge--${order.status}`}>
                            {order.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td>
                          {order.items.map((item) => `${item.name} × ${item.qty}`).join(', ')}
                        </td>
                        <td className="mono-meta">{allShipped ? 'shipped' : 'pending'}</td>
                        <td className="num mono-meta">{formatPaise(order.vendorSubtotalPaise)}</td>
                        <td>
                          {order.status === 'paid' && !allShipped ? (
                            <Button className="btn--sm" onClick={() => handleShip(order.id)}>
                              Mark shipped
                            </Button>
                          ) : (
                            <span className="mono-meta">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}
