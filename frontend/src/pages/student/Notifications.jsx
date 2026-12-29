import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Search,
  AlertTriangle,
  CalendarDays,
  FileText,
  Megaphone,
  ClipboardCheck,
  Clock,
  Inbox,
  RefreshCw,
} from "lucide-react";

function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    /*
      Backend API:

      GET /student/notifications

      Expected response:

      [
        {
          id,
          title,
          message,
          type,
          isRead,
          createdAt
        }
      ]

      The backend identifies the logged-in
      student using the JWT.
    */

    setNotifications([]);
    setLoading(false);
  }, []);

  // ==========================================
  // FILTER NOTIFICATIONS
  // ==========================================

  const filteredNotifications = useMemo(() => {
    const value = search.toLowerCase().trim();

    return notifications.filter((notification) => {
      const matchesSearch =
        notification.title
          ?.toLowerCase()
          .includes(value) ||
        notification.message
          ?.toLowerCase()
          .includes(value);

      const matchesType =
        !typeFilter ||
        notification.type === typeFilter;

      const matchesStatus =
        !statusFilter ||
        (statusFilter === "unread"
          ? !notification.isRead
          : notification.isRead);

      return (
        matchesSearch &&
        matchesType &&
        matchesStatus
      );
    });
  }, [notifications, search, typeFilter, statusFilter]);

  // ==========================================
  // SUMMARY
  // ==========================================

  const unreadCount = notifications.filter(
    (notification) => !notification.isRead
  ).length;

  const readCount = notifications.filter(
    (notification) => notification.isRead
  ).length;

  // ==========================================
  // NOTIFICATION ICONS
  // ==========================================

  const getNotificationIcon = (type) => {
    switch (type) {
      case "attendance":
        return <ClipboardCheck size={21} />;

      case "shortage":
        return <AlertTriangle size={21} />;

      case "correction":
        return <FileText size={21} />;

      case "timetable":
        return <CalendarDays size={21} />;

      case "announcement":
        return <Megaphone size={21} />;

      default:
        return <Bell size={21} />;
    }
  };

  const getNotificationClass = (type) => {
    switch (type) {
      case "attendance":
        return "attendance";

      case "shortage":
        return "shortage";

      case "correction":
        return "correction";

      case "timetable":
        return "timetable";

      case "announcement":
        return "announcement";

      default:
        return "general";
    }
  };

  const getNotificationLabel = (type) => {
    switch (type) {
      case "attendance":
        return "Attendance";

      case "shortage":
        return "Attendance Shortage";

      case "correction":
        return "Correction Request";

      case "timetable":
        return "Timetable";

      case "announcement":
        return "Announcement";

      default:
        return "General";
    }
  };

  // ==========================================
  // MARK AS READ
  // ==========================================

  const markAsRead = async (id) => {
    /*
      Backend:

      PUT /student/notifications/{id}/read
    */

    setNotifications((current) =>
      current.map((notification) =>
        notification.id === id
          ? {
              ...notification,
              isRead: true,
            }
          : notification
      )
    );
  };

  // ==========================================
  // MARK ALL AS READ
  // ==========================================

  const markAllAsRead = async () => {
    /*
      Backend:

      PUT /student/notifications/read-all
    */

    setNotifications((current) =>
      current.map((notification) => ({
        ...notification,
        isRead: true,
      }))
    );
  };

  // ==========================================
  // DELETE NOTIFICATION
  // ==========================================

  const deleteNotification = async (id) => {
    /*
      Backend:

      DELETE /student/notifications/{id}
    */

    setNotifications((current) =>
      current.filter(
        (notification) => notification.id !== id
      )
    );
  };

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <div className="student-page student-notifications-page">
        <div className="notifications-loading">
          <div className="notifications-spinner" />

          <h3>Loading notifications</h3>

          <p>Please wait while we load your updates.</p>
        </div>
      </div>
    );
  }

  // ==========================================
  // MAIN
  // ==========================================

  return (
    <div className="student-page student-notifications-page">

      {/* ======================================
          HEADER
      ====================================== */}

      <div className="notifications-page-header">

        <div>
          <span className="notifications-eyebrow">
            STUDENT CENTER
          </span>

          <h1>Notifications</h1>

          <p>
            Stay updated with attendance, academic alerts,
            timetable changes and announcements.
          </p>
        </div>

        <div className="notifications-header-icon">
          <Bell size={27} />

          {unreadCount > 0 && (
            <span className="notifications-header-count">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </div>

      </div>

      {/* ======================================
          SUMMARY CARDS
      ====================================== */}

      <div className="notifications-summary-grid">

        {/* TOTAL */}

        <div className="student-card notifications-summary-card">

          <div className="notifications-summary-icon total">
            <Inbox size={20} />
          </div>

          <span>Total Notifications</span>

          <strong>{notifications.length}</strong>

          <small>All received notifications</small>

        </div>

        {/* UNREAD */}

        <div className="student-card notifications-summary-card">

          <div className="notifications-summary-icon unread">
            <Bell size={20} />
          </div>

          <span>Unread</span>

          <strong>{unreadCount}</strong>

          <small>Requires your attention</small>

        </div>

        {/* READ */}

        <div className="student-card notifications-summary-card">

          <div className="notifications-summary-icon read">
            <CheckCheck size={20} />
          </div>

          <span>Read</span>

          <strong>{readCount}</strong>

          <small>Already viewed</small>

        </div>

      </div>

      {/* ======================================
          ACTION CARD
      ====================================== */}

      <div className="student-card notifications-action-card">

        <div className="notifications-action-content">

          <div className="notifications-action-icon">
            <CheckCheck size={21} />
          </div>

          <div>
            <h3>Notification Inbox</h3>

            <p>
              {unreadCount > 0
                ? `You have ${unreadCount} unread notification${
                    unreadCount !== 1 ? "s" : ""
                  }.`
                : "You're all caught up with your notifications."}
            </p>
          </div>

        </div>

        <button
          type="button"
          className="notifications-mark-all-button"
          onClick={markAllAsRead}
          disabled={unreadCount === 0}
        >
          <CheckCheck size={17} />

          Mark All as Read
        </button>

      </div>

      {/* ======================================
          FILTERS
      ====================================== */}

      <div className="student-card notifications-filter-card">

        <div className="notifications-filter-header">
          <div>
            <h3>All Notifications</h3>

            <p>
              Search and filter your notifications.
            </p>
          </div>
        </div>

        <div className="notifications-filters">

          {/* SEARCH */}

          <div className="notifications-search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search notifications..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          {/* TYPE FILTER */}

          <select
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(event.target.value)
            }
          >
            <option value="">All Types</option>
            <option value="attendance">Attendance</option>
            <option value="shortage">Shortage</option>
            <option value="correction">Correction</option>
            <option value="timetable">Timetable</option>
            <option value="announcement">Announcement</option>
          </select>

          {/* STATUS FILTER */}

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="">All Notifications</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
          </select>

        </div>

      </div>

      {/* ======================================
          EMPTY STATE
      ====================================== */}

      {!loading && filteredNotifications.length === 0 && (
        <div className="student-card notifications-empty-state">

          <div className="notifications-empty-icon">
            <Bell size={32} />
          </div>

          <h3>
            {search || typeFilter || statusFilter
              ? "No matching notifications"
              : "You're all caught up!"}
          </h3>

          <p>
            {search || typeFilter || statusFilter
              ? "Try changing your search or filter settings."
              : "Your attendance updates, academic alerts and announcements will appear here."}
          </p>

        </div>
      )}

      {/* ======================================
          NOTIFICATION LIST
      ====================================== */}

      {!loading && filteredNotifications.length > 0 && (
        <div className="notifications-list">

          {filteredNotifications.map((notification) => {
            const notificationClass =
              getNotificationClass(notification.type);

            return (
              <div
                key={notification.id}
                className={`student-card notifications-item ${
                  notification.isRead
                    ? "read"
                    : "unread"
                }`}
              >

                {/* ICON */}

                <div
                  className={`notifications-item-icon ${notificationClass}`}
                >
                  {getNotificationIcon(notification.type)}
                </div>

                {/* CONTENT */}

                <div className="notifications-item-content">

                  <div className="notifications-item-top">

                    <h3>
                      {notification.title || "Notification"}
                    </h3>

                    <div className="notifications-item-badges">

                      <span
                        className={`notifications-type-badge ${notificationClass}`}
                      >
                        {getNotificationLabel(notification.type)}
                      </span>

                      {!notification.isRead && (
                        <span className="notifications-new-badge">
                          <span />
                          New
                        </span>
                      )}

                    </div>

                  </div>

                  <p className="notifications-item-message">
                    {notification.message || "—"}
                  </p>

                  <div className="notifications-item-footer">

                    <span className="notifications-item-date">
                      <Clock size={14} />

                      {notification.createdAt || "—"}
                    </span>

                    {!notification.isRead && (
                      <span className="notifications-unread-label">
                        Unread notification
                      </span>
                    )}

                  </div>

                </div>

                {/* ACTIONS */}

                <div className="notifications-item-actions">

                  {!notification.isRead && (
                    <button
                      type="button"
                      className="notifications-action-button mark-read"
                      title="Mark as read"
                      onClick={() =>
                        markAsRead(notification.id)
                      }
                    >
                      <Check size={17} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="notifications-action-button delete"
                    title="Delete notification"
                    onClick={() =>
                      deleteNotification(notification.id)
                    }
                  >
                    <Trash2 size={17} />
                  </button>

                </div>

              </div>
            );
          })}

        </div>
      )}

    </div>
  );
}

export default Notifications;