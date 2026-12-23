import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { resendOtp } from '../../api/auth.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth } from './AuthContext.jsx';

export function VerifyEmailPage() {
  const { user, verifyEmail } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const initialEmail = location.state?.email || user?.email || '';
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(
    location.state?.otpSent === false
      ? 'Account created, but we could not send the email right now. Click Resend code to try again.'
      : initialEmail
        ? `We sent a 6-digit verification code to ${initialEmail}.`
        : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(location.state?.otpSent ? 60 : 0);

  useEffect(() => {
    if (!email && user?.email) {
      setEmail(user.email);
    }
  }, [email, user]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await verifyEmail({ email, code });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Could not verify code.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!email) {
      setError('Enter your email address first.');
      return;
    }
    setError(null);
    setNotice('');
    try {
      await resendOtp({ email, purpose: 'verify_email' });
      setNotice(`Sent a fresh 6-digit code to ${email}.`);
      setCooldown(60);
    } catch (err) {
      setError(err.message || 'Could not resend code.');
    }
  }

  return (
    <div className="auth-shell">
      <Card className="stack-md">
        <div>
          <p className="section-label">Email verification</p>
          <h1 className="card-title auth-title">Enter your 6-digit code.</h1>
        </div>

        {notice && <p className="mono-meta stock-ok">{notice}</p>}
        {error && <p className="form-error">{error}</p>}

        <form className="stack-sm" onSubmit={handleSubmit}>
          <label className="field">
            <span className="mono-meta">Email</span>
            <input
              type="email"
              className="text-input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          <label className="field">
            <span className="mono-meta">Verification code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              className="text-input otp-input"
              required
              maxLength={6}
              pattern="\d{6}"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </label>

          <Button type="submit" disabled={submitting}>
            {submitting ? 'Verifying...' : 'Verify email'}
          </Button>
          <Button variant="outline" disabled={cooldown > 0} onClick={handleResend}>
            {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
          </Button>
        </form>

        <p className="muted-copy">
          <Link to="/" className="inline-link">
            Skip for now
          </Link>{' '}
          and verify later.
        </p>
      </Card>
    </div>
  );
}
