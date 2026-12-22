import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getOrder, replayMockWebhook, simulateMockPayment } from '../../api/orders.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatPaise } from '../../utils/money.js';

function formatRemaining(ms) {
  if (ms <= 0) return '00:00';
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function OrderStatusPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [webhookLog, setWebhookLog] = useState(null);
  const [now, setNow] = useState(Date.now());

  const loadOrder = useCallback(async () => {
    try {
      const data = await getOrder(id);
      setOrder(data.order);
      setError(null);
    } catch (err) {
      setError(err.message || 'Could not load order.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (!order || order.status !== 'pending') return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [order]);

  async function handleMockPay(outcome) {
    setBusy(true);
    setError(null);
    try {
      const data = await simulateMockPayment(order.id, outcome);
      setOrder(data.order);
      setWebhookLog(
        `Sent ${data.event.type} (${data.event.eventId}) → outcome: ${data.webhook.outcome}, duplicate: ${data.webhook.duplicate}`
      );
    } catch (err) {
      setError(err.message || 'Could not simulate payment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReplay() {
    setBusy(true);
    setError(null);
    try {
      const data = await replayMockWebhook(order.id);
      setOrder(data.order);
      setWebhookLog(
        `Replayed ${data.event.type} (${data.event.eventId}) → outcome: ${data.webhook.outcome}, duplicate: ${data.webhook.duplicate}`
      );
    } catch (err) {
      setError(err.message || 'Could not replay webhook.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="skeleton skeleton-hero" aria-label="Loading order" />;
  }

  if (!order) {
    return (
      <Card className="state-card">
        <p className="section-label">Order unavailable</p>
        <p className="card-title">{error || 'Order not found.'}</p>
        <Link to="/orders" className="inline-link">
          Back to orders
        </Link>
      </Card>
    );
  }

  const remainingMs = new Date(order.expiresAt).getTime() - now;

  return (
    <div className="stack-xl">
      <section className="hero-block">
        <Link to="/orders" className="mono-meta inline-link">
          ← All orders
        </Link>
        <p className="section-label">Order #{order.id.slice(-8)}</p>
        <h1 className="headline">Status: {order.status.replace('_', ' ')}</h1>
        {order.status === 'pending' && (
          <p className="mono-meta">
            Hold expires in:{' '}
            <strong>
              {remainingMs > 0
                ? formatRemaining(remainingMs)
                : 'expiring soon (job runs every 30s)'}
            </strong>
          </p>
        )}
      </section>

      <div className="cart-layout">
        <Card className="stack-md">
          <div className="section-header">
            <h2 className="card-title">Items</h2>
            <span className={`status-badge status-badge--${order.status}`}>
              {order.status.replace('_', ' ')}
            </span>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Fulfilment</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => (
                  <tr key={item.productId}>
                    <td>{item.name}</td>
                    <td className="mono-meta">{item.qty}</td>
                    <td className="mono-meta">{item.fulfilment}</td>
                    <td className="num mono-meta">{formatPaise(item.pricePaise * item.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="section-header">
            <span className="section-label">Total</span>
            <span className="price-value">{formatPaise(order.totalPaise)}</span>
          </div>
        </Card>

        <Card variant="dark" className="cart-summary">
          <p className="section-label">Mock Payment Gateway</p>
          <p className="summary-note">
            Choose an outcome to dispatch a signed HMAC-SHA256 webhook from the server. No real
            money moves.
          </p>

          {order.status === 'refund_required' && (
            <p className="summary-note">
              Payment succeeded after the hold expired. Stock was not deducted — handle refund
              manually.
            </p>
          )}

          {error && <p className="summary-error">{error}</p>}
          {webhookLog && <p className="mono-meta webhook-log">{webhookLog}</p>}

          <div className="stack-sm">
            <Button variant="light" disabled={busy} onClick={() => handleMockPay('pay')}>
              Pay (simulate success)
            </Button>
            <Button variant="outline-light" disabled={busy} onClick={() => handleMockPay('fail')}>
              Fail (simulate failure)
            </Button>
            <Button variant="outline-light" disabled={busy} onClick={handleReplay}>
              Send webhook twice
            </Button>
            <Button variant="outline-light" disabled={busy} onClick={loadOrder}>
              Refresh status
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
