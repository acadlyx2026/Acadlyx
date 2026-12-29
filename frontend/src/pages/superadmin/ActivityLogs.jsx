import { useEffect, useState } from "react";
import {
  Activity,
  RefreshCw,
  Search,
  Eye,
  X,
  AlertCircle,
  ShieldCheck,
  Users,
  Filter,
  Clock,
  FileText,
  ChevronRight,
} from "lucide-react";
import api from "../../services/api";


function ActivityLogs() {
  const [logs, setLogs] = useState([]);

  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [action, setAction] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedLog, setSelectedLog] = useState(null);

  // ==============================
  // FETCH LOGS
  // ==============================

  useEffect(() => {
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/superadmin/activity-logs");

      const data = response.data;

      if (data.success) {
        setLogs(data.logs || []);
      } else {
        setError(data.message || "Failed to load activity logs.");
      }
    } catch (err) {
      console.error("Activity logs error:", err);

      setError(err.response?.data?.message || "Unable to load activity logs.");
    } finally {
      setLoading(false);
    }
  };

  // ==============================
  // FILTER LOGS
  // ==============================

  const filteredLogs = logs.filter((log) => {
    const searchText = search.trim().toLowerCase();

    const matchesSearch =
      !searchText ||
      String(log.userId || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.userName || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.name || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.email || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.action || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.resourceType || "")
        .toLowerCase()
        .includes(searchText) ||
      String(log.resourceId || "")
        .toLowerCase()
        .includes(searchText);

    const matchesRole =
      !role || String(log.role || "").toLowerCase() === role.toLowerCase();

    const matchesAction =
      !action ||
      String(log.action || "").toLowerCase() === action.toLowerCase();

    return matchesSearch && matchesRole && matchesAction;
  });

  // ==============================
  // UNIQUE ACTIONS
  // ==============================

  const uniqueActions = [
    ...new Set(logs.map((log) => log.action).filter(Boolean)),
  ];

  // ==============================
  // FORMAT DATE
  // ==============================

  const formatDate = (value) => {
    if (!value) return "—";

    try {
      return new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return value;
    }
  };

  // ==============================
  // FORMAT ACTION
  // ==============================

  const formatAction = (value) => {
    if (!value) return "—";

    return String(value)
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  // ==============================
  // ACTION BADGE
  // ==============================

  const getActionClass = (value) => {
    const actionName = String(value || "").toLowerCase();

    if (actionName.includes("delete") || actionName.includes("remove")) {
      return "activity-badge-danger";
    }

    if (actionName.includes("create") || actionName.includes("add")) {
      return "activity-badge-success";
    }

    if (actionName.includes("update") || actionName.includes("edit")) {
      return "activity-badge-warning";
    }

    if (actionName.includes("login") || actionName.includes("logout")) {
      return "activity-badge-info";
    }

    return "activity-badge-neutral";
  };

  // ==============================
  // CLEAR FILTERS
  // ==============================

  const clearFilters = () => {
    setSearch("");
    setRole("");
    setAction("");
  };

  const hasFilters = search || role || action;

  // ==============================
  // UI
  // ==============================

  return (
    <div className="att-page activity-page">
      <div className="att-container">
        {/* PAGE HEADER */}

        <div className="att-page-header activity-page-header">
          <div>
            <span className="att-eyebrow">SYSTEM MONITORING</span>

            <h1 className="att-page-title">Activity Logs</h1>

            <p className="att-page-description">
              Monitor user activities, track system changes, and review
              important events across Acadlyx.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={fetchLogs}
            disabled={loading}
          >
            <RefreshCw size={17} className={loading ? "activity-spin" : ""} />

            {loading ? "Refreshing..." : "Refresh Logs"}
          </button>
        </div>

        {/* ERROR */}

        {error && (
          <div className="att-alert att-alert-danger activity-alert">
            <AlertCircle size={18} />

            <span>{error}</span>
          </div>
        )}

        {/* STATISTICS */}

        <div className="att-stats-grid activity-stats-grid">
          {/* TOTAL ACTIVITIES */}

          <div className="att-stat-card">
            <div className="att-stat-icon activity-icon-blue">
              <Activity size={21} />
            </div>

            <div>
              <div className="att-stat-label">Total Activities</div>

              <div className="att-stat-value">{logs.length}</div>

              <div className="activity-stat-caption">
                Recorded system activities
              </div>
            </div>
          </div>

          {/* FILTERED */}

          <div className="att-stat-card">
            <div className="att-stat-icon activity-icon-purple">
              <Filter size={21} />
            </div>

            <div>
              <div className="att-stat-label">Filtered Results</div>

              <div className="att-stat-value">{filteredLogs.length}</div>

              <div className="activity-stat-caption">Matching your filters</div>
            </div>
          </div>

          {/* ACTION TYPES */}

          <div className="att-stat-card">
            <div className="att-stat-icon activity-icon-green">
              <FileText size={21} />
            </div>

            <div>
              <div className="att-stat-label">Action Types</div>

              <div className="att-stat-value">{uniqueActions.length}</div>

              <div className="activity-stat-caption">
                Unique recorded actions
              </div>
            </div>
          </div>
        </div>

        {/* FILTER PANEL */}

        <div className="att-card activity-filter-card">
          <div className="activity-section-header">
            <div className="activity-section-icon">
              <Search size={20} />
            </div>

            <div>
              <h2 className="att-card-title">Activity History</h2>

              <p className="att-card-description">
                Search and filter system activities.
              </p>
            </div>
          </div>

          <div className="activity-filter-grid">
            {/* SEARCH */}

            <div className="activity-search-wrapper">
              <Search size={17} />

              <input
                type="text"
                placeholder="Search user, action, resource..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="activity-search-clear"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {/* ROLE FILTER */}

            <select
              className="att-select activity-filter-select"
              value={role}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="admin">Admin</option>
              <option value="teacher">Teacher</option>
              <option value="student">Student</option>
            </select>

            {/* ACTION FILTER */}

            <select
              className="att-select activity-filter-select"
              value={action}
              onChange={(e) => setAction(e.target.value)}
            >
              <option value="">All Actions</option>

              {uniqueActions.map((item) => (
                <option key={item} value={item}>
                  {formatAction(item)}
                </option>
              ))}
            </select>

            {/* CLEAR FILTERS */}

            {hasFilters && (
              <button
                type="button"
                className="att-btn att-btn-secondary activity-clear-btn"
                onClick={clearFilters}
              >
                <X size={16} />
                Clear Filters
              </button>
            )}
          </div>

          {/* FILTER SUMMARY */}

          <div className="activity-filter-summary">
            <div className="activity-filter-summary-left">
              <div className="activity-live-dot" />

              <span>
                Showing <strong>{filteredLogs.length}</strong> of{" "}
                <strong>{logs.length}</strong> activities
              </span>
            </div>

            {hasFilters && (
              <span className="activity-filter-active">Filters Active</span>
            )}
          </div>
        </div>

        {/* ACTIVITY TABLE */}

        <div className="att-card activity-table-card">
          <div className="activity-table-header">
            <div className="activity-section-icon activity-section-icon-gray">
              <Clock size={20} />
            </div>

            <div>
              <h2 className="att-card-title">Activity Records</h2>

              <p className="att-card-description">
                {filteredLogs.length} record
                {filteredLogs.length !== 1 ? "s" : ""} found
              </p>
            </div>
          </div>

          <div className="att-table-container activity-table-container">
            {loading ? (
              <div className="activity-loading">
                <RefreshCw size={24} className="activity-spin" />

                <p>Loading activity logs...</p>
              </div>
            ) : filteredLogs.length === 0 ? (
              <div className="activity-empty">
                <div className="activity-empty-icon">
                  <Activity size={32} />
                </div>

                <h3>No activity logs found</h3>

                <p>
                  {hasFilters
                    ? "Try changing your search or filters."
                    : "System activities will appear here."}
                </p>

                {hasFilters && (
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={clearFilters}
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <table className="att-table activity-table">
                <thead>
                  <tr>
                    <th>Date & Time</th>
                    <th>User</th>
                    <th>Role</th>
                    <th>Activity</th>
                    <th>Resource</th>
                    <th>Resource ID</th>
                    <th>Details</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredLogs.map((log, index) => (
                    <tr
                      key={
                        log.logId || `${log.userId}-${log.createdAt}-${index}`
                      }
                    >
                      {/* DATE */}

                      <td>
                        <div className="activity-date-cell">
                          <Clock size={14} />

                          <span>{formatDate(log.createdAt)}</span>
                        </div>
                      </td>

                      {/* USER */}

                      <td>
                        <div className="activity-user-cell">
                          <div className="activity-user-avatar">
                            {(
                              log.userName ||
                              log.name ||
                              log.email ||
                              log.userId ||
                              "U"
                            )
                              .charAt(0)
                              .toUpperCase()}
                          </div>

                          <div className="activity-user-details">
                            <span className="activity-user-name">
                              {log.userName ||
                                log.name ||
                                log.email ||
                                log.userId ||
                                "Unknown User"}
                            </span>

                            {log.email && (
                              <span className="activity-user-email">
                                {log.email}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* ROLE */}

                      <td>
                        <span className="activity-role-badge">
                          <ShieldCheck size={13} />

                          {formatAction(log.role)}
                        </span>
                      </td>

                      {/* ACTION */}

                      <td>
                        <span
                          className={`activity-action-badge ${getActionClass(
                            log.action,
                          )}`}
                        >
                          {formatAction(log.action)}
                        </span>
                      </td>

                      {/* RESOURCE */}

                      <td>
                        <span className="activity-resource">
                          {log.resourceType || "—"}
                        </span>
                      </td>

                      {/* RESOURCE ID */}

                      <td>
                        <span className="activity-resource-id">
                          {log.resourceId || "—"}
                        </span>
                      </td>

                      {/* DETAILS */}

                      <td>
                        <button
                          type="button"
                          className="att-icon-btn activity-view-btn"
                          title="View activity details"
                          onClick={() => setSelectedLog(log)}
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* DETAILS MODAL */}

      {selectedLog && (
        <div
          className="activity-modal-overlay"
          onClick={() => setSelectedLog(null)}
        >
          <div className="activity-modal" onClick={(e) => e.stopPropagation()}>
            {/* MODAL HEADER */}

            <div className="activity-modal-header">
              <div className="activity-modal-heading">
                <div className="activity-modal-icon">
                  <Activity size={21} />
                </div>

                <div>
                  <h2>Activity Details</h2>

                  <p>Complete information about this activity.</p>
                </div>
              </div>

              <button
                type="button"
                className="att-icon-btn activity-modal-close"
                onClick={() => setSelectedLog(null)}
              >
                <X size={20} />
              </button>
            </div>

            {/* MODAL CONTENT */}

            <div className="activity-modal-content">
              {/* LOG ID */}

              <div className="activity-detail-group">
                <label>Log ID</label>

                <div className="activity-detail-value">
                  {selectedLog.logId || "—"}
                </div>
              </div>

              {/* USER INFORMATION */}

              <div className="activity-detail-grid">
                <div className="activity-detail-group">
                  <label>User ID</label>

                  <div className="activity-detail-value">
                    {selectedLog.userId || "—"}
                  </div>
                </div>

                <div className="activity-detail-group">
                  <label>User</label>

                  <div className="activity-detail-value">
                    {selectedLog.userName ||
                      selectedLog.name ||
                      selectedLog.email ||
                      "—"}
                  </div>
                </div>
              </div>

              {/* ROLE & ACTION */}

              <div className="activity-detail-grid">
                <div className="activity-detail-group">
                  <label>Role</label>

                  <div className="activity-detail-value">
                    {formatAction(selectedLog.role)}
                  </div>
                </div>

                <div className="activity-detail-group">
                  <label>Action</label>

                  <div className="activity-detail-value">
                    {formatAction(selectedLog.action)}
                  </div>
                </div>
              </div>

              {/* RESOURCE */}

              <div className="activity-detail-grid">
                <div className="activity-detail-group">
                  <label>Resource Type</label>

                  <div className="activity-detail-value">
                    {selectedLog.resourceType || "—"}
                  </div>
                </div>

                <div className="activity-detail-group">
                  <label>Resource ID</label>

                  <div className="activity-detail-value">
                    {selectedLog.resourceId || "—"}
                  </div>
                </div>
              </div>

              {/* DATE */}

              <div className="activity-detail-group">
                <label>Created At</label>

                <div className="activity-detail-value">
                  {formatDate(selectedLog.createdAt)}
                </div>
              </div>
            </div>

            {/* MODAL FOOTER */}

            <div className="activity-modal-footer">
              <button
                type="button"
                className="att-btn att-btn-secondary"
                onClick={() => setSelectedLog(null)}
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

export default ActivityLogs;
