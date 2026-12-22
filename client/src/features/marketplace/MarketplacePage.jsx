import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listStores } from '../../api/stores.js';
import { listProducts } from '../../api/products.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ProductCard } from './ProductCard.jsx';

export function MarketplacePage() {
  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 0, total: 0 });
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([listStores(), listProducts({ q: submittedQuery, page, limit: 12 })])
      .then(([storesData, productsData]) => {
        if (!active) return;
        setStores(storesData.stores || []);
        setProducts(productsData.products || []);
        setPagination(productsData.pagination || { page: 1, totalPages: 0, total: 0 });
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load the marketplace.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [submittedQuery, page]);

  function handleSearch(e) {
    e.preventDefault();
    setPage(1);
    setSubmittedQuery(query.trim());
  }

  return (
    <div className="stack-xl">
      <section className="hero-block">
        <p className="section-label">Marketplace</p>
        <h1 className="headline">Independent stalls, one cart.</h1>
        <p className="hero-copy">
          Browse approved sellers and check out together. Stock is held for you during checkout so
          items are never oversold.
        </p>

        <form className="search-row" onSubmit={handleSearch} role="search">
          <input
            type="search"
            className="text-input"
            placeholder="Search products across stores..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search products"
          />
          <Button type="submit">Search</Button>
          {submittedQuery && (
            <Button
              variant="outline"
              onClick={() => {
                setQuery('');
                setSubmittedQuery('');
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </section>

      {error && (
        <Card className="state-card">
          <p className="section-label">Could not load marketplace</p>
          <p>{error} Make sure the API server is running and refresh the page.</p>
        </Card>
      )}

      <section className="stack-md">
        <div className="section-header">
          <p className="section-label">Stores ({stores.length})</p>
        </div>

        {loading ? (
          <div className="store-grid">
            {[1, 2, 3].map((n) => (
              <div key={n} className="skeleton skeleton-store" aria-hidden="true" />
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
          <div className="store-grid">
            {stores.map((store) => (
              <Link key={store.id} to={`/s/${store.slug}`} className="store-card-link">
                <Card className="store-card">
                  <div className="store-identity">
                    <div className="avatar">
                      {store.avatarUrl ? (
                        <img src={store.avatarUrl} alt="" className="avatar-img" />
                      ) : (
                        store.name.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <div>
                      <h2 className="card-title">{store.name}</h2>
                      <p className="mono-meta">@{store.slug}</p>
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
        </div>

        {loading ? (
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
            <div className="product-grid">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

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
