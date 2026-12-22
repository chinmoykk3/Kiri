import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { formatPaise } from '../../utils/money.js';
import { useCart } from '../checkout/CartContext.jsx';

export function ProductCard({ product, store }) {
  const { addItem } = useCart();
  const effectiveStore = store || product.store;
  const soldOut = product.available <= 0;

  return (
    <Card className="product-card">
      <div className="product-media">
        {product.imageUrl ? (
          <img src={product.imageUrl} alt={product.name} className="product-img" loading="lazy" />
        ) : (
          <span className="product-placeholder mono-meta">NO IMAGE</span>
        )}
      </div>

      <div className="product-body">
        {effectiveStore && (
          <Link to={`/s/${effectiveStore.slug}`} className="mono-meta product-store-link">
            @{effectiveStore.slug}
          </Link>
        )}
        <h3 className="card-title product-title">{product.name}</h3>
        <div className="product-footer">
          <div>
            <p className="price-value">{formatPaise(product.pricePaise)}</p>
            <p className={`mono-meta ${soldOut ? 'stock-out' : 'stock-ok'}`}>
              {soldOut ? 'Out of stock' : `${product.available} available`}
            </p>
          </div>
          <Button
            variant={soldOut ? 'outline' : 'primary'}
            disabled={soldOut || !effectiveStore}
            onClick={() => addItem(product, effectiveStore, 1)}
          >
            {soldOut ? 'Sold out' : 'Add to cart'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
