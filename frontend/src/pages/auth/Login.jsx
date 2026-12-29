import { useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../hooks/useAuth";
import logo from "../../assets/acadlyx-logo.png";
import { Link, useNavigate } from "react-router-dom";

function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");


const handleSubmit = async (e) => {
  e.preventDefault();

  setError("");

  if (!email.trim() || !password) {
    setError("Email and password are required.");
    return;
  }

  const startTime = performance.now();

  try {
    setLoading(true);

    console.time("Acadlyx Login");

    const response = await api.post("/auth/login", {
      email: email.trim().toLowerCase(),
      password,
    });

    console.timeEnd("Acadlyx Login");

    const apiTime = performance.now() - startTime;

    console.log(`Login API response time: ${apiTime.toFixed(2)} ms`);

    const data = response.data;

    if (!data.success) {
      setError(data.message || "Login failed.");
      return;
    }

    if (!data.token || !data.user) {
      setError("Invalid login response from server.");
      return;
    }

    const roleRoutes = {
      super_admin: "/superadmin/dashboard",
      admin: "/admin/dashboard",
      teacher: "/teacher/dashboard",
      student: "/student/dashboard",
    };

    const destination = roleRoutes[data.user.role];

    if (!destination) {
      setError("Unknown user role.");
      return;
    }

    login(data.token, data.user);

    navigate(destination, { replace: true });

  } catch (err) {
    console.error("LOGIN ERROR:", err);

    if (err.response) {
      setError(err.response.data?.message || "Login failed.");
    } else if (err.request) {
      setError("Cannot connect to the backend. Make sure Flask is running.");
    } else {
      setError("Something went wrong.");
    }

  } finally {
    setLoading(false);
  }
};


 return (
  <div className="login-page acadlyx-auth-page">
    <div className="auth-background-shape auth-shape-one" />
    <div className="auth-background-shape auth-shape-two" />

    <div className="login-card acadlyx-auth-card">
      <div className="login-logo">
        <img
          src={logo}
          alt="Acadlyx Logo"
          className="auth-logo"
        />
      </div>

      <div className="auth-heading">
        <span className="auth-eyebrow">WELCOME BACK</span>
        <h1>Sign in to Acadlyx</h1>
        <p>Access your academic management portal.</p>
      </div>

      {error && (
        <div className="login-error">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="login-email">Email Address</label>

          <input
            id="login-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            disabled={loading}
          />
        </div>

        <div className="form-group">
          <label htmlFor="login-password">Password</label>

          <input
            id="login-password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading}
          />
        </div>

        <div className="auth-forgot-row">
          <Link to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <button type="submit" disabled={loading}>
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div className="auth-security-note">
        Secure access to your academic platform
      </div>
    </div>

    <div className="auth-page-footer">
      © {new Date().getFullYear()} Acadlyx · Smart Attendance Management
    </div>
  </div>
);
}

export default Login;
