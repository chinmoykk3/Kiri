import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatPaise } from '../../utils/money.js';
import { useCart } from './CartContext.jsx';

export function CartPage() {
  const { groups, totalItems, totalPaise, updateQty, removeItem, clearCart } = useCart();

  return (
    <div className="stack-xl">
      <section className="hero-block">
        <p className="section-label">Cart</p>
        <h1 className="headline">Your items, grouped by stall.</h1>
      </section>

      {groups.length === 0 ? (
        <Card className="state-card">
          <p className="card-title">Your cart is empty.</p>
          <p className="muted-copy">Add items from one or more stores to build a single order.</p>
          <div className="actions-row">
            <Link to="/" className="btn btn--primary btn--link">
              Browse marketplace
            </Link>
          </div>
        </Card>
      ) : (
        <div className="cart-layout">
          <div className="stack-md">
            {groups.map((group) => (
              <Card key={group.storeId} className="stack-md">
                <div className="section-header">
                  <div>
                    <h2 className="card-title">{group.storeName}</h2>
                    <Link to={`/s/${group.storeSlug}`} className="mono-meta inline-link">
                      @{group.storeSlug}
                    </Link>
                  </div>
                  <span className="mono-meta">Subtotal: {formatPaise(group.subtotalPaise)}</span>
                </div>

                <div className="cart-items">
                  {group.items.map((item) => (
                    <div key={item.productId} className="cart-row">
                      <div className="cart-row-info">
                        <p className="cart-item-name">{item.name}</p>
                        <p className="mono-meta">{formatPaise(item.pricePaise)} each</p>
                      </div>

                      <div className="qty-controls">
                        <Button
                          variant="outline"
                          className="btn--sm"
                          aria-label={`Decrease quantity of ${item.name}`}
                          onClick={() => updateQty(item.productId, item.qty - 1)}
                        >
                          −
                        </Button>
                        <span className="qty-value">{item.qty}</span>
                        <Button
                          variant="outline"
                          className="btn--sm"
                          aria-label={`Increase quantity of ${item.name}`}
                          onClick={() => updateQty(item.productId, item.qty + 1)}
                        >
                          +
                        </Button>
                      </div>

                      <p className="cart-row-amount">{formatPaise(item.pricePaise * item.qty)}</p>

                      <Button
                        variant="outline"
                        className="btn--sm"
                        onClick={() => removeItem(item.productId)}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>

          <Card variant="dark" className="cart-summary">
            <p className="section-label">Order Summary</p>
            <p className="summary-total">{formatPaise(totalPaise)}</p>
            <p className="mono-meta">
              {totalItems} item(s) across {groups.length} store(s)
            </p>
            <p className="summary-note">
              Final prices and stock locks are always verified by the server during checkout
              (10-minute reservation wired in Phase 4).
            </p>
            <Button variant="light" disabled>
              Checkout (coming in Phase 4)
            </Button>
            <Button variant="outline-light" onClick={clearCart}>
              Clear cart
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
