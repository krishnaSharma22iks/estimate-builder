import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch, API_BASE_URL } from "../services/api";
import "./Auth.css";

const AUTH_URL = `${API_BASE_URL}/auth`;

export default function ForgotPassword() {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    try {
      let endpoint;
      let body;
      if (step === "email") {
        endpoint = "forgot-password";
        body = { email };
      } else if (step === "otp") {
        endpoint = "verify-otp";
        body = { email, otp };
      } else {
        if (password !== confirmation) throw new Error("Passwords do not match.");
        endpoint = "reset-password";
        body = { resetToken, password };
      }

      const response = await apiFetch(`${AUTH_URL}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to process password reset");

      if (step === "email") {
        setMessage(data.message);
        setStep("otp");
      } else if (step === "otp") {
        setResetToken(data.resetToken);
        setStep("password");
        setMessage("");
      } else {
        setStep("complete");
        setMessage(data.message);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const stepTitle = {
    email: "Forgot Password?",
    otp: "Verify your email",
    password: "Set a new password",
    complete: "Password updated",
  }[step];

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

        <h1 className="auth-title">{stepTitle}</h1>
        {step === "email" && (
          <p className="auth-subtitle">Enter your registered email address to receive a verification code.</p>
        )}
        {step === "otp" && (
          <p className="auth-subtitle">Enter the 6-digit code sent to your registered email address.</p>
        )}
        {step === "password" && (
          <p className="auth-subtitle">Choose a new secure password with at least 12 characters.</p>
        )}
        {step === "complete" && <p className="auth-subtitle">{message}</p>}

        {message && step !== "complete" && (
          <div role="status" className="auth-alert-notice">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="auth-alert-error">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {step !== "complete" ? (
          <form onSubmit={submit}>
            {step === "email" && (
              <div className="auth-field">
                <label>Registered Email</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            )}
            {step === "otp" && (
              <div className="auth-field">
                <label>6-Digit Verification Code</label>
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(event) => setOtp(event.target.value)}
                />
              </div>
            )}
            {step === "password" && (
              <>
                <div className="auth-field">
                  <label>New Password (min 12 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Enter new password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
                <div className="auth-field">
                  <label>Confirm New Password</label>
                  <input
                    type="password"
                    required
                    minLength={12}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmation}
                    onChange={(event) => setConfirmation(event.target.value)}
                  />
                </div>
              </>
            )}

            <button
              disabled={busy}
              type="submit"
              className="btn btn-primary auth-btn-submit"
            >
              {busy
                ? "Please wait..."
                : step === "email"
                ? "Send Verification Code"
                : step === "otp"
                ? "Verify Code"
                : "Save New Password"}
            </button>
          </form>
        ) : (
          <Link to="/login" className="btn btn-primary auth-btn-submit" style={{ textAlign: "center" }}>
            Return to Sign In
          </Link>
        )}

        {step !== "complete" && (
          <div style={{ textAlign: "center", marginTop: "20px" }}>
            <Link to="/login" className="auth-link-text">
              ← Back to Sign In
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
