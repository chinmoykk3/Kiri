import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/checkout/CartContext.jsx';
import { Button } from './ui/Button.jsx';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const { totalItems, toast, dismissToast } = useCart();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand-mark">
            kiri
          </Link>

          <nav className="site-nav" aria-label="Main navigation">
            <NavLink to="/" end className="nav-link">
              Marketplace
            </NavLink>
            <NavLink to="/cart" className="nav-link">
              Cart ({totalItems})
            </NavLink>
            {user ? (
              <>
                {user.role === 'buyer' && (
                  <NavLink to="/orders" className="nav-link">
                    Orders
                  </NavLink>
                )}
                {user.role === 'vendor' && (
                  <NavLink to="/vendor" className="nav-link">
                    Vendor
                  </NavLink>
                )}
                {user.role === 'admin' && (
                  <NavLink to="/admin" className="nav-link">
                    Admin
                  </NavLink>
                )}
                <span className="nav-user">
                  {user.name} · {user.role}
                </span>
                <Button variant="outline" onClick={handleLogout}>
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <NavLink to="/login" className="nav-link">
                  Sign in
                </NavLink>
                <Link to="/register" className="btn btn--primary btn--link">
                  Join
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="container page-main">
        {user && user.emailVerified === false && (
          <div className="verify-banner" role="status">
            <span className="mono-meta">
              Please verify your email ({user.email}) with the 6-digit code we sent.
            </span>
            <Link to="/verify-email" className="inline-link mono-meta">
              Verify now
            </Link>
          </div>
        )}
        {children}
      </main>

      <footer className="container site-footer">
        <span className="mono-meta">kiri · {new Date().getFullYear()}</span>
        <span className="mono-meta">multi-vendor marketplace</span>
      </footer>

      {toast && (
        <div className="cart-toast" role="status" aria-live="polite" key={toast.id}>
          <div className="cart-toast-body">
            <span
              className={`cart-toast-dot ${toast.status === 'max' ? 'cart-toast-dot--warn' : ''}`}
              aria-hidden="true"
            />
            <div className="cart-toast-copy">
              <p className="cart-toast-title">
                {toast.status === 'max' ? 'Max available in cart' : 'Added to cart'}
              </p>
              <p className="mono-meta cart-toast-meta">
                {toast.productName} · {toast.storeName}
              </p>
            </div>
          </div>

          <div className="cart-toast-actions">
            <Link to="/cart" className="cart-toast-link mono-meta" onClick={dismissToast}>
              View cart
            </Link>
            <button
              type="button"
              className="cart-toast-close"
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
