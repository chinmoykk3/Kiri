import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth } from './AuthContext.jsx';
import { GoogleSignInButton } from './GoogleSignInButton.jsx';

export function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const notice = location.state?.notice || '';

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(form);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential) {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle({ credential, role: 'buyer' });
      navigate('/');
    } catch (err) {
      setError(err.message || 'Google sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <Card className="stack-md">
        <div>
          <p className="section-label">Sign in</p>
          <h1 className="card-title auth-title">Welcome back to Kiri.</h1>
        </div>

        {notice && <p className="mono-meta stock-ok">{notice}</p>}

        <form className="stack-sm" onSubmit={handleSubmit}>
          <label className="field">
            <span className="mono-meta">Email</span>
            <input
              type="email"
              className="text-input"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>

          <label className="field">
            <span className="mono-meta">Password</span>
            <input
              type="password"
              className="text-input"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>

          {error && <p className="form-error">{error}</p>}

          <Button type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <GoogleSignInButton
          text="continue_with"
          onCredential={handleGoogleCredential}
          onError={(msg) => setError(msg)}
        />

        <p className="muted-copy">
          <Link to="/forgot-password" className="inline-link">
            Forgot password?
          </Link>{' '}
          · New here?{' '}
          <Link to="/register" className="inline-link">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
