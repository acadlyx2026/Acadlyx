import {
  Bell,
  Search,
  Menu,
  UserCircle,
  Check,
  CheckCheck,
  Trash2,
  X,
  LoaderCircle,
  Inbox,
} from "lucide-react";

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import api from "../../services/api";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";

function Navbar({ onMenuClick }) {
  const { user, socket } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const notificationRef = useRef(null);

  const role = user?.role;

  // ==================================================
  // PROFILE NAVIGATION
  // ==================================================

  const getProfilePath = () => {
    if (role === "teacher") return "/teacher/profile";
    if (role === "student") return "/student/profile";

    if (role === "admin") {
      return "/admin/dashboard";
    }

    return "/superadmin/dashboard";
  };

  // ==================================================
  // NORMALIZE API RESPONSE
  // ==================================================

  const extractNotifications = (response) => {
    const body = response?.data;

    if (Array.isArray(body)) {
      return body;
    }

    if (Array.isArray(body?.notifications)) {
      return body.notifications;
    }

    if (Array.isArray(body?.data)) {
      return body.data;
    }

    return [];
  };

  // ==================================================
  // FETCH NOTIFICATIONS
  // ==================================================

  const fetchNotifications = useCallback(async () => {
    if (!user) return;

    try {
      setLoadingNotifications(true);
      setNotificationError("");

      const [
        notificationsResponse,
        countResponse,
      ] = await Promise.all([
        api.get("/api/notifications/"),
        api.get("/api/notifications/unread-count"),
      ]);

      const notificationList =
        extractNotifications(notificationsResponse);

      setNotifications(notificationList);

      const countData = countResponse?.data;

      const count =
        typeof countData === "number"
          ? countData
          : Number(
              countData?.count ??
              countData?.unreadCount ??
              countData?.unread_count ??
              0
            );

      setUnreadCount(
        Number.isFinite(count) ? count : 0
      );
    } catch (error) {
      console.error(
        "Failed to fetch notifications:",
        error
      );

      setNotificationError(
        "Unable to load notifications."
      );
    } finally {
      setLoadingNotifications(false);
    }
  }, [user]);

  // ==================================================
// INITIAL NOTIFICATION FETCH
// ==================================================

useEffect(() => {
  const timer = window.setTimeout(() => {
    if (user) {
      fetchNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
  }, 0);

  return () => {
    window.clearTimeout(timer);
  };
}, [user, fetchNotifications]);
  // ==================================================
  // REAL-TIME SOCKET.IO NOTIFICATIONS
  // ==================================================

  useEffect(() => {
    if (!socket) return;

    const handleNotification = (notification) => {
      if (!notification) return;

      const notificationId =
        notification.notificationId ||
        notification.notification_id ||
        notification.id;

      if (!notificationId) {
        fetchNotifications();
        return;
      }

      const newNotification = {
        ...notification,
        notificationId,
        isRead: false,
      };

      setNotifications((previous) => {
        const alreadyExists = previous.some(
          (item) =>
            item.notificationId === notificationId
        );

        if (alreadyExists) {
          return previous;
        }

        return [
          newNotification,
          ...previous,
        ];
      });

      setUnreadCount((previous) => previous + 1);
    };

    socket.on("notification", handleNotification);

    return () => {
      socket.off("notification", handleNotification);
    };
  }, [socket, fetchNotifications]);

  // ==================================================
  // CLOSE DROPDOWN WHEN CLICKING OUTSIDE
  // ==================================================

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        handleOutsideClick
      );
    };
  }, []);

  // ==================================================
  // CLOSE DROPDOWN WITH ESCAPE
  // ==================================================

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  // ==================================================
  // MARK ONE NOTIFICATION AS READ
  // ==================================================

  const markAsRead = async (notification) => {
    const notificationId = notification.notificationId;

    if (!notificationId || notification.isRead) {
      return;
    }

    try {
      await api.put(
        `/api/notifications/${notificationId}/read`
      );

      setNotifications((previous) =>
        previous.map((item) =>
          item.notificationId === notificationId
            ? { ...item, isRead: true }
            : item
        )
      );

      setUnreadCount((previous) =>
        Math.max(0, previous - 1)
      );
    } catch (error) {
      console.error(
        "Failed to mark notification as read:",
        error
      );
    }
  };

  // ==================================================
  // MARK ALL AS READ
  // ==================================================

  const markAllAsRead = async () => {
    if (unreadCount === 0) return;

    try {
      await api.put("/api/notifications/read-all");

      setNotifications((previous) =>
        previous.map((item) => ({
          ...item,
          isRead: true,
        }))
      );

      setUnreadCount(0);
    } catch (error) {
      console.error(
        "Failed to mark all notifications as read:",
        error
      );
    }
  };

  // ==================================================
  // DELETE NOTIFICATION
  // ==================================================

  const deleteNotification = async (notification) => {
    const notificationId = notification.notificationId;

    if (!notificationId) return;

    try {
      await api.delete(
        `/api/notifications/${notificationId}`
      );

      setNotifications((previous) =>
        previous.filter(
          (item) =>
            item.notificationId !== notificationId
        )
      );

      if (!notification.isRead) {
        setUnreadCount((previous) =>
          Math.max(0, previous - 1)
        );
      }
    } catch (error) {
      console.error(
        "Failed to delete notification:",
        error
      );
    }
  };

  // ==================================================
  // FORMAT DATE
  // ==================================================

  const formatDate = (dateValue) => {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ==================================================
  // NOTIFICATION PAGE
  // ==================================================

  const getNotificationPath = () => {
    if (role === "student") {
      return "/student/notifications";
    }

    if (role === "admin") {
      return "/admin/notifications";
    }

    return null;
  };

  const openNotification = async (notification) => {
    if (!notification.isRead) {
      await markAsRead(notification);
    }

    setDropdownOpen(false);

    const path = getNotificationPath();

    if (path) {
      navigate(path);
    }
  };

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <header className="navbar">

      {/* MOBILE MENU */}

      <button
        type="button"
        className="mobile-menu-button"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
      >
        <Menu size={22} />
      </button>

      {/* SEARCH */}

      <div className="navbar-search">
        <Search size={18} />

        <input
          type="search"
          placeholder="Search..."
          aria-label="Search"
        />
      </div>

      {/* RIGHT ACTIONS */}

      <div className="navbar-actions">

        {/* NOTIFICATIONS */}

        <div
          className="notification-container"
          ref={notificationRef}
        >
          <button
            type="button"
            className={`icon-button ${
              dropdownOpen
                ? "notification-active"
                : ""
            }`}
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={dropdownOpen}
            onClick={() => {
              const opening = !dropdownOpen;

              setDropdownOpen(opening);

              if (opening) {
                fetchNotifications();
              }
            }}
          >
            <Bell size={20} />

            {unreadCount > 0 && (
              <span className="notification-badge">
                {unreadCount > 99
                  ? "99+"
                  : unreadCount}
              </span>
            )}
          </button>

          {/* NOTIFICATION DROPDOWN */}

          {dropdownOpen && (
            <div className="notification-dropdown">

              <div className="notification-header">

                <div>
                  <h3>Notifications</h3>

                  <span>
                    {unreadCount} unread
                  </span>
                </div>

                <div className="notification-header-actions">

                  {unreadCount > 0 && (
                    <button
                      type="button"
                      className="notification-mark-all"
                      onClick={markAllAsRead}
                      title="Mark all as read"
                    >
                      <CheckCheck size={16} />
                      <span>Mark all read</span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="notification-close"
                    onClick={() => setDropdownOpen(false)}
                    aria-label="Close notifications"
                  >
                    <X size={18} />
                  </button>

                </div>
              </div>

              {/* NOTIFICATION LIST */}

              <div className="notification-list">

                {loadingNotifications &&
                notifications.length === 0 ? (
                  <div className="notification-loading">
                    <LoaderCircle
                      size={24}
                      className="notification-spinner"
                    />

                    <span>
                      Loading notifications...
                    </span>
                  </div>
                ) : notificationError &&
                  notifications.length === 0 ? (
                  <div className="notification-empty">

                    <p>{notificationError}</p>

                    <button
                      type="button"
                      onClick={fetchNotifications}
                    >
                      Try again
                    </button>

                  </div>
                ) : notifications.length === 0 ? (
                  <div className="notification-empty">

                    <Inbox size={34} />

                    <strong>
                      No notifications
                    </strong>

                    <span>
                      You're all caught up!
                    </span>

                  </div>
                ) : (
                  notifications.map((notification) => (
                    <div
                      key={notification.notificationId}
                      className={`notification-item ${
                        notification.isRead
                          ? "read"
                          : "unread"
                      }`}
                    >

                      <button
                        type="button"
                        className="notification-content"
                        onClick={() =>
                          openNotification(notification)
                        }
                      >

                        <div className="notification-item-title">

                          {!notification.isRead && (
                            <span className="notification-unread-indicator" />
                          )}

                          <strong>
                            {notification.title ||
                              "Notification"}
                          </strong>

                        </div>

                        <p>
                          {notification.message || ""}
                        </p>

                        <span className="notification-date">
                          {formatDate(
                            notification.createdAt
                          )}
                        </span>

                      </button>

                      <div className="notification-item-actions">

                        {!notification.isRead && (
                          <button
                            type="button"
                            title="Mark as read"
                            aria-label="Mark as read"
                            onClick={() =>
                              markAsRead(notification)
                            }
                          >
                            <Check size={16} />
                          </button>
                        )}

                        <button
                          type="button"
                          title="Delete notification"
                          aria-label="Delete notification"
                          onClick={() =>
                            deleteNotification(notification)
                          }
                        >
                          <Trash2 size={15} />
                        </button>

                      </div>
                    </div>
                  ))
                )}

              </div>

              {/* FOOTER */}

              {(role === "student" ||
                role === "admin") && (
                <div className="notification-footer">

                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      navigate(getNotificationPath());
                    }}
                  >
                    View all notifications
                  </button>

                </div>
              )}

            </div>
          )}
        </div>

        {/* PROFILE */}

        <button
          type="button"
          className="profile"
          onClick={() => navigate(getProfilePath())}
          aria-label="Open profile"
        >
          <div className="profile-avatar">
            {user?.name
              ? user.name.charAt(0).toUpperCase()
              : "U"}
          </div>

          <div className="profile-info">

            <strong>
              {user?.name || "User"}
            </strong>

            <span>
              {role === "super_admin"
                ? "Super Admin"
                : role
                  ? role.charAt(0).toUpperCase() +
                    role.slice(1)
                  : "Account"}
            </span>

          </div>

          <UserCircle
            size={20}
            className="profile-arrow"
          />
        </button>

      </div>
    </header>
  );
}

export default Navbar;