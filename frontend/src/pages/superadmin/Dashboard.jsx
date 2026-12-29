import { useCallback, useEffect, useState } from "react";

import {
  Users,
  UserRound,
  Building2,
  BookOpen,
  ClipboardCheck,
  AlertTriangle,
  CalendarDays,
  GraduationCap,
  RefreshCw,
  Activity,
  ShieldCheck,
  TrendingUp,
  CheckCircle2,
} from "lucide-react";

import api from "../../services/api";

function SuperAdminDashboard() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ==================================================
  // LOAD DASHBOARD DATA
  // ==================================================

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/superadmin/dashboard");

      if (response.data?.success) {
        setDashboardData(response.data.data);
      } else {
        setError(
          response.data?.message ||
            "Failed to load dashboard."
        );
      }
    } catch (err) {
      console.error("Dashboard error:", err);

      if (err.response) {
        setError(
          err.response.data?.message ||
            "Failed to load dashboard."
        );
      } else if (err.request) {
        setError("Cannot connect to the backend.");
      } else {
        setError("Something went wrong.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // ==================================================
  // INITIAL LOAD
  // ==================================================

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDashboard();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  // ==================================================
  // STATISTICS
  // ==================================================

  const statistics = [
    {
      title: "Total Students",
      value: dashboardData?.totalStudents ?? 0,
      icon: Users,
      color: "blue",
      description: "Registered students",
    },
    {
      title: "Total Teachers",
      value: dashboardData?.totalTeachers ?? 0,
      icon: UserRound,
      color: "purple",
      description: "Registered teachers",
    },
    {
      title: "Departments",
      value: dashboardData?.totalDepartments ?? 0,
      icon: Building2,
      color: "orange",
      description: "Academic departments",
    },
    {
      title: "Total Subjects",
      value: dashboardData?.totalSubjects ?? 0,
      icon: BookOpen,
      color: "green",
      description: "Available subjects",
    },
    {
      title: "Today's Classes",
      value: dashboardData?.todaysClasses ?? 0,
      icon: CalendarDays,
      color: "cyan",
      description: "Scheduled classes",
    },
    {
      title: "Attendance Today",
      value: `${dashboardData?.attendancePercentage ?? 0}%`,
      icon: ClipboardCheck,
      color: "emerald",
      description: "Today's attendance",
    },
    {
      title: "Shortage Students",
      value: dashboardData?.shortageStudents ?? 0,
      icon: AlertTriangle,
      color: "red",
      description: "Students below attendance criteria",
    },
    {
      title: "Total Courses",
      value: dashboardData?.totalCourses ?? 0,
      icon: GraduationCap,
      color: "indigo",
      description: "Academic courses",
    },
  ];

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <div className="att-page acadlyx-superadmin-dashboard">
      <div className="att-container">

        {/* ==========================================
            PAGE HEADER
        ========================================== */}

        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">
              SYSTEM MANAGEMENT
            </span>

            <h1 className="att-page-title">
              Super Admin Dashboard
            </h1>

            <p className="att-page-description">
              Welcome to Acadlyx. Monitor and manage
              your complete academic attendance system
              from one place.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={loadDashboard}
            disabled={loading}
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />

            {loading ? "Refreshing..." : "Refresh Dashboard"}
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
                Fetching the latest system statistics...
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
              onClick={loadDashboard}
            >
              <RefreshCw size={16} />
              Retry
            </button>
          </div>
        )}

        {/* ==========================================
            DASHBOARD CONTENT
        ========================================== */}

        {!loading && !error && (
          <>

            {/* SYSTEM STATUS */}

            <div className="att-card acadlyx-dashboard-welcome">
              <div className="acadlyx-welcome-content">
                <div className="acadlyx-welcome-icon">
                  <ShieldCheck size={24} />
                </div>

                <div>
                  <h3>System Overview</h3>

                  <p>
                    Your Acadlyx academic management
                    dashboard is ready.
                  </p>
                </div>
              </div>

              <div className="acadlyx-system-status">
                <span className="acadlyx-status-dot" />
                System Dashboard
              </div>
            </div>

            {/* ======================================
                STATISTICS
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>System Statistics</h2>

                <p>
                  Overview of academic records and
                  attendance activity.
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
                          {stat.value}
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

            {/* ======================================
                DASHBOARD PANELS
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Dashboard Overview</h2>

                <p>
                  Key information about your academic
                  system.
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

                <div className="acadlyx-overview-content">

                  <div className="acadlyx-attendance-summary">
                    <div className="acadlyx-overview-icon">
                      <Activity size={25} />
                    </div>

                    <div>
                      <span>Today's Attendance</span>

                      <h2>
                        {dashboardData?.attendancePercentage ?? 0}%
                      </h2>
                    </div>
                  </div>

                  <div className="acadlyx-progress-track">
                    <div
                      className="acadlyx-progress-fill"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            Number(
                              dashboardData?.attendancePercentage ?? 0
                            )
                          )
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="acadlyx-overview-note">
                    <CheckCircle2 size={16} />

                    <span>
                      Attendance percentage reported by
                      the dashboard API.
                    </span>
                  </div>

                </div>
              </section>

              {/* SYSTEM OVERVIEW */}

              <section className="att-card att-dashboard-panel">

                <div className="att-dashboard-panel-header">
                  <div className="att-dashboard-panel-title">

                    <div className="att-dashboard-panel-icon att-dashboard-icon-purple">
                      <Building2 size={20} />
                    </div>

                    <div>
                      <h3>Academic Structure</h3>

                      <p>
                        Current academic information
                      </p>
                    </div>

                  </div>
                </div>

                <div className="acadlyx-overview-content">

                  <div className="att-system-overview-list">

                    <div>
                      <span>
                        <Building2 size={16} />
                        Total Departments
                      </span>

                      <strong>
                        {dashboardData?.totalDepartments ?? 0}
                      </strong>
                    </div>

                    <div>
                      <span>
                        <GraduationCap size={16} />
                        Total Courses
                      </span>

                      <strong>
                        {dashboardData?.totalCourses ?? 0}
                      </strong>
                    </div>

                    <div>
                      <span>
                        <BookOpen size={16} />
                        Total Subjects
                      </span>

                      <strong>
                        {dashboardData?.totalSubjects ?? 0}
                      </strong>
                    </div>

                  </div>

                  <div className="acadlyx-overview-note">
                    <TrendingUp size={16} />

                    <span>
                      Academic structure statistics
                      from your system.
                    </span>
                  </div>

                </div>
              </section>

            </div>

          </>
        )}
      </div>
    </div>
  );
}

export default SuperAdminDashboard;