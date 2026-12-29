import { useCallback, useEffect, useState } from "react";

import {
  Users,
  UserRound,
  BookOpen,
  ClipboardCheck,
  CalendarDays,
  AlertTriangle,
  GraduationCap,
  Bell,
  RefreshCw,
  Activity,
  Clock,
  CheckCircle2,
  TrendingUp,
} from "lucide-react";

import api from "../../services/api";

function AdminDashboard() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  // ==================================================
  // FETCH DASHBOARD DATA
  // ==================================================

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/dashboard");

      const data = response.data;

      setDashboardData(
        data.dashboard || data.data || data
      );
    } catch (err) {
      console.error(
        "Failed to load admin dashboard:",
        err
      );

      setError(
        err.response?.data?.message ||
        "Unable to load dashboard data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // ==================================================
  // INITIAL LOAD
  // ==================================================

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchDashboard();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [fetchDashboard]);

  // ==================================================
  // DASHBOARD STATISTICS
  // ==================================================

  const statistics = [
    {
      title: "Total Students",
      value: dashboardData?.totalStudents,
      icon: Users,
      color: "blue",
      description: "Registered students",
    },
    {
      title: "Total Teachers",
      value: dashboardData?.totalTeachers,
      icon: UserRound,
      color: "purple",
      description: "Registered teachers",
    },
    {
      title: "Total Subjects",
      value: dashboardData?.totalSubjects,
      icon: BookOpen,
      color: "green",
      description: "Available subjects",
    },
    {
      title: "Today's Classes",
      value: dashboardData?.todaysClasses,
      icon: CalendarDays,
      color: "cyan",
      description: "Scheduled classes",
    },
    {
      title: "Attendance Today",
      value:
        dashboardData?.attendancePercentage !== undefined &&
        dashboardData?.attendancePercentage !== null
          ? `${dashboardData.attendancePercentage}%`
          : "—",
      icon: ClipboardCheck,
      color: "emerald",
      description: "Today's attendance",
    },
    {
      title: "Shortage Students",
      value: dashboardData?.shortageStudents,
      icon: AlertTriangle,
      color: "red",
      description: "Below attendance threshold",
    },
    {
      title: "Total Courses",
      value: dashboardData?.totalCourses,
      icon: GraduationCap,
      color: "indigo",
      description: "Academic courses",
    },
    {
      title: "Unread Notifications",
      value: dashboardData?.unreadNotifications,
      icon: Bell,
      color: "orange",
      description: "Pending notifications",
    },
  ];

  // ==================================================
  // DASHBOARD DATA COLLECTIONS
  // ==================================================

  const attendanceOverview =
    Array.isArray(dashboardData?.attendanceOverview)
      ? dashboardData.attendanceOverview
      : [];

  const shortageStudents =
    Array.isArray(dashboardData?.shortageOverview)
      ? dashboardData.shortageOverview
      : [];

  const recentActivities =
    Array.isArray(dashboardData?.recentActivity)
      ? dashboardData.recentActivity
      : [];

  // ==================================================
  // FORMAT DATE
  // ==================================================

  const formatDate = (dateValue) => {
    if (!dateValue) return "—";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "—";
    }

    return date.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <div className="att-page acadlyx-admin-dashboard">
      <div className="att-container">

        {/* ==========================================
            PAGE HEADER
        ========================================== */}

        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">
              ACADEMIC MANAGEMENT
            </span>

            <h1 className="att-page-title">
              Admin Dashboard
            </h1>

            <p className="att-page-description">
              Manage students, teachers, attendance
              and academic activities from one place.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={() => fetchDashboard(true)}
            disabled={refreshing || loading}
          >
            <RefreshCw
              size={16}
              className={refreshing ? "animate-spin" : ""}
            />

            {refreshing ? "Refreshing..." : "Refresh Dashboard"}
          </button>
        </div>

        {/* ==========================================
            LOADING STATE
        ========================================== */}

        {loading && (
          <div className="att-card">
            <div className="att-dashboard-loading">
              <div className="att-loading-spinner" />

              <h3>Loading Dashboard</h3>

              <p>
                Fetching the latest academic statistics...
              </p>
            </div>
          </div>
        )}

        {/* ==========================================
            ERROR STATE
        ========================================== */}

        {!loading && error && (
          <div className="att-alert att-alert-danger">
            <div>
              <strong>
                Unable to load dashboard
              </strong>

              <p>{error}</p>
            </div>

            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={() => fetchDashboard()}
            >
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        )}

        {/* ==========================================
            DASHBOARD CONTENT
        ========================================== */}

        {!loading && !error && dashboardData && (
          <>

            {/* WELCOME / OVERVIEW */}

            <div className="att-card acadlyx-dashboard-welcome">
              <div className="acadlyx-welcome-content">
                <div className="acadlyx-welcome-icon">
                  <Activity size={24} />
                </div>

                <div>
                  <h3>Academic Overview</h3>

                  <p>
                    Monitor your institution's academic
                    activities and attendance performance.
                  </p>
                </div>
              </div>

              <div className="acadlyx-system-status">
                <span className="acadlyx-status-dot" />
                Admin Dashboard
              </div>
            </div>

            {/* STATISTICS */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Academic Statistics</h2>

                <p>
                  Overview of students, teachers,
                  attendance and academic records.
                </p>
              </div>
            </div>

            <div className="att-stats-grid att-superadmin-stats">
              {statistics.map((stat) => {
                const Icon = stat.icon;

                return (
                  <div
                    className="att-stat-card"
                    key={stat.title}
                  >
                    <div className="att-stat-top">
                      <div>
                        <span className="att-stat-label">
                          {stat.title}
                        </span>

                        <h2 className="att-stat-value">
                          {stat.value ?? "—"}
                        </h2>
                      </div>

                      <div
                        className={`att-stat-icon att-stat-icon-${stat.color}`}
                      >
                        <Icon size={21} />
                      </div>
                    </div>

                    <div className="acadlyx-stat-description">
                      {stat.description}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ATTENDANCE AND SHORTAGE */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Attendance Management</h2>

                <p>
                  Monitor attendance records and
                  identify students requiring attention.
                </p>
              </div>
            </div>

            <div className="att-dashboard-grid">

              {/* ATTENDANCE OVERVIEW */}

              <section className="att-card att-dashboard-panel">

                <div className="att-dashboard-panel-header">
                  <div className="att-dashboard-panel-title">
                    <div className="att-dashboard-panel-icon att-dashboard-icon-blue">
                      <ClipboardCheck size={20} />
                    </div>

                    <div>
                      <h3>Attendance Overview</h3>

                      <p>
                        Today's attendance statistics
                      </p>
                    </div>
                  </div>
                </div>

                {attendanceOverview.length === 0 ? (
                  <div className="empty-dashboard-state">
                    <ClipboardCheck size={35} />

                    <h4>No attendance data</h4>

                    <p>
                      Attendance statistics will appear
                      once attendance is recorded.
                    </p>
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Status</th>
                          <th>Students</th>
                          <th>Percentage</th>
                        </tr>
                      </thead>

                      <tbody>
                        {attendanceOverview.map((item, index) => (
                          <tr
                            key={item.status || index}
                          >
                            <td>
                              <span className="acadlyx-attendance-status">
                                {item.status || "—"}
                              </span>
                            </td>

                            <td>
                              {item.count ?? 0}
                            </td>

                            <td>
                              <strong>
                                {item.percentage ?? 0}%
                              </strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

              </section>

              {/* SHORTAGE OVERVIEW */}

              <section className="att-card att-dashboard-panel">

                <div className="att-dashboard-panel-header">
                  <div className="att-dashboard-panel-title">
                    <div className="att-dashboard-panel-icon att-dashboard-icon-purple">
                      <AlertTriangle size={20} />
                    </div>

                    <div>
                      <h3>Shortage Overview</h3>

                      <p>
                        Students below attendance threshold
                      </p>
                    </div>
                  </div>
                </div>

                {shortageStudents.length === 0 ? (
                  <div className="empty-dashboard-state">
                    <CheckCircle2 size={35} />

                    <h4>No shortage data</h4>

                    <p>
                      Students below the attendance
                      threshold will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Attendance</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {shortageStudents.map((student, index) => {
                          const percentage =
                            student.percentage ??
                            student.attendancePercentage;

                          return (
                            <tr
                              key={
                                student.studentId || index
                              }
                            >
                              <td>
                                {student.name ||
                                  student.studentName ||
                                  "—"}
                              </td>

                              <td>
                                {percentage !== undefined &&
                                percentage !== null
                                  ? `${percentage}%`
                                  : "—"}
                              </td>

                              <td>
                                <span className="status-badge inactive">
                                  Shortage
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

              </section>

            </div>

            {/* RECENT ACTIVITY */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>System Activity</h2>

                <p>
                  Latest activities performed in the system.
                </p>
              </div>
            </div>

            <section className="att-card att-dashboard-panel recent-activity">

              <div className="att-dashboard-panel-header">
                <div className="att-dashboard-panel-title">
                  <div className="att-dashboard-panel-icon att-dashboard-icon-blue">
                    <Clock size={20} />
                  </div>

                  <div>
                    <h3>Recent Activity</h3>

                    <p>
                      Latest system activity records
                    </p>
                  </div>
                </div>
              </div>

              {recentActivities.length === 0 ? (
                <div className="empty-dashboard-state">
                  <Bell size={35} />

                  <h4>No recent activity</h4>

                  <p>
                    Recent system activity will appear here.
                  </p>
                </div>
              ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Action</th>
                        <th>Resource</th>
                        <th>User</th>
                        <th>Date</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recentActivities.map((activity, index) => (
                        <tr
                          key={
                            activity.logId || index
                          }
                        >
                          <td>
                            <span className="acadlyx-activity-action">
                              {activity.action || "—"}
                            </span>
                          </td>

                          <td>
                            {activity.resourceType || "—"}
                          </td>

                          <td>
                            {activity.userName ||
                              activity.email ||
                              "—"}
                          </td>

                          <td>
                            {formatDate(activity.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            </section>

          </>
        )}
      </div>
    </div>
  );
}

export default AdminDashboard;