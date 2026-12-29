import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ShieldCheck,
  LockKeyhole,
  RefreshCw,
  UserRound,
  CheckCircle2,
  Clock3,
  Users,
  ShieldAlert,
  Eye,
  Ban,
  Loader2,
  X,
  KeyRound,
  UserCheck,
  UserX,
  Activity,
  Mail,
  CalendarDays,
  Filter,
  ChevronDown,
} from "lucide-react";



const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

const getToken = () =>
  localStorage.getItem("token") ||
  localStorage.getItem("access_token") ||
  localStorage.getItem("accessToken");

const normalizeStatus = (status) =>
  String(status || "inactive").toLowerCase();

const formatDate = (date) => {
  if (!date) return "Not available";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return "Not available";
  }

  return parsed.toLocaleString();
};

const getInitials = (name) => {
  if (!name) return "?";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
};

const formatRole = (role) => {
  return String(role || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

export default function CredentialManagement() {
  const [users, setUsers] = useState([]);

  const [statistics, setStatistics] = useState({
    totalAccounts: 0,
    activeAccounts: 0,
    inactiveAccounts: 0,
  });

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  const [selectedUser, setSelectedUser] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  const [resetUser, setResetUser] = useState(null);
  const [resetLoading, setResetLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);

  const [notification, setNotification] = useState(null);
  const [error, setError] = useState("");

  // ==================================================
  // NOTIFICATION
  // ==================================================

  const showNotification = (message, type = "success") => {
    setNotification({ message, type });

    setTimeout(() => {
      setNotification(null);
    }, 3500);
  };

  // ==================================================
  // API REQUEST
  // ==================================================

  const apiRequest = async (endpoint, options = {}) => {
    const token = getToken();

    if (!token) {
      throw new Error(
        "Authentication token not found. Please log in again."
      );
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        result.message ||
          result.error ||
          `Request failed (${response.status})`
      );
    }

    return result;
  };

  // ==================================================
  // FETCH USERS
  // ==================================================

  const fetchUsers = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await apiRequest(
        "/superadmin/credentials/users"
      );

      const data = response.data || {};

      const fetchedUsers = Array.isArray(data.users)
        ? data.users
        : [];

      setUsers(fetchedUsers);

      setStatistics(
        data.statistics || {
          totalAccounts: fetchedUsers.length,

          activeAccounts: fetchedUsers.filter(
            (user) =>
              normalizeStatus(user.status) === "active"
          ).length,

          inactiveAccounts: fetchedUsers.filter(
            (user) =>
              normalizeStatus(user.status) === "inactive"
          ).length,
        }
      );
    } catch (err) {
      console.error("Credential Management error:", err);

      setError(err.message || "Unable to load accounts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  // ==================================================
  // SEARCH AND FILTER
  // ==================================================

  const filteredUsers = useMemo(() => {
    const searchValue = search.toLowerCase().trim();

    return users.filter((user) => {
      const name = (user.name || "").toLowerCase();
      const email = (user.email || "").toLowerCase();
      const userId = String(user.userId || "").toLowerCase();
      const role = (user.role || "").toLowerCase();
      const status = normalizeStatus(user.status);

      const matchesSearch =
        !searchValue ||
        name.includes(searchValue) ||
        email.includes(searchValue) ||
        userId.includes(searchValue);

      const matchesRole =
        roleFilter === "All" ||
        role === roleFilter.toLowerCase();

      const matchesStatus =
        statusFilter === "All" ||
        status === statusFilter.toLowerCase();

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  // ==================================================
  // ACTIVATE / DEACTIVATE ACCOUNT
  // ==================================================

  const toggleAccountStatus = async (user) => {
    if (!user?.userId) {
      showNotification("User ID is missing.", "error");
      return;
    }

    const currentStatus = normalizeStatus(user.status);

    const newStatus =
      currentStatus === "active"
        ? "inactive"
        : "active";

    const actionText =
      newStatus === "active"
        ? "activate"
        : "deactivate";

    const confirmed = window.confirm(
      `Are you sure you want to ${actionText} ${
        user.name || "this account"
      }?`
    );

    if (!confirmed) return;

    try {
      setUpdatingUserId(user.userId);

      await apiRequest(
        `/superadmin/credentials/users/${encodeURIComponent(
          user.userId
        )}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: newStatus,
          }),
        }
      );

      showNotification(
        `Account successfully ${newStatus}.`,
        "success"
      );

      await fetchUsers(true);
    } catch (err) {
      console.error("Account status update error:", err);

      showNotification(
        err.message || "Unable to update account status.",
        "error"
      );
    } finally {
      setUpdatingUserId(null);
    }
  };

  // ==================================================
  // PASSWORD RESET
  // ==================================================

  const initiatePasswordReset = async () => {
    if (!resetUser?.userId) {
      showNotification("User ID is missing.", "error");
      return;
    }

    try {
      setResetLoading(true);

      const response = await apiRequest(
        `/superadmin/credentials/users/${encodeURIComponent(
          resetUser.userId
        )}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({}),
        }
      );

      showNotification(
        response.message ||
          "Password reset initiated successfully.",
        "success"
      );

      setResetUser(null);
    } catch (err) {
      console.error("Password reset error:", err);

      showNotification(
        err.message ||
          "Unable to initiate password reset.",
        "error"
      );
    } finally {
      setResetLoading(false);
    }
  };

  // ==================================================
  // STATUS
  // ==================================================

  const getStatusClass = (status) => {
    const normalized = normalizeStatus(status);

    if (normalized === "active") {
      return "cm-status-active";
    }

    if (normalized === "locked") {
      return "cm-status-locked";
    }

    return "cm-status-inactive";
  };

  const getStatusLabel = (status) => {
    const normalized = normalizeStatus(status);

    return (
      normalized.charAt(0).toUpperCase() +
      normalized.slice(1)
    );
  };

  // ==================================================
  // ACCOUNT DETAILS
  // ==================================================

  const openDetails = (user) => {
    setSelectedUser(user);
    setShowDetails(true);
  };

  // ==================================================
  // UI
  // ==================================================

  return (
    <div className="cm-page">
      <div className="cm-container">

        {/* HEADER */}
        <div className="cm-header">
          <div>
            <div className="cm-eyebrow">
              SUPER ADMIN CONTROL CENTER
            </div>

            <h1>Credential & Account Management</h1>

            <p>
              Manage user accounts, monitor account activity,
              and control access securely.
            </p>
          </div>

          <div className="cm-header-icon">
            <ShieldCheck size={28} />
          </div>
        </div>

        {/* STATISTICS */}
        <div className="cm-stats-grid">

          <div className="cm-stat-card">
            <div className="cm-stat-icon blue">
              <Users size={20} />
            </div>

            <div>
              <p>Total Accounts</p>
              <h2>{statistics.totalAccounts}</h2>
            </div>
          </div>

          <div className="cm-stat-card">
            <div className="cm-stat-icon green">
              <UserCheck size={20} />
            </div>

            <div>
              <p>Active Accounts</p>
              <h2>{statistics.activeAccounts}</h2>
            </div>
          </div>

          <div className="cm-stat-card">
            <div className="cm-stat-icon red">
              <UserX size={20} />
            </div>

            <div>
              <p>Inactive Accounts</p>
              <h2>{statistics.inactiveAccounts}</h2>
            </div>
          </div>

          <div className="cm-stat-card">
            <div className="cm-stat-icon orange">
              <Activity size={20} />
            </div>

            <div>
              <p>Filtered Accounts</p>
              <h2>{filteredUsers.length}</h2>
            </div>
          </div>

        </div>

        {/* NOTIFICATION */}
        {notification && (
          <div
            className={`cm-notification ${
              notification.type === "error"
                ? "cm-notification-error"
                : "cm-notification-success"
            }`}
          >
            {notification.type === "error" ? (
              <ShieldAlert size={18} />
            ) : (
              <CheckCircle2 size={18} />
            )}

            <span>{notification.message}</span>

            <button
              type="button"
              onClick={() => setNotification(null)}
              className="cm-notification-close"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* ERROR */}
        {error && (
          <div className="cm-notification cm-notification-error">
            <ShieldAlert size={18} />

            <div>
              <strong>Unable to load accounts</strong>

              <p>{error}</p>

              <button
                className="cm-btn-primary"
                onClick={() => fetchUsers()}
                style={{ marginTop: "10px" }}
              >
                <RefreshCw size={16} />
                Retry
              </button>
            </div>
          </div>
        )}

        {/* ACCOUNT DIRECTORY */}
        <div className="cm-card">

          <div className="cm-card-header">
            <div>
              <h2>Account Directory</h2>

              <p>
                Search users and manage their account access.
              </p>
            </div>

            <button
              className="cm-btn-secondary"
              onClick={() => fetchUsers(true)}
              disabled={refreshing}
            >
              {refreshing ? (
                <Loader2 size={16} className="cm-spinner" />
              ) : (
                <RefreshCw size={16} />
              )}

              Refresh
            </button>
          </div>

          {/* FILTERS */}
          <div className="cm-filters">

            <div className="cm-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search name, email or user ID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="cm-search-clear"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="cm-filter-select">
              <Filter size={15} />

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="All">All Roles</option>
                <option value="super_admin">Super Admin</option>
                <option value="admin">Admin</option>
                <option value="teacher">Teacher</option>
                <option value="student">Student</option>
              </select>

              <ChevronDown size={15} />
            </div>

            <div className="cm-filter-select">
              <Activity size={15} />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="locked">Locked</option>
              </select>

              <ChevronDown size={15} />
            </div>

          </div>

          {/* TABLE */}
          <div className="cm-table-wrapper">
            <table className="cm-table">

              <thead>
                <tr>
                  <th>User</th>
                  <th>User ID</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6">
                      <div className="cm-empty">
                        <Loader2
                          size={22}
                          className="cm-spinner"
                        />

                        <p>Loading accounts...</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user.userId}>

                      {/* USER */}
                      <td>
                        <div className="cm-user">
                          <div className="cm-avatar">
                            {getInitials(user.name)}
                          </div>

                          <div className="cm-user-info">
                            <strong>
                              {user.name || "Unnamed User"}
                            </strong>

                            <span>
                              {user.email || "No email"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* USER ID */}
                      <td>
                        <span className="cm-user-id">
                          {user.userId || "N/A"}
                        </span>
                      </td>

                      {/* ROLE */}
                      <td>
                        <span className="cm-role">
                          {formatRole(user.role)}
                        </span>
                      </td>

                      {/* CREATED */}
                      <td>
                        <div className="cm-login">
                          <Clock3 size={14} />
                          {formatDate(user.createdAt)}
                        </div>
                      </td>

                      {/* STATUS */}
                      <td>
                        <span
                          className={`cm-status ${getStatusClass(
                            user.status
                          )}`}
                        >
                          <span className="cm-status-dot" />

                          {getStatusLabel(user.status)}
                        </span>
                      </td>

                      {/* ACTIONS */}
                      <td>
                        <div className="cm-actions">

                          {/* ACTIVATE / DEACTIVATE */}
                          <button
                            className={`cm-action-btn ${
                              normalizeStatus(user.status) === "active"
                                ? "deactivate"
                                : "activate"
                            }`}
                            title={
                              normalizeStatus(user.status) === "active"
                                ? "Deactivate Account"
                                : "Activate Account"
                            }
                            disabled={
                              updatingUserId === user.userId
                            }
                            onClick={() => toggleAccountStatus(user)}
                          >
                            {updatingUserId === user.userId ? (
                              <Loader2
                                size={16}
                                className="cm-spinner"
                              />
                            ) : normalizeStatus(user.status) === "active" ? (
                              <Ban size={16} />
                            ) : (
                              <CheckCircle2 size={16} />
                            )}
                          </button>

                          {/* RESET PASSWORD */}
                          <button
                            className="cm-action-btn reset"
                            title="Reset Password"
                            onClick={() => setResetUser(user)}
                            disabled={
                              updatingUserId === user.userId
                            }
                          >
                            <KeyRound size={16} />
                          </button>

                          {/* VIEW DETAILS */}
                          <button
                            className="cm-action-btn view"
                            title="View Account"
                            onClick={() => openDetails(user)}
                          >
                            <Eye size={16} />
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))
                )}

                {!loading && filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan="6">
                      <div className="cm-empty">
                        <Users size={28} />

                        <p>No accounts found.</p>

                        <span>
                          Try changing your search or filters.
                        </span>
                      </div>
                    </td>
                  </tr>
                )}

              </tbody>
            </table>
          </div>

          {/* TABLE FOOTER */}
          <div className="cm-table-footer">
            <span>
              Showing <strong>{filteredUsers.length}</strong> of{" "}
              <strong>{users.length}</strong> accounts
            </span>
          </div>
        </div>

        {/* SECURITY NOTICE */}
        <div className="cm-security-notice">
          <ShieldAlert size={20} />

          <div>
            <strong>Security Notice</strong>

            <p>
              Account operations are protected by server-side
              authorization. Credential operations should be
              securely processed and recorded in the activity log.
            </p>
          </div>
        </div>

      </div>

      {/* PASSWORD RESET MODAL */}
      {resetUser && (
        <div
          className="cm-modal-overlay"
          onClick={(e) => {
            if (
              e.target === e.currentTarget &&
              !resetLoading
            ) {
              setResetUser(null);
            }
          }}
        >
          <div className="cm-modal">

            <button
              className="cm-modal-close"
              onClick={() =>
                !resetLoading && setResetUser(null)
              }
              disabled={resetLoading}
            >
              <X size={20} />
            </button>

            <div className="cm-modal-icon">
              <KeyRound size={24} />
            </div>

            <h2>Reset User Password</h2>

            <p className="cm-modal-description">
              Are you sure you want to initiate a password
              reset for this account?
            </p>

            {/* USER INFORMATION */}
            <div className="cm-modal-user">
              <div className="cm-avatar">
                {getInitials(resetUser.name)}
              </div>

              <div>
                <strong>
                  {resetUser.name || "Unnamed User"}
                </strong>

                <span>
                  {resetUser.email || "No email available"}
                </span>
              </div>
            </div>

            {/* SECURITY INFORMATION */}
            <div className="cm-reset-info">
              <ShieldAlert size={18} />

              <p>
                This will initiate the password reset process
                for this account. The user will need to set
                a new password.
              </p>
            </div>

            {/* MODAL BUTTONS */}
            <div className="cm-modal-actions">

              <button
                className="cm-btn-secondary"
                onClick={() => setResetUser(null)}
                disabled={resetLoading}
              >
                Cancel
              </button>

              <button
                className="cm-btn-primary"
                onClick={initiatePasswordReset}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <>
                    <Loader2
                      size={16}
                      className="cm-spinner"
                    />
                    Processing...
                  </>
                ) : (
                  <>
                    <KeyRound size={16} />
                    Confirm Reset
                  </>
                )}
              </button>

            </div>

          </div>
        </div>
      )}

      {/* ACCOUNT DETAILS MODAL */}
      {showDetails && selectedUser && (
        <div
          className="cm-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowDetails(false);
            }
          }}
        >
          <div className="cm-modal">

            <button
              className="cm-modal-close"
              onClick={() => setShowDetails(false)}
            >
              <X size={20} />
            </button>

            <div className="cm-modal-icon">
              <UserRound size={24} />
            </div>

            <h2>Account Details</h2>

            <div className="cm-details">

              <div>
                <label>Full Name</label>
                <strong>
                  {selectedUser.name || "Not available"}
                </strong>
              </div>

              <div>
                <label>Email Address</label>
                <strong>
                  {selectedUser.email || "Not available"}
                </strong>
              </div>

              <div>
                <label>User ID</label>
                <strong className="cm-detail-user-id">
                  {selectedUser.userId || "Not available"}
                </strong>
              </div>

              <div>
                <label>Role</label>
                <strong>
                  {formatRole(selectedUser.role)}
                </strong>
              </div>

              <div>
                <label>Account Status</label>
                <strong>
                  {getStatusLabel(selectedUser.status)}
                </strong>
              </div>

              <div>
                <label>Account Created</label>
                <strong>
                  {formatDate(selectedUser.createdAt)}
                </strong>
              </div>

              <div>
                <label>Last Updated</label>
                <strong>
                  {formatDate(selectedUser.updatedAt)}
                </strong>
              </div>

            </div>

            <div className="cm-modal-actions">
              <button
                className="cm-btn-primary"
                onClick={() => setShowDetails(false)}
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}