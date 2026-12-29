import { useState } from "react";
import {
  Search,
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Send,
  X,
} from "lucide-react";

function Notifications() {
  const [notifications, setNotifications] = useState([]);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showModal, setShowModal] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    message: "",
    type: "",
    recipientType: "",
  });

  const filteredNotifications = notifications.filter(
    (notification) => {
      const searchValue = search.toLowerCase();

      const matchesSearch =
        notification.title
          ?.toLowerCase()
          .includes(searchValue) ||
        notification.message
          ?.toLowerCase()
          .includes(searchValue);

      const matchesType =
        !typeFilter ||
        notification.type === typeFilter;

      const matchesStatus =
        !statusFilter ||
        notification.status === statusFilter;

      return (
        matchesSearch &&
        matchesType &&
        matchesStatus
      );
    }
  );

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const openModal = () => {
    setFormData({
      title: "",
      message: "",
      type: "",
      recipientType: "",
    });

    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
  };

  const handleSend = async (e) => {
    e.preventDefault();

    /*
      Backend integration:

      POST /notifications

      The backend will create notifications
      for the selected recipients.
    */

    console.log("Notification:", formData);

    closeModal();
  };

  const markAsRead = async (id) => {
    /*
      Backend:
      PUT /notifications/:id/read
    */

    console.log("Mark notification as read:", id);
  };

  const markAllAsRead = async () => {
    /*
      Backend:
      PUT /notifications/read-all
    */

    console.log("Mark all notifications as read");
  };

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this notification?"
    );

    if (!confirmed) return;

    /*
      Backend:
      DELETE /notifications/:id
    */

    console.log("Delete notification:", id);
  };

  return (
    <div className="management-page">

      {/* Header */}
      <div className="page-header">

        <div>
          <h1>Notifications</h1>

          <p>
            Manage system notifications and announcements
          </p>
        </div>

        <div className="header-actions">

          <button
            className="secondary-btn"
            onClick={markAllAsRead}
          >
            <CheckCheck size={18} />
            Mark All Read
          </button>

          <button
            className="primary-btn"
            onClick={openModal}
          >
            <Send size={18} />
            Send Notification
          </button>

        </div>

      </div>

      {/* Filters */}
      <div className="filter-card">

        <div className="search-box">

          <Search size={18} />

          <input
            type="text"
            placeholder="Search notifications..."
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />

        </div>

        <select
          value={typeFilter}
          onChange={(e) =>
            setTypeFilter(e.target.value)
          }
        >
          <option value="">All Types</option>
          <option value="attendance">
            Attendance
          </option>
          <option value="shortage">
            Shortage
          </option>
          <option value="correction">
            Correction
          </option>
          <option value="timetable">
            Timetable
          </option>
          <option value="announcement">
            Announcement
          </option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value)
          }
        >
          <option value="">All Status</option>
          <option value="unread">Unread</option>
          <option value="read">Read</option>
        </select>

      </div>

      {/* Notifications */}
      <div className="table-card">

        <div className="notification-list">

          {filteredNotifications.length === 0 ? (

            <div className="empty-state notification-empty">

              <Bell size={32} />

              <h3>No notifications found</h3>

              <p>
                Notifications will appear here when
                the backend provides them.
              </p>

            </div>

          ) : (

            filteredNotifications.map(
              (notification) => (

                <div
                  key={notification.id}
                  className={`notification-item ${
                    notification.status === "unread"
                      ? "unread"
                      : ""
                  }`}
                >

                  <div className="notification-icon">
                    <Bell size={20} />
                  </div>

                  <div className="notification-content">

                    <div className="notification-top">

                      <h3>
                        {notification.title}
                      </h3>

                      {notification.status ===
                        "unread" && (
                        <span className="status-badge">
                          Unread
                        </span>
                      )}

                    </div>

                    <p>
                      {notification.message}
                    </p>

                    <div className="notification-meta">

                      <span>
                        {notification.type || "—"}
                      </span>

                      <span>
                        {notification.createdAt || "—"}
                      </span>

                    </div>

                  </div>

                  <div className="action-buttons">

                    {notification.status ===
                      "unread" && (
                      <button
                        className="icon-btn"
                        title="Mark as Read"
                        onClick={() =>
                          markAsRead(
                            notification.id
                          )
                        }
                      >
                        <Check size={17} />
                      </button>
                    )}

                    <button
                      className="icon-btn danger"
                      title="Delete"
                      onClick={() =>
                        handleDelete(
                          notification.id
                        )
                      }
                    >
                      <Trash2 size={17} />
                    </button>

                  </div>

                </div>

              )
            )

          )}

        </div>

      </div>

      {/* Send Notification Modal */}
      {showModal && (
        <div className="modal-overlay">

          <div className="modal">

            <div className="modal-header">

              <div>
                <h2>Send Notification</h2>

                <p>
                  Send an announcement or system
                  notification
                </p>
              </div>

              <button
                className="modal-close"
                onClick={closeModal}
              >
                <X size={20} />
              </button>

            </div>

            <form onSubmit={handleSend}>

              <div className="form-grid">

                <div className="form-group full-width">

                  <label>Title</label>

                  <input
                    type="text"
                    name="title"
                    placeholder="Notification title"
                    value={formData.title}
                    onChange={handleChange}
                    required
                  />

                </div>

                <div className="form-group">

                  <label>Notification Type</label>

                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleChange}
                    required
                  >
                    <option value="">
                      Select Type
                    </option>

                    <option value="attendance">
                      Attendance
                    </option>

                    <option value="shortage">
                      Shortage
                    </option>

                    <option value="correction">
                      Correction
                    </option>

                    <option value="timetable">
                      Timetable
                    </option>

                    <option value="announcement">
                      Announcement
                    </option>
                  </select>

                </div>

                <div className="form-group">

                  <label>Recipients</label>

                  <select
                    name="recipientType"
                    value={formData.recipientType}
                    onChange={handleChange}
                    required
                  >
                    <option value="">
                      Select Recipients
                    </option>

                    <option value="all">
                      Everyone
                    </option>

                    <option value="students">
                      Students
                    </option>

                    <option value="teachers">
                      Teachers
                    </option>

                    <option value="admins">
                      Admins
                    </option>
                  </select>

                </div>

                <div className="form-group full-width">

                  <label>Message</label>

                  <textarea
                    name="message"
                    placeholder="Write notification message..."
                    value={formData.message}
                    onChange={handleChange}
                    rows="5"
                    required
                  />

                </div>

              </div>

              <div className="modal-actions">

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={closeModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                >
                  <Send size={17} />
                  Send Notification
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

    </div>
  );
}

export default Notifications;