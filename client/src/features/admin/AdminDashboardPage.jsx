import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  deleteAdminProduct,
  deleteAdminUser,
  getAdminOrders,
  getAdminProducts,
  getAdminStats,
  getAdminStores,
  getAdminUsers,
  markAdminOrderRefunded,
  setAdminProductActive,
  setStoreStatus,
} from '../../api/admin.js';
import { Card } from '../../components/ui/Card.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { SegmentBar } from '../../components/charts/SegmentBar.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

const STORE_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'suspended', label: 'Suspended' },
];

const ORDER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'refund_required', label: 'Refund due' },
  { id: 'paid', label: 'Paid' },
  { id: 'pending', label: 'Pending' },
  { id: 'refunded', label: 'Refunded' },
  { id: 'expired', label: 'Expired' },
];

const PRODUCT_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'reserved', label: 'Reserved' },
];

const USER_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'buyer', label: 'Buyer' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'admin', label: 'Admin' },
];

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadPlatformOrdersCsv(orders) {
  const headers = ['Order ID', 'Date', 'Buyer', 'Status', 'Stores', 'Items', 'Total (INR)'];
  const rows = orders.map((order) =>
    [
      order.id,
      new Date(order.createdAt).toISOString().slice(0, 10),
      order.buyer?.email || '',
      order.status,
      order.storeCount,
      order.items.join('; '),
      (order.totalPaise / 100).toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'kiri-platform-orders.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [stores, setStores] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [storeQuery, setStoreQuery] = useState('');
  const [storeFilter, setStoreFilter] = useState('all');
  const [orderFilter, setOrderFilter] = useState('all');
  const [productQuery, setProductQuery] = useState('');
  const [productFilter, setProductFilter] = useState('all');
  const [userQuery, setUserQuery] = useState('');
  const [userFilter, setUserFilter] = useState('all');

  const refreshStats = useCallback(async () => {
    try {
      const statsRes = await getAdminStats();
      setStats(statsRes);
    } catch {
      // Keep current stats visible on silent refresh failure
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, storesRes, ordersRes, usersRes, productsRes] = await Promise.all([
        getAdminStats(),
        getAdminStores(),
        getAdminOrders(),
        getAdminUsers(),
        getAdminProducts(),
      ]);
      setStats(statsRes);
      setStores(storesRes.stores || []);
      setOrders(ordersRes.orders || []);
      setUsers(usersRes.users || []);
      setProducts(productsRes.products || []);
    } catch (err) {
      setError(err.message || 'Could not load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    loadAll();
  }, [user, authLoading, loadAll]);

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return stores.filter((store) => {
      if (storeFilter !== 'all' && store.status !== storeFilter) return false;
      if (q) {
        const hay = `${store.name} ${store.slug} ${store.owner?.email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [stores, storeQuery, storeFilter]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((order) => order.status === orderFilter);
  }, [orders, orderFilter]);

  const filteredProducts = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (productFilter === 'active' && !product.active) return false;
      if (productFilter === 'hidden' && product.active) return false;
      if (productFilter === 'reserved' && product.reserved <= 0) return false;
      if (q) {
        const hay = `${product.name} ${product.store?.slug || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, productQuery, productFilter]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== 'all' && u.role !== userFilter) return false;
      if (q) {
        const hay = `${u.name} ${u.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, userQuery, userFilter]);

  async function handleStatus(storeId, status) {
    setError(null);
    setNotice(null);
    try {
      const res = await setStoreStatus(storeId, status);
      setStores((prev) => prev.map((s) => (s.id === storeId ? { ...s, ...res.store } : s)));
      setNotice(`Store updated to ${status}.`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not update store status.');
    }
  }

  async function handleMarkRefunded(order) {
    if (!window.confirm(`Mark order #${order.id.slice(-8)} as refunded?`)) return;
    setError(null);
    setNotice(null);
    try {
      const res = await markAdminOrderRefunded(order.id);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      setNotice(`Marked order #${order.id.slice(-8)} as refunded.`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not mark order refunded.');
    }
  }

  async function handleToggleProductActive(product) {
    setError(null);
    setNotice(null);
    try {
      const res = await setAdminProductActive(product.id, !product.active);
      setProducts((prev) => prev.map((p) => (p.id === res.product.id ? res.product : p)));
      setNotice(
        res.product.active
          ? `Made "${res.product.name}" visible.`
          : `Hid "${res.product.name}" from marketplace.`
      );
    } catch (err) {
      setError(err.message || 'Could not update product visibility.');
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete product "${product.name}"? This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteAdminProduct(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      setNotice(`Deleted product "${product.name}".`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not delete product.');
    }
  }

  async function handleDeleteUser(target) {
    const extra =
      target.role === 'vendor' && target.store
        ? ` This will also delete their store "${target.store.name}" and its products.`
        : '';
    if (!window.confirm(`Delete user "${target.email}"?${extra} This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteAdminUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      if (target.store) {
        setStores((prev) => prev.filter((s) => s.id !== target.store.id));
        setProducts((prev) => prev.filter((p) => p.storeId !== target.store.id));
      }
      setNotice(`Deleted user "${target.email}".`);
      refreshStats();
    } catch (err) {
      setError(err.message || 'Could not delete user.');
    }
  }

  if (!authLoading && (!user || user.role !== 'admin')) {
    return (
      <Card className="state-card">
        <p className="card-title">Admin access required.</p>
        <p className="muted-copy">Sign in with an admin account to manage Kiri stores.</p>
        <div className="actions-row">
          <Link to="/login" className="btn btn--primary btn--link">
            Sign in
          </Link>
        </div>
      </Card>
    );
  }

  if (loading) {
    return <div className="skeleton skeleton-hero" aria-label="Loading admin dashboard" />;
  }

  return (
    <div className="vendor-shell">
      <section className="stack-sm">
        <div className="section-header">
          <div>
            <p className="section-label">Admin Dashboard</p>
            <h1 className="vendor-headline">Platform overview.</h1>
          </div>
          <Button variant="outline" className="btn--sm" onClick={loadAll}>
            Refresh data
          </Button>
        </div>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="mono-meta stock-ok">{notice}</p>}
      </section>

      {stats && (
        <section className="bento-grid vendor-bento">
          <StatCard
            variant="dark"
            className="span-6 vendor-stat"
            label="Platform Revenue"
            value={formatPaise(stats.revenuePaise)}
            context="from all paid orders"
          />
          <StatCard
            variant="white"
            className="span-3 vendor-stat"
            label="Paid Orders"
            value={stats.paidOrders}
            context={`${stats.refundRequiredCount} refund due`}
          />
          <StatCard
            variant="mint"
            className="span-3 vendor-stat"
            label="Approved"
            value={stats.stores.approved}
            context={`of ${stats.stores.total} stores`}
          />
          <StatCard
            variant="yellow"
            className="span-3 vendor-stat"
            label="Pending"
            value={stats.stores.pending}
            context="awaiting review"
          />
          <StatCard
            variant="white"
            className="span-3 vendor-stat"
            label="Suspended"
            value={stats.stores.suspended}
            context="hidden publicly"
          />
          <Card className="span-6 stack-sm vendor-card">
            <p className="section-label">Revenue by Store</p>
            <SegmentBar
              segments={stats.revenueByStore}
              emptyText="No paid store revenue recorded yet."
            />
          </Card>
        </section>
      )}

      <section className="stack-sm">
        <div className="section-header">
          <p className="section-label">
            Store Approvals ({filteredStores.length} / {stores.length})
          </p>
          <div className="vendor-toolbar">
            <input
              type="search"
              className="text-input vendor-filter-search"
              placeholder="Search stores..."
              aria-label="Search stores"
              value={storeQuery}
              onChange={(e) => setStoreQuery(e.target.value)}
            />
            <div className="view-toggle" role="group" aria-label="Store status filter">
              {STORE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`view-toggle-btn mono-meta ${storeFilter === f.id ? 'view-toggle-btn--active' : ''}`}
                  aria-pressed={storeFilter === f.id}
                  onClick={() => setStoreFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredStores.length === 0 ? (
            <p className="muted-copy">No stores match the current filter.</p>
          ) : (
            <div className="table-wrap table-wrap--scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Store</th>
                    <th>Handle</th>
                    <th>Owner</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStores.map((store) => (
                    <tr key={store.id}>
                      <td>
                        <div className="table-product-cell">
                          <div className="table-thumb table-thumb--round">
                            {store.avatarUrl ? (
                              <img src={store.avatarUrl} alt="" className="avatar-img" />
                            ) : (
                              <span className="mono-meta">
                                {store.name.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span>{store.name}</span>
                        </div>
                      </td>
                      <td className="mono-meta">
                        {store.status === 'approved' ? (
                          <Link to={`/s/${store.slug}`} className="inline-link">
                            @{store.slug}
                          </Link>
                        ) : (
                          `@${store.slug}`
                        )}
                      </td>
                      <td className="mono-meta">{store.owner?.email || '—'}</td>
                      <td>
                        <span className={`status-badge status-badge--${store.status}`}>
                          {store.status}
                        </span>
                      </td>
                      <td>
                        <div className="actions-inline">
                          {store.status !== 'approved' && (
                            <Button
                              className="btn--sm"
                              onClick={() => handleStatus(store.id, 'approved')}
                            >
                              Approve
                            </Button>
                          )}
                          {store.status !== 'suspended' && (
                            <Button
                              variant="outline"
                              className="btn--sm"
                              onClick={() => handleStatus(store.id, 'suspended')}
                            >
                              Suspend
                            </Button>
                          )}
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
              onClick={() => downloadPlatformOrdersCsv(filteredOrders)}
            >
              Export CSV
            </Button>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredOrders.length === 0 ? (
            <p className="muted-copy">No orders match the selected status.</p>
          ) : (
            <div className="table-wrap table-wrap--scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Buyer</th>
                    <th>Status</th>
                    <th>Items</th>
                    <th className="num">Total</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="mono-meta">{order.id.slice(-8)}</td>
                      <td className="mono-meta">{order.buyer?.email || '—'}</td>
                      <td>
                        <span className={`status-badge status-badge--${order.status}`}>
                          {order.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td>
                        {order.itemCount} item(s) · {order.storeCount} store(s)
                      </td>
                      <td className="num mono-meta">{formatPaise(order.totalPaise)}</td>
                      <td>
                        {order.status === 'refund_required' ? (
                          <Button className="btn--sm" onClick={() => handleMarkRefunded(order)}>
                            Mark refunded
                          </Button>
                        ) : (
                          <span className="mono-meta">—</span>
                        )}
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
            Products ({filteredProducts.length} / {products.length})
          </p>
          <div className="vendor-toolbar">
            <input
              type="search"
              className="text-input vendor-filter-search"
              placeholder="Search products..."
              aria-label="Search products"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
            />
            <div className="view-toggle" role="group" aria-label="Product filter">
              {PRODUCT_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`view-toggle-btn mono-meta ${productFilter === f.id ? 'view-toggle-btn--active' : ''}`}
                  aria-pressed={productFilter === f.id}
                  onClick={() => setProductFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredProducts.length === 0 ? (
            <p className="muted-copy">No products match the current filter.</p>
          ) : (
            <div className="table-wrap table-wrap--scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Store</th>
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
                              <img
                                src={product.imageUrl}
                                alt=""
                                className="product-img"
                                loading="lazy"
                              />
                            ) : (
                              <span className="mono-meta">—</span>
                            )}
                          </div>
                          <span>{product.name}</span>
                        </div>
                      </td>
                      <td className="mono-meta">
                        {product.store ? `@${product.store.slug}` : '—'}
                      </td>
                      <td className="num mono-meta">{formatPaise(product.pricePaise)}</td>
                      <td className="num mono-meta">{product.stock}</td>
                      <td className="num mono-meta">{product.reserved}</td>
                      <td className="mono-meta">{product.active ? 'active' : 'hidden'}</td>
                      <td>
                        <div className="actions-inline">
                          <Button
                            variant="outline"
                            className="btn--sm"
                            onClick={() => handleToggleProductActive(product)}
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
            Users ({filteredUsers.length} / {users.length})
          </p>
          <div className="vendor-toolbar">
            <input
              type="search"
              className="text-input vendor-filter-search"
              placeholder="Search users..."
              aria-label="Search users"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
            />
            <div className="view-toggle" role="group" aria-label="User role filter">
              {USER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`view-toggle-btn mono-meta ${userFilter === f.id ? 'view-toggle-btn--active' : ''}`}
                  aria-pressed={userFilter === f.id}
                  onClick={() => setUserFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <Card className="stack-sm vendor-card">
          {filteredUsers.length === 0 ? (
            <p className="muted-copy">No users match the current filter.</p>
          ) : (
            <div className="table-wrap table-wrap--scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Verified</th>
                    <th>Store</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((target) => {
                    const locked = target.role === 'admin' || target.id === user.id;
                    return (
                      <tr key={target.id}>
                        <td>{target.name}</td>
                        <td className="mono-meta">{target.email}</td>
                        <td>
                          <span className={`status-badge status-badge--role-${target.role}`}>
                            {target.role}
                          </span>
                        </td>
                        <td className="mono-meta">{target.emailVerified ? 'yes' : 'no'}</td>
                        <td className="mono-meta">
                          {target.store ? `@${target.store.slug}` : '—'}
                        </td>
                        <td>
                          <Button
                            variant="outline"
                            className="btn--sm btn--danger"
                            disabled={locked}
                            title={locked ? 'Admin accounts cannot be deleted' : 'Delete user'}
                            onClick={() => handleDeleteUser(target)}
                          >
                            Delete
                          </Button>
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
