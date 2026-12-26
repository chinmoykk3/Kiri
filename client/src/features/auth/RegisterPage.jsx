import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth } from './AuthContext.jsx';
import { GoogleSignInButton } from './GoogleSignInButton.jsx';

export function RegisterPage() {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'buyer' });
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await register(form);
      navigate('/verify-email', { state: { email: user.email, otpSent: true } });
    } catch (err) {
      setError(err.message || 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential) {
    setError(null);
    setSubmitting(true);
    try {
      const user = await loginWithGoogle({ credential, role: form.role });
      navigate(user.role === 'vendor' ? '/vendor' : '/');
    } catch (err) {
      setError(err.message || 'Google sign-up failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <Card className="stack-md">
        <div>
          <p className="section-label">Create account</p>
          <h1 className="card-title auth-title">Shop or open your stall.</h1>
        </div>

        <form className="stack-sm" onSubmit={handleSubmit}>
          <label className="field">
            <span className="mono-meta">Name</span>
            <input
              type="text"
              className="text-input"
              required
              minLength={2}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>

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
            <span className="mono-meta">Password (8+ chars)</span>
            <input
              type="password"
              className="text-input"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>

          <label className="field">
            <span className="mono-meta">Account type</span>
            <select
              className="text-input"
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="buyer">Buyer — browse and check out</option>
              <option value="vendor">Vendor — open a storefront</option>
            </select>
          </label>

          {error && <p className="form-error">{error}</p>}

          <Button type="submit" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

        <GoogleSignInButton
          text="signup_with"
          onCredential={handleGoogleCredential}
          onError={(msg) => setError(msg)}
        />

        <p className="muted-copy">
          Already have an account?{' '}
          <Link to="/login" className="inline-link">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
