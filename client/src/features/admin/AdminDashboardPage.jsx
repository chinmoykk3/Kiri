import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  deleteAdminProduct,
  deleteAdminUser,
  getAdminProducts,
  getAdminStats,
  getAdminStores,
  getAdminUsers,
  setStoreStatus,
} from '../../api/admin.js';
import { Card } from '../../components/ui/Card.jsx';
import { StatCard } from '../../components/ui/StatCard.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { SegmentBar } from '../../components/charts/SegmentBar.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

export function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [stores, setStores] = useState([]);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, storesRes, usersRes, productsRes] = await Promise.all([
        getAdminStats(),
        getAdminStores(),
        getAdminUsers(),
        getAdminProducts(),
      ]);
      setStats(statsRes);
      setStores(storesRes.stores || []);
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

  async function handleStatus(storeId, status) {
    setError(null);
    setNotice(null);
    try {
      await setStoreStatus(storeId, status);
      setNotice(`Store updated to ${status}.`);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not update store status.');
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete product "${product.name}"? This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    try {
      await deleteAdminProduct(product.id);
      setNotice(`Deleted product "${product.name}".`);
      await loadAll();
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
      setNotice(`Deleted user "${target.email}".`);
      await loadAll();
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
    <div className="stack-xl">
      <section className="stack-sm">
        <p className="section-label">Admin Dashboard</p>
        <h1 className="headline">Platform overview.</h1>
        {error && <p className="form-error">{error}</p>}
        {notice && <p className="mono-meta stock-ok">{notice}</p>}
      </section>

      {stats && (
        <section className="bento-grid">
          <StatCard
            variant="dark"
            className="span-8"
            label="Platform Revenue"
            value={formatPaise(stats.revenuePaise)}
            context="from all paid orders"
          />
          <StatCard
            variant="white"
            className="span-4"
            label="Paid Orders"
            value={stats.paidOrders}
            context={`${stats.refundRequiredCount} refund required`}
          />
          <StatCard
            variant="mint"
            className="span-4"
            label="Approved Stores"
            value={stats.stores.approved}
            context={`of ${stats.stores.total} total`}
          />
          <StatCard
            variant="yellow"
            className="span-4"
            label="Pending Stores"
            value={stats.stores.pending}
            context="awaiting approval"
          />
          <StatCard
            variant="white"
            className="span-4"
            label="Suspended"
            value={stats.stores.suspended}
            context="hidden from marketplace"
          />

          <Card className="span-12 stack-md">
            <p className="section-label">Revenue by Store</p>
            <SegmentBar
              segments={stats.revenueByStore}
              emptyText="No paid store revenue recorded yet."
            />
          </Card>
        </section>
      )}

      <section className="stack-md">
        <p className="section-label">Store Approvals ({stores.length})</p>
        <Card className="stack-md">
          {stores.length === 0 ? (
            <p className="muted-copy">No vendors have created a store yet.</p>
          ) : (
            <div className="table-wrap">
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
                  {stores.map((store) => (
                    <tr key={store.id}>
                      <td>{store.name}</td>
                      <td className="mono-meta">@{store.slug}</td>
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

      <section className="stack-md">
        <p className="section-label">Products ({products.length})</p>
        <Card className="stack-md">
          {products.length === 0 ? (
            <p className="muted-copy">No products have been created yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Store</th>
                    <th className="num">Price</th>
                    <th className="num">Stock</th>
                    <th className="num">Reserved</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>{product.name}</td>
                      <td className="mono-meta">
                        {product.store ? `@${product.store.slug}` : '—'}
                      </td>
                      <td className="num mono-meta">{formatPaise(product.pricePaise)}</td>
                      <td className="num mono-meta">{product.stock}</td>
                      <td className="num mono-meta">{product.reserved}</td>
                      <td className="mono-meta">{product.active ? 'active' : 'hidden'}</td>
                      <td>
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
        <p className="section-label">Users ({users.length})</p>
        <Card className="stack-md">
          {users.length === 0 ? (
            <p className="muted-copy">No users found.</p>
          ) : (
            <div className="table-wrap">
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
                  {users.map((target) => {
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
