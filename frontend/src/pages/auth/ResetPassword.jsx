import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
  ArrowLeft,
  KeyRound,
  ShieldAlert,
} from "lucide-react";



const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default function ResetPassword() {
  const navigate = useNavigate();

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const [error, setError] = useState("");
  const [tokenError, setTokenError] = useState(false);

  // ==================================================
  // PASSWORD VALIDATION
  // ==================================================

  const passwordRequirements = [
    {
      label: "At least 8 characters",
      valid: password.length >= 8,
    },
    {
      label: "One uppercase letter",
      valid: /[A-Z]/.test(password),
    },
    {
      label: "One lowercase letter",
      valid: /[a-z]/.test(password),
    },
    {
      label: "One number",
      valid: /\d/.test(password),
    },
    {
      label: "One special character",
      valid: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const isPasswordValid = passwordRequirements.every(
    (requirement) => requirement.valid
  );

  const passwordsMatch =
    password.length > 0 &&
    confirmPassword.length > 0 &&
    password === confirmPassword;

  // ==================================================
  // PASSWORD STRENGTH
  // ==================================================

  const strengthScore = passwordRequirements.filter(
    (requirement) => requirement.valid
  ).length;

  const getStrengthLabel = () => {
    if (!password) return "";

    if (strengthScore <= 1) return "Very Weak";
    if (strengthScore === 2) return "Weak";
    if (strengthScore === 3) return "Fair";
    if (strengthScore === 4) return "Strong";

    return "Very Strong";
  };

  // ==================================================
  // RESET PASSWORD
  // ==================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setTokenError(false);

    // Token validation
    if (!token) {
      setTokenError(true);
      setError(
        "Password reset token is missing. Please use the link sent to your email."
      );
      return;
    }

    // Password validation
    if (!isPasswordValid) {
      setError(
        "Please satisfy all password requirements."
      );
      return;
    }

    // Confirm password validation
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      const response = await fetch(
        `${API_BASE_URL}/auth/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token,
            new_password: password,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        const message =
          result.message ||
          result.error ||
          "Unable to reset password.";

        if (
          response.status === 400 ||
          response.status === 401 ||
          response.status === 404
        ) {
          setTokenError(true);
        }

        throw new Error(message);
      }

      setSuccess(true);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      console.error("Password reset error:", err);

      setError(
        err.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==================================================
  // SUCCESS SCREEN
  // ==================================================

  if (success) {
    return (
      <div className="rp-page">
        <div className="rp-background-glow" />

        <div className="rp-card rp-success-card">

          <div className="rp-success-icon">
            <CheckCircle2 size={38} />
          </div>

          <div className="rp-brand">
            <div className="rp-brand-icon">
              <ShieldCheck size={22} />
            </div>

            <span>
              Acadlyx
              <small>SMART ATTENDANCE PLATFORM</small>
            </span>
          </div>

          <div className="rp-success-content">
            <div className="rp-eyebrow">
              PASSWORD UPDATED
            </div>

            <h1>Password Reset Successful!</h1>

            <p>
              Your password has been changed successfully.
              You can now log in to your Acadlyx account
              using your new password.
            </p>
          </div>

          <button
            className="rp-primary-button"
            onClick={() => navigate("/login")}
          >
            Continue to Login
          </button>

          <div className="rp-footer">
            Secure access to your academic platform.
          </div>
        </div>
      </div>
    );
  }

  // ==================================================
  // MAIN PAGE
  // ==================================================

  return (
    <div className="rp-page">
      <div className="rp-background-glow" />

      <div className="rp-card">

        {/* BRAND */}
        <div className="rp-brand">
          <div className="rp-brand-icon">
            <ShieldCheck size={22} />
          </div>

          <span>
            Acadlyx
            <small>SMART ATTENDANCE PLATFORM</small>
          </span>
        </div>

        {/* HEADER */}
        <div className="rp-header">

          <div className="rp-header-icon">
            <LockKeyhole size={26} />
          </div>

          <div className="rp-eyebrow">
            ACCOUNT SECURITY
          </div>

          <h1>Reset Your Password</h1>

          <p>
            Create a strong new password to secure your
            Acadlyx account.
          </p>
        </div>

        {/* TOKEN ERROR */}
        {!token && (
          <div className="rp-error-box">
            <ShieldAlert size={18} />

            <div>
              <strong>Invalid Reset Link</strong>

              <p>
                The password reset token is missing.
                Please open the complete reset link sent
                to your email.
              </p>
            </div>
          </div>
        )}

        {/* FORM */}
        <form
          className="rp-form"
          onSubmit={handleSubmit}
        >

          {/* NEW PASSWORD */}
          <div className="rp-field">

            <label htmlFor="newPassword">
              New Password
            </label>

            <div className="rp-input-wrapper">
              <LockKeyhole size={18} />

              <input
                id="newPassword"
                type={
                  showPassword ? "text" : "password"
                }
                placeholder="Enter your new password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError("");
                }}
                disabled={loading || !token}
                autoComplete="new-password"
              />

              <button
                type="button"
                className="rp-eye-button"
                onClick={() =>
                  setShowPassword(!showPassword)
                }
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>
          </div>

          {/* PASSWORD STRENGTH */}
          {password.length > 0 && (
            <div className="rp-strength">

              <div className="rp-strength-bars">
                {[1, 2, 3, 4, 5].map((bar) => (
                  <div
                    key={bar}
                    className={`rp-strength-bar ${
                      bar <= strengthScore
                        ? `active strength-${strengthScore}`
                        : ""
                    }`}
                  />
                ))}
              </div>

              <div className="rp-strength-label">
                Password Strength:
                <strong className={`strength-text-${strengthScore}`}>
                  {getStrengthLabel()}
                </strong>
              </div>
            </div>
          )}

          {/* PASSWORD REQUIREMENTS */}
          <div className="rp-requirements">

            <h4>Password Requirements</h4>

            <div className="rp-requirement-list">
              {passwordRequirements.map(
                (requirement, index) => (
                  <div
                    key={index}
                    className={`rp-requirement ${
                      requirement.valid ? "valid" : ""
                    }`}
                  >
                    {requirement.valid ? (
                      <CheckCircle2 size={15} />
                    ) : (
                      <XCircle size={15} />
                    )}

                    <span>{requirement.label}</span>
                  </div>
                )
              )}
            </div>
          </div>

          {/* CONFIRM PASSWORD */}
          <div className="rp-field">

            <label htmlFor="confirmPassword">
              Confirm New Password
            </label>

            <div className="rp-input-wrapper">
              <LockKeyhole size={18} />

              <input
                id="confirmPassword"
                type={
                  showConfirmPassword
                    ? "text"
                    : "password"
                }
                placeholder="Confirm your new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError("");
                }}
                disabled={loading || !token}
                autoComplete="new-password"
              />

              <button
                type="button"
                className="rp-eye-button"
                onClick={() =>
                  setShowConfirmPassword(
                    !showConfirmPassword
                  )
                }
                aria-label={
                  showConfirmPassword
                    ? "Hide password"
                    : "Show password"
                }
              >
                {showConfirmPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </div>

            {/* PASSWORD MATCH */}
            {confirmPassword.length > 0 && (
              <div
                className={`rp-match-message ${
                  passwordsMatch ? "match" : "not-match"
                }`}
              >
                {passwordsMatch ? (
                  <CheckCircle2 size={14} />
                ) : (
                  <AlertCircle size={14} />
                )}

                {passwordsMatch
                  ? "Passwords match"
                  : "Passwords do not match"}
              </div>
            )}
          </div>

          {/* ERROR MESSAGE */}
          {error && (
            <div className="rp-error-message">
              <AlertCircle size={17} />
              <span>{error}</span>
            </div>
          )}

          {/* SUBMIT */}
          <button
            type="submit"
            className="rp-primary-button"
            disabled={
              loading ||
              !token ||
              !isPasswordValid ||
              !passwordsMatch
            }
          >
            {loading ? (
              <>
                <Loader2
                  size={18}
                  className="rp-spinner"
                />
                Updating Password...
              </>
            ) : (
              <>
                <KeyRound size={18} />
                Reset Password
              </>
            )}
          </button>

        </form>

        {/* BACK TO LOGIN */}
        <button
          className="rp-back-button"
          onClick={() => navigate("/login")}
        >
          <ArrowLeft size={16} />
          Back to Login
        </button>

        {/* SECURITY */}
        <div className="rp-security-footer">
          <ShieldCheck size={16} />

          <span>
            Your password is securely encrypted.
          </span>
        </div>

      </div>

      {/* FOOTER */}
      <div className="rp-page-footer">
        © {new Date().getFullYear()} Acadlyx
        <span>•</span>
        Smart Attendance Management
      </div>
    </div>
  );
}