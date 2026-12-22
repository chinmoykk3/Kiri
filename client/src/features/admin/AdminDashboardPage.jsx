import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAdminStats, getAdminStores, setStoreStatus } from '../../api/admin.js';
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
  const [error, setError] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, storesRes] = await Promise.all([getAdminStats(), getAdminStores()]);
      setStats(statsRes);
      setStores(storesRes.stores || []);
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
    try {
      await setStoreStatus(storeId, status);
      await loadAll();
    } catch (err) {
      setError(err.message || 'Could not update store status.');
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
    </div>
  );
}
