import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createMyProduct,
  createMyStore,
  getMyOrders,
  getMyProducts,
  getMyStats,
  getMyStore,
  shipOrder,
  updateMyProduct,
} from '../../api/vendor.js';
import { Card } from '../../components/ui/Card.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Heatmap } from '../../components/charts/Heatmap.jsx';
import { SegmentBar } from '../../components/charts/SegmentBar.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

export function VendorDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState(null);
  const [stats, setStats] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [storeForm, setStoreForm] = useState({ name: '', slug: '', bio: '', avatarUrl: '' });
  const [productForm, setProductForm] = useState({
    name: '',
    priceRupees: '',
    stock: '1',
    imageUrl: '',
  });
  const [stockEdits, setStockEdits] = useState({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const storeRes = await getMyStore();
      setStore(storeRes.store);

      if (storeRes.store) {
        const [statsRes, productsRes, ordersRes] = await Promise.all([
          getMyStats(),
          getMyProducts(),
          getMyOrders(),
        ]);
        setStats(statsRes);
        setProducts(productsRes.products || []);
        setOrders(ordersRes.orders || []);
      }
    } catch (err) {
      setError(err.message || 'Could not load vendor dashboard.');
    } finally {
      setLoading(false);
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

  async function handleAddProduct(e) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const pricePaise = Math.round(Number(productForm.priceRupees) * 100);
    const stock = Number(productForm.stock);

    if (!Number.isInteger(pricePaise) || pricePaise <= 0) {
      setError('Enter a valid price in rupees.');
      return;
    }

    try {
      await createMyProduct({
        name: productForm.name,
        pricePaise,
        stock,
        imageUrl: productForm.imageUrl,
        active: true,
      });
      setProductForm({ name: '', priceRupees: '', stock: '1', imageUrl: '' });
      setNotice('Product added.');
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not add product.');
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
      await updateMyProduct(product.id, { stock: nextStock });
      setStockEdits((prev) => ({ ...prev, [product.id]: undefined }));
      setNotice(`Updated stock for ${product.name}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not update stock.');
    }
  }

  async function handleToggleActive(product) {
    setError(null);
    try {
      await updateMyProduct(product.id, { active: !product.active });
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not update product status.');
    }
  }

  async function handleShip(orderId) {
    setError(null);
    setNotice(null);
    try {
      await shipOrder(orderId);
      setNotice('Marked your items as shipped.');
      await loadAll();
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
      <div className="auth-shell">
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
            <label className="field">
              <span className="mono-meta">Avatar URL (optional)</span>
              <input
                type="url"
                className="text-input"
                placeholder="https://..."
                value={storeForm.avatarUrl}
                onChange={(e) => setStoreForm({ ...storeForm, avatarUrl: e.target.value })}
              />
            </label>
            <Button type="submit">Create store</Button>
          </form>
        </Card>
      </div>
    );
  }

  const currentYear = new Date().getFullYear();

  return (
    <div className="stack-xl">
      <section className="stack-sm">
        <div className="section-header">
          <p className="section-label">Vendor Dashboard</p>
          <p className="section-label">{currentYear} IN REVIEW</p>
        </div>

        <div className="section-header">
          <div className="store-identity">
            <div className="avatar">
              {store.avatarUrl ? (
                <img src={store.avatarUrl} alt="" className="avatar-img" />
              ) : (
                store.name.slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <p className="mono-meta">@{store.slug}</p>
              <h1 className="headline">Your year at the stall.</h1>
            </div>
          </div>
          <span className={`status-badge status-badge--${store.status}`}>{store.status}</span>
        </div>

        {store.status !== 'approved' && (
          <Card variant="yellow">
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
        <section className="bento-grid">
          <StatCard
            variant="dark"
            className="span-8"
            label="Revenue"
            value={formatPaise(stats.revenuePaise)}
            context="from paid orders (your items only)"
          />
          <StatCard
            variant="white"
            className="span-4"
            label="Orders"
            value={stats.paidOrders}
            context="paid orders"
          />
          <StatCard
            variant="mint"
            className="span-4"
            label="Units"
            value={stats.unitsSold}
            context="units sold"
          />
          <StatCard
            variant="yellow"
            className="span-4"
            label="Low Stock"
            value={stats.lowStockCount}
            context="active items with ≤ 3 left"
          />
          <StatCard
            variant="white"
            className="span-4"
            label="Held Now"
            value={stats.heldNow}
            context="units reserved in checkouts"
          />

          <Card className="span-12 stack-md">
            <p className="section-label">Daily Orders — Heatmap</p>
            <Heatmap data={stats.dailyOrders} />
          </Card>

          <Card className="span-12 stack-md">
            <p className="section-label">Revenue by Product</p>
            <SegmentBar
              segments={stats.revenueByProduct}
              emptyText="Complete your first paid order to see product revenue breakdown."
            />
          </Card>
        </section>
      )}

      <section className="stack-md">
        <p className="section-label">Inventory ({products.length})</p>

        <Card className="stack-md">
          <form className="inline-form" onSubmit={handleAddProduct}>
            <input
              type="text"
              className="text-input"
              placeholder="Product name"
              required
              minLength={2}
              value={productForm.name}
              onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
            />
            <input
              type="number"
              className="text-input"
              placeholder="Price (₹)"
              required
              min="1"
              step="0.01"
              value={productForm.priceRupees}
              onChange={(e) => setProductForm({ ...productForm, priceRupees: e.target.value })}
            />
            <input
              type="number"
              className="text-input"
              placeholder="Stock"
              required
              min="0"
              step="1"
              value={productForm.stock}
              onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })}
            />
            <input
              type="url"
              className="text-input"
              placeholder="Image URL (optional)"
              value={productForm.imageUrl}
              onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })}
            />
            <Button type="submit">Add product</Button>
          </form>

          {products.length === 0 ? (
            <p className="muted-copy">Add your first product above to start selling.</p>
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
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>{product.name}</td>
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
                        <Button
                          variant="outline"
                          className="btn--sm"
                          onClick={() => handleToggleActive(product)}
                        >
                          {product.active ? 'Hide' : 'Show'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      <section className="stack-md">
        <p className="section-label">Orders ({orders.length})</p>
        <Card className="stack-md">
          {orders.length === 0 ? (
            <p className="muted-copy">No orders include your items yet.</p>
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
                  {orders.map((order) => {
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
