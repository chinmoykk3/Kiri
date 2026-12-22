import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listOrders } from '../../api/orders.js';
import { Card } from '../../components/ui/Card.jsx';
import { formatPaise } from '../../utils/money.js';
import { useAuth } from '../auth/AuthContext.jsx';

export function OrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const [state, setState] = useState({ loading: true, orders: [], error: null });

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setState({ loading: false, orders: [], error: null });
      return;
    }

    let active = true;
    listOrders()
      .then((data) => {
        if (active) setState({ loading: false, orders: data.orders || [], error: null });
      })
      .catch((err) => {
        if (active) setState({ loading: false, orders: [], error: err.message });
      });

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  if (!authLoading && !user) {
    return (
      <Card className="state-card">
        <p className="card-title">Sign in to view your orders.</p>
        <div className="actions-row">
          <Link to="/login" className="btn btn--primary btn--link">
            Sign in
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="stack-xl">
      <section className="hero-block">
        <p className="section-label">Orders</p>
        <h1 className="headline">Your checkouts and holds.</h1>
      </section>

      {state.loading ? (
        <div className="skeleton skeleton-hero" aria-label="Loading orders" />
      ) : state.error ? (
        <Card className="state-card">
          <p className="card-title">Could not load orders.</p>
          <p className="muted-copy">{state.error}</p>
        </Card>
      ) : state.orders.length === 0 ? (
        <Card className="state-card">
          <p className="card-title">No orders yet.</p>
          <p className="muted-copy">Add items to your cart and check out to reserve them.</p>
        </Card>
      ) : (
        <Card className="stack-md">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Items</th>
                  <th className="num">Total</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {state.orders.map((order) => (
                  <tr key={order.id}>
                    <td className="mono-meta">{order.id.slice(-8)}</td>
                    <td>
                      <span className={`status-badge status-badge--${order.status}`}>
                        {order.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>{order.items.reduce((sum, item) => sum + item.qty, 0)}</td>
                    <td className="num mono-meta">{formatPaise(order.totalPaise)}</td>
                    <td>
                      <Link to={`/orders/${order.id}`} className="inline-link mono-meta">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
