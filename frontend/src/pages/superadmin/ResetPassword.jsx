import { useState } from "react";
import {
  Search,
  KeyRound,
  ShieldCheck,
  Mail,
  User,
  RefreshCw,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

export default function ResetPassword() {
  const [search, setSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const handleSearch = async () => {
    if (!search.trim()) {
      setMessage("Please enter a user email or ID.");
      return;
    }

    setMessage("");
    setLoading(true);

    try {
      // User search API will be connected in the next step.
      setMessage("Search API integration is pending.");
    } catch (error) {
      setMessage("Unable to search users.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!selectedUser) {
      setMessage("Please select a user first.");
      return;
    }

    const confirmed = window.confirm(
      `Send a password reset request to ${selectedUser.email}?`
    );

    if (!confirmed) return;

    setLoading(true);
    setMessage("");

    try {
      // Password reset API integration will be added next.
      setMessage("Password reset API integration is pending.");
    } catch (error) {
      setMessage("Unable to initiate password reset.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="reset-password-page">
      {/* Header */}
      <div className="reset-password-header">
        <div>
          <span className="reset-password-eyebrow">
            SECURITY MANAGEMENT
          </span>

          <h1>Reset Password</h1>

          <p>
            Manage password reset requests for users across your institution.
          </p>
        </div>

        <div className="reset-password-header-icon">
          <ShieldCheck size={28} />
        </div>
      </div>

      {/* Security Notice */}
      <div className="reset-password-notice">
        <ShieldCheck size={20} />

        <div>
          <strong>Super Admin Security</strong>

          <p>
            Password reset actions should only be performed for verified
            users. Reset links should be sent to their registered email.
          </p>
        </div>
      </div>

      {/* Search Card */}
      <div className="reset-password-card">
        <div className="reset-password-card-title">
          <div className="reset-password-icon">
            <Search size={20} />
          </div>

          <div>
            <h2>Find User</h2>
            <p>Search for a user to initiate password recovery.</p>
          </div>
        </div>

        <div className="reset-password-search">
          <div className="reset-password-input-wrapper">
            <Search size={18} />

            <input
              type="text"
              placeholder="Enter email address or user ID"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setMessage("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSearch();
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleSearch}
            disabled={loading}
          >
            {loading ? (
              <RefreshCw size={17} className="reset-spin" />
            ) : (
              <Search size={17} />
            )}

            <span>Search User</span>
          </button>
        </div>

        {message && (
          <div className="reset-password-message">
            <AlertCircle size={17} />
            <span>{message}</span>
          </div>
        )}
      </div>

      {/* Selected User */}
      {selectedUser && (
        <div className="reset-password-card">
          <div className="reset-password-card-title">
            <div className="reset-password-icon">
              <User size={20} />
            </div>

            <div>
              <h2>User Details</h2>
              <p>Review the selected user before resetting the password.</p>
            </div>
          </div>

          <div className="reset-user-details">
            <div className="reset-user-avatar">
              {selectedUser.name?.charAt(0)?.toUpperCase() || "U"}
            </div>

            <div className="reset-user-info">
              <h3>{selectedUser.name}</h3>

              <span>
                <Mail size={15} />
                {selectedUser.email}
              </span>

              <span className="reset-user-role">
                {selectedUser.role}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="reset-password-action"
            onClick={handleResetPassword}
            disabled={loading}
          >
            <KeyRound size={18} />
            Reset Password
          </button>
        </div>
      )}

      {/* Bottom Security Information */}
      <div className="reset-password-security">
        <CheckCircle size={18} />

        <span>
          Reset links should expire automatically and only be usable once.
        </span>
      </div>
    </div>
  );
}