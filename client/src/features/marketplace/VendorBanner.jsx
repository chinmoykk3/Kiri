import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

const VARIANTS = ['dark', 'mint', 'yellow', 'white'];
const AUTO_ADVANCE_MS = 5000;

export function VendorBanner({ stores = [] }) {
  const slides = useMemo(() => {
    if (stores.length > 0) {
      return stores.slice(0, 6).map((store, idx) => ({
        id: store.id,
        variant: VARIANTS[idx % VARIANTS.length],
        eyebrow: 'Featured Stall',
        title: store.name,
        subtitle: store.bio || `Browse products from @${store.slug} on Kiri.`,
        handle: `@${store.slug}`,
        avatarUrl: store.avatarUrl,
        adBannerUrl: store.adBannerUrl || '',
        initial: store.name.slice(0, 1).toUpperCase(),
        ctaLabel: 'Visit stall',
        ctaTo: `/s/${store.slug}`,
      }));
    }

    return [
      {
        id: 'promo-open',
        variant: 'dark',
        eyebrow: 'For Vendors',
        title: 'Independent stalls, one cart.',
        subtitle: 'Open your own storefront in minutes — no website setup required.',
        handle: '@kiri',
        avatarUrl: '',
        initial: 'K',
        ctaLabel: 'Open your stall',
        ctaTo: '/register',
      },
      {
        id: 'promo-lock',
        variant: 'mint',
        eyebrow: 'Built For Small Sellers',
        title: 'Never oversell your last item.',
        subtitle: 'Every checkout holds stock for 10 minutes with signed, repeat-safe webhooks.',
        handle: '@kiri',
        avatarUrl: '',
        initial: 'K',
        ctaLabel: 'Start selling',
        ctaTo: '/register',
      },
      {
        id: 'promo-analytics',
        variant: 'yellow',
        eyebrow: 'Vendor Insights',
        title: 'Your year at the stall, wrapped.',
        subtitle: 'Track revenue, daily order heatmaps, and top products from one dashboard.',
        handle: '@kiri',
        avatarUrl: '',
        initial: 'K',
        ctaLabel: 'Create vendor account',
        ctaTo: '/register',
      },
    ];
  }, [stores]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const safeIndex = index % slides.length;
  const current = slides[safeIndex];

  useEffect(() => {
    if (slides.length <= 1 || paused) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, AUTO_ADVANCE_MS);

    return () => clearInterval(timer);
  }, [slides.length, paused]);

  function goPrev() {
    setIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }

  function goNext() {
    setIndex((prev) => (prev + 1) % slides.length);
  }

  const hasImage = Boolean(current.adBannerUrl);
  const isDark = current.variant === 'dark' || hasImage;
  const bannerStyle = hasImage
    ? {
        backgroundImage: `linear-gradient(95deg, rgb(23 25 24 / 0.86) 0%, rgb(23 25 24 / 0.56) 55%, rgb(23 25 24 / 0.35) 100%), url("${current.adBannerUrl}")`,
      }
    : undefined;

  return (
    <section
      className={`vendor-banner vendor-banner--${current.variant} ${hasImage ? 'vendor-banner--has-image' : ''}`}
      style={bannerStyle}
      aria-roledescription="carousel"
      aria-label="Vendor highlights"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="vendor-banner-top">
        <span className="section-label">{current.eyebrow}</span>
      </div>

      <div className="vendor-banner-body">
        <div className="vendor-banner-copy">
          <div className="vendor-banner-identity">
            <div className={`avatar avatar--banner ${isDark ? 'avatar--banner-dark' : ''}`}>
              {current.avatarUrl ? (
                <img src={current.avatarUrl} alt="" className="avatar-img" />
              ) : (
                current.initial
              )}
            </div>
            <span className="mono-meta">{current.handle}</span>
          </div>

          <h1 className="vendor-banner-title">{current.title}</h1>
          <p className="vendor-banner-subtitle">{current.subtitle}</p>
        </div>

        <div className="vendor-banner-cta">
          <Link to={current.ctaTo} className={`btn ${isDark ? 'btn--light' : 'btn--primary'}`}>
            {current.ctaLabel} →
          </Link>
        </div>
      </div>

      {slides.length > 1 && (
        <div className="vendor-banner-controls">
          <div className="vendor-banner-dots" role="tablist" aria-label="Select banner slide">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={idx === safeIndex}
                aria-label={`Slide ${idx + 1}: ${slide.title}`}
                className={`banner-dot ${idx === safeIndex ? 'banner-dot--active' : ''} ${isDark ? 'banner-dot--dark' : ''}`}
                onClick={() => setIndex(idx)}
              />
            ))}
          </div>

          <div className="vendor-banner-arrows">
            <button
              type="button"
              className={`banner-arrow ${isDark ? 'banner-arrow--dark' : ''}`}
              aria-label="Previous slide"
              onClick={goPrev}
            >
              ‹
            </button>
            <button
              type="button"
              className={`banner-arrow ${isDark ? 'banner-arrow--dark' : ''}`}
              aria-label="Next slide"
              onClick={goNext}
            >
              ›
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
