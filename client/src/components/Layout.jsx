import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useCart } from '../features/checkout/CartContext.jsx';
import { Button } from './ui/Button.jsx';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const { totalItems } = useCart();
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

      <main className="container page-main">{children}</main>

      <footer className="container site-footer">
        <span className="mono-meta">kiri · {new Date().getFullYear()}</span>
        <span className="mono-meta">multi-vendor marketplace</span>
      </footer>
    </div>
  );
}
