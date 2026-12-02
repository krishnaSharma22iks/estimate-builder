import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/useAuth";
import "./Auth.css";

export default function Login() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/dashboard" replace />;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate(location.state?.from?.pathname || "/dashboard", { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page-wrapper">
      <div className="auth-card animate-slide-up">
        <div className="auth-brand-block">
          <div className="auth-brand-logo">N</div>
          <div className="auth-brand-text">
            <h2>Nijiko Solutions</h2>
            <p>Estimate Builder</p>
          </div>
        </div>

        <h1 className="auth-title">Sign in to your account</h1>
        <p className="auth-subtitle">Welcome back. Enter your credentials to continue.</p>

        {error && (
          <div role="alert" className="auth-alert-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              required
              placeholder="name@nijikosolutions.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Enter your account password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>

          <div className="auth-links-row">
            <Link to="/forgot-password" className="auth-link-text">
              Forgot Password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn btn-primary auth-btn-submit"
          >
            {submitting ? "Signing in..." : "Sign In to Workspace"}
          </button>
        </form>

        <div className="auth-card-footer">
          <span>Enterprise Portal</span>
          <span>Security Protected</span>
        </div>
      </div>
    </main>
  );
}
