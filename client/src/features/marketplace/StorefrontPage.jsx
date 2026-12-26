import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { getCachedStoreBySlug, getStoreBySlug } from '../../api/stores.js';
import { Card } from '../../components/ui/Card.jsx';
import { ProductCard } from './ProductCard.jsx';

export function StorefrontPage() {
  const { slug } = useParams();
  const [state, setState] = useState(() => {
    const cached = getCachedStoreBySlug(slug);
    return cached
      ? { loading: false, store: cached.store, products: cached.products || [], error: null }
      : { loading: true, store: null, products: [], error: null };
  });

  useEffect(() => {
    let active = true;
    const cached = getCachedStoreBySlug(slug);
    if (cached) {
      setState({
        loading: false,
        store: cached.store,
        products: cached.products || [],
        error: null,
      });
    } else {
      setState({ loading: true, store: null, products: [], error: null });
    }

    getStoreBySlug(slug)
      .then((data) => {
        if (active) {
          setState({
            loading: false,
            store: data.store,
            products: data.products || [],
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active && !cached) {
          setState({ loading: false, store: null, products: [], error: err.message });
        }
      });

    return () => {
      active = false;
    };
  }, [slug]);

  if (state.loading) {
    return (
      <div className="stack-md">
        <div className="skeleton skeleton-hero" aria-hidden="true" />
        <div className="product-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="skeleton skeleton-product" aria-hidden="true" />
          ))}
        </div>
      </div>
    );
  }

  if (state.error || !state.store) {
    return (
      <Card className="state-card">
        <p className="section-label">Storefront unavailable</p>
        <h1 className="card-title">{state.error || 'Store not found.'}</h1>
        <p className="muted-copy">
          This stall may not exist yet or is awaiting admin approval.{' '}
          <Link to="/" className="inline-link">
            Return to marketplace
          </Link>
          .
        </p>
      </Card>
    );
  }

  const { store, products } = state;
  const hasBanner = Boolean(store.bannerUrl);
  const coverStyle = hasBanner
    ? {
        backgroundImage: `linear-gradient(95deg, rgb(23 25 24 / 0.86) 0%, rgb(23 25 24 / 0.55) 60%, rgb(23 25 24 / 0.3) 100%), url("${store.bannerUrl}")`,
      }
    : undefined;

  return (
    <div className="stack-xl">
      <section
        className={`storefront-hero ${hasBanner ? 'storefront-cover' : ''}`}
        style={coverStyle}
      >
        <Link
          to="/"
          className={`mono-meta inline-link ${hasBanner ? 'storefront-cover-link' : ''}`}
        >
          ← All stores
        </Link>
        <div className="store-identity store-identity--lg">
          <div className="avatar avatar--lg">
            {store.avatarUrl ? (
              <img src={store.avatarUrl} alt={store.name} className="avatar-img" />
            ) : (
              store.name.slice(0, 1).toUpperCase()
            )}
          </div>
          <div>
            <p className="section-label">@{store.slug}</p>
            <h1 className="headline">{store.name}</h1>
            {store.bio && (
              <p className={hasBanner ? 'storefront-cover-copy' : 'hero-copy'}>{store.bio}</p>
            )}
          </div>
        </div>
      </section>

      <section className="stack-md">
        <p className="section-label">Products ({products.length})</p>
        {products.length === 0 ? (
          <Card className="state-card">
            <p className="card-title">No products yet.</p>
            <p className="muted-copy">This seller has not published any active items yet.</p>
          </Card>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} store={store} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
