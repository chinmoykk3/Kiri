import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getCachedStores, listStores } from '../../api/stores.js';
import { getCachedProducts, listProducts } from '../../api/products.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ProductCard } from './ProductCard.jsx';
import { VendorBanner } from './VendorBanner.jsx';
import { formatPaise } from '../../utils/money.js';
import { useCart } from '../checkout/CartContext.jsx';

const VIEW_STORAGE_KEY = 'kiri_market_view';
const VIEW_MODES = [
  { id: 'grid', label: 'Grid' },
  { id: 'compact', label: 'Compact' },
  { id: 'list', label: 'List' },
  { id: 'table', label: 'Table' },
];

function loadViewMode() {
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return VIEW_MODES.some((m) => m.id === saved) ? saved : 'grid';
  } catch {
    return 'grid';
  }
}

export function MarketplacePage() {
  const { addItem } = useCart();
  const [searchParams] = useSearchParams();
  const submittedQuery = (searchParams.get('q') || '').trim();
  const [stores, setStores] = useState(() => getCachedStores()?.stores || []);
  const [products, setProducts] = useState(
    () => getCachedProducts({ q: submittedQuery, page: 1, limit: 30 })?.products || []
  );
  const [pagination, setPagination] = useState(
    () =>
      getCachedProducts({ q: submittedQuery, page: 1, limit: 30 })?.pagination || {
        page: 1,
        totalPages: 0,
        total: 0,
      }
  );
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState(loadViewMode);
  const [storesLoading, setStoresLoading] = useState(() => !getCachedStores());
  const [productsLoading, setProductsLoading] = useState(
    () => !getCachedProducts({ q: submittedQuery, page: 1, limit: 30 })
  );
  const [error, setError] = useState(null);
  const storesTrackRef = useRef(null);

  function scrollStores(direction) {
    const track = storesTrackRef.current;
    if (!track) return;
    const distance = Math.max(320, Math.round(track.clientWidth * 0.75));
    track.scrollBy({ left: direction * distance, behavior: 'smooth' });
  }

  useEffect(() => {
    setPage(1);
  }, [submittedQuery]);

  function changeViewMode(mode) {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }

  useEffect(() => {
    let active = true;
    const cached = getCachedStores();
    if (cached) {
      setStores(cached.stores || []);
      setStoresLoading(false);
    } else {
      setStoresLoading(true);
    }

    listStores()
      .then((storesData) => {
        if (active) setStores(storesData.stores || []);
      })
      .catch((err) => {
        if (active && !cached) setError(err.message || 'Could not load stores.');
      })
      .finally(() => {
        if (active) setStoresLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const query = { q: submittedQuery, page, limit: 30 };
    const cached = getCachedProducts(query);
    if (cached) {
      setProducts(cached.products || []);
      setPagination(cached.pagination || { page: 1, totalPages: 0, total: 0 });
      setProductsLoading(false);
    } else {
      setProductsLoading(true);
    }
    setError(null);

    listProducts(query)
      .then((productsData) => {
        if (!active) return;
        setProducts(productsData.products || []);
        setPagination(productsData.pagination || { page: 1, totalPages: 0, total: 0 });
      })
      .catch((err) => {
        if (active && !cached) setError(err.message || 'Could not load products.');
      })
      .finally(() => {
        if (active) setProductsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [submittedQuery, page]);

  return (
    <div className="stack-xl">
      <VendorBanner stores={stores} />

      {error && (
        <Card className="state-card">
          <p className="section-label">Could not load marketplace</p>
          <p>{error} Make sure the API server is running and refresh the page.</p>
        </Card>
      )}

      <section className="stack-md">
        <div className="section-header">
          <p className="section-label">Stores ({stores.length})</p>
          {stores.length > 0 && (
            <div className="vendor-banner-arrows">
              <button
                type="button"
                className="banner-arrow"
                aria-label="Scroll stores left"
                onClick={() => scrollStores(-1)}
              >
                ‹
              </button>
              <button
                type="button"
                className="banner-arrow"
                aria-label="Scroll stores right"
                onClick={() => scrollStores(1)}
              >
                ›
              </button>
            </div>
          )}
        </div>

        {storesLoading ? (
          <div className="store-carousel">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="skeleton skeleton-store store-carousel-item"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <Card className="state-card">
            <p className="card-title">No approved stores yet.</p>
            <p className="muted-copy">
              Register as a vendor to open a stall, or ask an admin to approve pending stores.
            </p>
          </Card>
        ) : (
          <div
            ref={storesTrackRef}
            className="store-carousel"
            role="region"
            aria-label="Approved stores carousel"
          >
            {stores.map((store) => (
              <Link
                key={store.id}
                to={`/s/${store.slug}`}
                className="store-card-link store-carousel-item"
              >
                <Card className="store-card">
                  <div className="store-identity">
                    <div className="avatar">
                      {store.avatarUrl ? (
                        <img src={store.avatarUrl} alt="" className="avatar-img" />
                      ) : (
                        store.name.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div className="store-card-heading">
                      <h2 className="card-title store-card-title">{store.name}</h2>
                      <p className="mono-meta store-card-handle">@{store.slug}</p>
                    </div>
                  </div>
                  {store.bio && <p className="muted-copy store-bio">{store.bio}</p>}
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="stack-md">
        <div className="section-header">
          <p className="section-label">
            Products ({pagination.total})
            {submittedQuery ? ` · filtered by "${submittedQuery}"` : ''}
          </p>

          <div className="view-toggle" role="group" aria-label="Product view mode">
            {VIEW_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className={`view-toggle-btn mono-meta ${viewMode === mode.id ? 'view-toggle-btn--active' : ''}`}
                aria-pressed={viewMode === mode.id}
                onClick={() => changeViewMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {productsLoading ? (
          <div className="product-grid">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="skeleton skeleton-product" aria-hidden="true" />
            ))}
          </div>
        ) : products.length === 0 ? (
          <Card className="state-card">
            <p className="card-title">
              {submittedQuery ? 'No matching products.' : 'No products listed yet.'}
            </p>
            <p className="muted-copy">
              {submittedQuery
                ? 'Try a shorter keyword or clear your search filter.'
                : 'Check back once approved stores add their first items.'}
            </p>
          </Card>
        ) : (
          <>
            {viewMode === 'grid' && (
              <div className="product-grid">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {viewMode === 'compact' && (
              <div className="product-grid product-grid--compact">
                {products.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            )}

            {viewMode === 'list' && (
              <div className="product-list">
                {products.map((product) => {
                  const soldOut = product.available <= 0;
                  return (
                    <Card key={product.id} className="product-list-row">
                      <div className="product-list-thumb">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="product-img"
                            loading="lazy"
                          />
                        ) : (
                          <span className="mono-meta product-placeholder">—</span>
                        )}
                      </div>

                      <div className="product-list-info">
                        {product.store && (
                          <Link
                            to={`/s/${product.store.slug}`}
                            className="mono-meta product-store-link"
                          >
                            @{product.store.slug}
                          </Link>
                        )}
                        <h3 className="card-title">{product.name}</h3>
                        <p className={`mono-meta ${soldOut ? 'stock-out' : 'stock-ok'}`}>
                          {soldOut ? 'Out of stock' : `${product.available} available`}
                        </p>
                      </div>

                      <p className="price-value">{formatPaise(product.pricePaise)}</p>

                      <Button
                        variant={soldOut ? 'outline' : 'primary'}
                        disabled={soldOut || !product.store}
                        onClick={() => addItem(product, product.store, 1)}
                      >
                        {soldOut ? 'Sold out' : 'Add to cart'}
                      </Button>
                    </Card>
                  );
                })}
              </div>
            )}

            {viewMode === 'table' && (
              <Card className="stack-md">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Store</th>
                        <th>Availability</th>
                        <th className="num">Price</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products.map((product) => {
                        const soldOut = product.available <= 0;
                        return (
                          <tr key={product.id}>
                            <td>{product.name}</td>
                            <td className="mono-meta">
                              {product.store ? (
                                <Link to={`/s/${product.store.slug}`} className="inline-link">
                                  @{product.store.slug}
                                </Link>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className={`mono-meta ${soldOut ? 'stock-out' : 'stock-ok'}`}>
                              {soldOut ? 'Out of stock' : `${product.available} left`}
                            </td>
                            <td className="num mono-meta">{formatPaise(product.pricePaise)}</td>
                            <td>
                              <Button
                                className="btn--sm"
                                variant={soldOut ? 'outline' : 'primary'}
                                disabled={soldOut || !product.store}
                                onClick={() => addItem(product, product.store, 1)}
                              >
                                {soldOut ? 'Sold out' : 'Add to cart'}
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

            {pagination.totalPages > 1 && (
              <div className="pager-row">
                <Button
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span className="mono-meta">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  variant="outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
