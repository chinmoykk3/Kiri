import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { forgotPassword, resetPassword } from '../../api/auth.js';
import { Card } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleRequest(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await forgotPassword({ email });
      setNotice('If an account exists for that email, we sent a 6-digit reset code.');
      setStep('reset');
      setCooldown(60);
    } catch (err) {
      setError(err.message || 'Could not request reset code.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await resetPassword({ email, code, newPassword });
      navigate('/login', {
        state: { notice: 'Password updated. Sign in with your new password.' },
      });
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError(null);
    try {
      await forgotPassword({ email });
      setNotice('If an account exists for that email, we sent a new 6-digit code.');
      setCooldown(60);
    } catch (err) {
      setError(err.message || 'Could not resend code.');
    }
  }

  return (
    <div className="auth-shell">
      <Card className="stack-md">
        <div>
          <p className="section-label">Password reset</p>
          <h1 className="card-title auth-title">
            {step === 'request' ? 'Reset your password.' : 'Enter code & new password.'}
          </h1>
        </div>

        {notice && <p className="mono-meta stock-ok">{notice}</p>}
        {error && <p className="form-error">{error}</p>}

        {step === 'request' ? (
          <form className="stack-sm" onSubmit={handleRequest}>
            <label className="field">
              <span className="mono-meta">Account email</span>
              <input
                type="email"
                className="text-input"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Sending code...' : 'Send reset code'}
            </Button>
          </form>
        ) : (
          <form className="stack-sm" onSubmit={handleReset}>
            <label className="field">
              <span className="mono-meta">6-digit code</span>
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

            <label className="field">
              <span className="mono-meta">New password (8+ chars)</span>
              <input
                type="password"
                className="text-input"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>

            <Button type="submit" disabled={submitting}>
              {submitting ? 'Updating...' : 'Reset password'}
            </Button>
            <Button variant="outline" disabled={cooldown > 0} onClick={handleResend}>
              {cooldown > 0 ? `Resend code (${cooldown}s)` : 'Resend code'}
            </Button>
          </form>
        )}

        <p className="muted-copy">
          Remembered it?{' '}
          <Link to="/login" className="inline-link">
            Back to sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
