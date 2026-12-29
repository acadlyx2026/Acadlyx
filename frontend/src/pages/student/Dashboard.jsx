import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  BookOpen,
  CheckCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  TrendingUp,
  ScanLine,
  ClipboardList,
  CalendarCheck,
  GraduationCap,
  ChevronRight,
  Sparkles,
  Activity,
  ShieldCheck,
  BookOpenCheck,
  History,
  Send,
  IdCard,
  Wallet,
  Bell,
  MessageSquare,
  UserCircle,
  LogOut,
  LayoutDashboard,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";


function StudentDashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [dashboard, setDashboard] = useState({
    overallAttendance: null,
    todaysClasses: null,
    totalSubjects: null,
    shortageSubjects: null,
  });

  const [todayClasses, setTodayClasses] = useState([]);
  const [loading, setLoading] = useState(true);

  const studentName = user?.name || "Student";

  useEffect(() => {
    let isMounted = true;

    const loadDashboard = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          throw new Error(
            "Your login session has expired. Please sign in again.",
          );
        }

        const apiBaseUrl = (
          import.meta.env.VITE_API_URL ||
          "https://l2kxq8q2-5000.inc1.devtunnels.ms"
        ).replace(/\/$/, "");

        const response = await fetch(`${apiBaseUrl}/student/dashboard`, {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok || result.success !== true) {
          throw new Error(
            result.message || `Dashboard request failed (${response.status}).`,
          );
        }

        const data = result.data || {};
        const attendance =
          data.attendance || data.statistics || data.summary || {};

        // Support the attendance summary field names used by Acadlyx APIs.
        const percentageValue =
          attendance.overallAttendance ??
          attendance.attendancePercentage ??
          attendance.percentage ??
          attendance.overallPercentage;

        const totalClassesValue =
          attendance.totalClasses ??
          attendance.total ??
          attendance.classesConducted;

        const percentage =
          percentageValue === undefined || percentageValue === null
            ? 0
            : Number(percentageValue);

        const totalClasses =
          totalClassesValue === undefined || totalClassesValue === null
            ? 0
            : Number(totalClassesValue);

        if (isMounted) {
          setDashboard({
            overallAttendance:
              totalClasses > 0 && Number.isFinite(percentage)
                ? percentage
                : null,
            todaysClasses:
              typeof data.todayClasses === "number"
                ? data.todayClasses
                : Array.isArray(data.todayClasses)
                  ? data.todayClasses.length
                  : 0,
            totalSubjects: data.totalSubjects ?? data.subjectCount ?? null,
            shortageSubjects:
              data.shortageSubjects ?? data.shortageCount ?? null,
          });

          // The current backend returns today's class count, not timetable
          // entries. Keep the list empty until a timetable endpoint is wired.
          setTodayClasses(
            Array.isArray(data.todayClassesList) ? data.todayClassesList : [],
          );

          if (data.student?.name) {
            // The authenticated profile remains the primary display source.
            console.info("Student dashboard data loaded.");
          }
        }
      } catch (error) {
        console.error("Dashboard loading error:", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadDashboard();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const getAttendanceStatus = (percentage) => {
    if (percentage >= 75) {
      return {
        className: "good",
        text: "Good Standing",
        description: "You're meeting the attendance requirement.",
      };
    }

    if (percentage >= 50) {
      return {
        className: "warning",
        text: "Attendance Warning",
        description: "Your attendance needs improvement.",
      };
    }

    return {
      className: "danger",
      text: "Attendance Shortage",
      description: "Your attendance is below the required level.",
    };
  };

  const attendanceStatus =
    dashboard.overallAttendance !== null
      ? getAttendanceStatus(dashboard.overallAttendance)
      : null;

  const stats = [
    {
      title: "Overall Attendance",
      value:
        dashboard.overallAttendance !== null
          ? `${dashboard.overallAttendance}%`
          : "--",
      icon: CheckCircle,
      color: "blue",
      description: "Your attendance rate",
    },
    {
      title: "Today's Classes",
      value: dashboard.todaysClasses !== null ? dashboard.todaysClasses : "--",
      icon: CalendarDays,
      color: "purple",
      description: "Scheduled for today",
    },
    {
      title: "Total Subjects",
      value: dashboard.totalSubjects !== null ? dashboard.totalSubjects : "--",
      icon: BookOpen,
      color: "green",
      description: "Registered subjects",
    },
    {
      title: "Attendance Shortage",
      value:
        dashboard.shortageSubjects !== null ? dashboard.shortageSubjects : "--",
      icon: AlertTriangle,
      color: "orange",
      description: "Subjects below requirement",
    },
  ];

  // Student dashboard navigation options.
  const navigationGroups = [
    {
      title: "Academics",
      description: "Manage your academic activities",
      icon: GraduationCap,
      color: "purple",
      items: [
        {
          title: "My Subjects",
          description: "View your registered subjects",
          icon: BookOpen,
          path: "/student/subjects",
        },
        {
          title: "Subject Registration",
          description: "Register your subjects",
          icon: BookOpenCheck,
          path: "/student/subject-registration",
        },
        {
          title: "My Timetable",
          description: "View your class schedule",
          icon: CalendarDays,
          path: "/student/timetable",
        },
        {
          title: "Assignments",
          description: "View your assignments",
          icon: ClipboardList,
          path: "/student/assignments",
        },
        {
          title: "Examinations",
          description: "View examination details",
          icon: GraduationCap,
          path: "/student/examinations",
        },
        {
          title: "Academic Calendar",
          description: "View academic events and dates",
          icon: CalendarDays,
          path: "/student/academic-calendar",
        },
      ],
    },
    {
      title: "Attendance",
      description: "Track and manage your attendance",
      icon: CalendarCheck,
      color: "green",
      items: [
        {
          title: "Scan QR",
          description: "Mark your class attendance",
          icon: ScanLine,
          path: "/student/scan-qr",
        },
        {
          title: "My Attendance",
          description: "View attendance records",
          icon: CheckCircle,
          path: "/student/attendance",
        },
        {
          title: "Attendance History",
          description: "View previous attendance",
          icon: History,
          path: "/student/attendance-history",
        },
        {
          title: "Shortage",
          description: "Check attendance shortage",
          icon: AlertTriangle,
          path: "/student/shortage",
        },
        {
          title: "Correction Request",
          description: "Request attendance correction",
          icon: Send,
          path: "/student/correction-request",
        },
        {
          title: "Leave Management",
          description: "Manage your leave requests",
          icon: CalendarDays,
          path: "/student/leave-management",
        },
      ],
    },
    {
      title: "Student Services",
      description: "Access student services and support",
      icon: UserCircle,
      color: "orange",
      items: [
        {
          title: "Digital ID Card",
          description: "View your digital student ID",
          icon: IdCard,
          path: "/student/digital-id",
        },
        {
          title: "Fee Management",
          description: "View your fee information",
          icon: Wallet,
          path: "/student/fees",
        },
        {
          title: "Notifications",
          description: "View your notifications",
          icon: Bell,
          path: "/student/notifications",
        },
        {
          title: "Feedback & Support",
          description: "Get help and submit feedback",
          icon: MessageSquare,
          path: "/student/feedback-support",
        },
        {
          title: "Profile",
          description: "View and manage your profile",
          icon: UserCircle,
          path: "/student/profile",
        },
      ],
    },
  ];

  const currentDate = new Date();

  return (
    <div className="sd-dashboard">
      {/* =========================================
          ALL STUDENT FEATURES - TOP OF DASHBOARD
      ========================================== */}

      <div className="sd-navigation-section">
        <div className="sd-section-heading">
          <div>
            <span className="sd-section-eyebrow">EXPLORE Acadlyx</span>

            <h2>All Student Features</h2>

            <p>Access everything directly from your dashboard.</p>
          </div>
        </div>

        {/* DASHBOARD SHORTCUT */}

        <Link
          to="/student/dashboard"
          className="sd-navigation-card sd-dashboard-shortcut"
        >
          <div className="sd-navigation-icon blue">
            <LayoutDashboard size={22} />
          </div>

          <div className="sd-navigation-content">
            <h3>Dashboard</h3>
            <p>Return to your student dashboard</p>
          </div>

          <ArrowRight size={18} />
        </Link>

        {/* NAVIGATION GROUPS */}

        {navigationGroups.map((group) => {
          const GroupIcon = group.icon;

          return (
            <section className="sd-navigation-group" key={group.title}>
              <div className="sd-navigation-group-heading">
                <div className={`sd-navigation-group-icon ${group.color}`}>
                  <GroupIcon size={22} />
                </div>

                <div>
                  <h3>{group.title}</h3>
                  <p>{group.description}</p>
                </div>
              </div>

              <div className="sd-navigation-grid">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <Link
                      to={item.path}
                      className="sd-navigation-card"
                      key={item.path}
                    >
                      <div className={`sd-navigation-icon ${group.color}`}>
                        <Icon size={21} />
                      </div>

                      <div className="sd-navigation-content">
                        <h3>{item.title}</h3>
                        <p>{item.description}</p>
                      </div>

                      <ArrowRight size={18} className="sd-navigation-arrow" />
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* ACCOUNT AND LOGOUT */}

        <section className="sd-navigation-group">
          <div className="sd-navigation-group-heading">
            <div className="sd-navigation-group-icon blue">
              <UserCircle size={22} />
            </div>

            <div>
              <h3>Account</h3>
              <p>Manage your account and session</p>
            </div>
          </div>

          <div className="sd-navigation-grid">
            <Link to="/student/profile" className="sd-navigation-card">
              <div className="sd-navigation-icon blue">
                <UserCircle size={21} />
              </div>

              <div className="sd-navigation-content">
                <h3>Settings</h3>
                <p>Manage your account settings</p>
              </div>

              <ArrowRight size={18} />
            </Link>

            <button
              type="button"
              className="sd-navigation-card sd-logout-card"
              onClick={handleLogout}
            >
              <div className="sd-navigation-icon red">
                <LogOut size={21} />
              </div>

              <div className="sd-navigation-content">
                <h3>Logout</h3>
                <p>Sign out of your student account</p>
              </div>

              <ArrowRight size={18} />
            </button>
          </div>
        </section>
      </div>

      {/* =========================================
          WELCOME SECTION
      ========================================== */}

      <div className="sd-welcome-section">
        <div className="sd-welcome-content">
          <div className="sd-eyebrow">
            <Sparkles size={14} />
            STUDENT PORTAL
          </div>

          <h1>
            Welcome back <span>👋</span>
          </h1>

          <h2 className="sd-student-name">{studentName}</h2>

          <p>
            Stay focused on your goals, track your attendance, and make every
            class count.
          </p>

          <div className="sd-welcome-bottom">
            <div className="sd-header-date">
              <CalendarDays size={17} />

              <span>
                {currentDate.toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>

            <div className="sd-header-status">
              <span className="sd-online-dot"></span>
              Academic Overview
            </div>
          </div>
        </div>

        <div className="sd-welcome-visual">
          <div className="sd-welcome-orbit sd-orbit-one"></div>
          <div className="sd-welcome-orbit sd-orbit-two"></div>

          <div className="sd-welcome-visual-card">
            <GraduationCap size={48} />
            <span>Stay Consistent</span>
            <strong>Keep Growing</strong>
          </div>

          <div className="sd-floating-icon sd-floating-top">
            <BookOpen size={20} />
          </div>

          <div className="sd-floating-icon sd-floating-bottom">
            <ShieldCheck size={20} />
          </div>
        </div>
      </div>

      {/* =========================================
          LOADING AND DASHBOARD CONTENT
      ========================================== */}

      {loading ? (
        <div className="sd-loading">
          <div className="sd-spinner"></div>
          <p>Loading your dashboard...</p>
        </div>
      ) : (
        <>
          {/* ACADEMIC STATISTICS */}

          <div className="sd-section-heading">
            <div>
              <span className="sd-section-eyebrow">YOUR PERFORMANCE</span>

              <h2>Academic Overview</h2>
            </div>

            <div className="sd-live-indicator">
              <Activity size={15} />
              Student Statistics
            </div>
          </div>

          <div className="sd-stats-grid">
            {stats.map((stat) => {
              const Icon = stat.icon;

              return (
                <div className="sd-stat-card" key={stat.title}>
                  <div className="sd-stat-top">
                    <div className={`sd-stat-icon ${stat.color}`}>
                      <Icon size={21} />
                    </div>

                    <span className="sd-stat-card-label">{stat.title}</span>
                  </div>

                  <h2 className="sd-stat-value">{stat.value}</h2>

                  <p className="sd-stat-description">{stat.description}</p>
                </div>
              );
            })}
          </div>

          {/* MAIN DASHBOARD GRID */}

          <div className="sd-main-grid">
            {/* ATTENDANCE OVERVIEW */}

            <div className="sd-panel sd-attendance-panel">
              <div className="sd-panel-header">
                <div>
                  <span className="sd-panel-eyebrow">PERFORMANCE TRACKER</span>

                  <h2>Attendance Overview</h2>

                  <p>Your academic attendance performance</p>
                </div>

                <div className="sd-header-icon">
                  <TrendingUp size={20} />
                </div>
              </div>

              {dashboard.overallAttendance === null ? (
                <div className="sd-empty">
                  <CheckCircle size={35} />

                  <h3>Attendance not available</h3>

                  <p>
                    Your attendance data will appear here once records are
                    available.
                  </p>
                </div>
              ) : (
                <div className="sd-attendance-content">
                  <div
                    className="sd-circle-progress"
                    style={{
                      "--progress": `${Math.min(
                        dashboard.overallAttendance,
                        100,
                      )}%`,
                    }}
                  >
                    <div className="sd-circle-inner">
                      <h2>{dashboard.overallAttendance}%</h2>
                      <span>Attendance</span>
                    </div>
                  </div>

                  <div className="sd-attendance-details">
                    <span
                      className={`sd-status-badge ${attendanceStatus.className}`}
                    >
                      <span className="sd-status-dot"></span>
                      {attendanceStatus.text}
                    </span>

                    <h3>Overall Attendance</h3>

                    <p>{attendanceStatus.description}</p>

                    <div className="sd-progress-container">
                      <div className="sd-progress-labels">
                        <span>Current Attendance</span>
                        <span>Required 75%</span>
                      </div>

                      <div className="sd-progress-track">
                        <div
                          className={`sd-progress-fill ${attendanceStatus.className}`}
                          style={{
                            width: `${Math.min(
                              dashboard.overallAttendance,
                              100,
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="sd-attendance-bottom-info">
                      <ShieldCheck size={16} />

                      <span>Attendance requirement monitoring</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* TODAY'S CLASSES */}

            <div className="sd-panel sd-classes-panel">
              <div className="sd-panel-header">
                <div>
                  <span className="sd-panel-eyebrow">DAILY SCHEDULE</span>

                  <h2>Today's Classes</h2>

                  <p>Your daily class schedule</p>
                </div>

                <div className="sd-header-icon">
                  <CalendarDays size={20} />
                </div>
              </div>

              {todayClasses.length === 0 ? (
                <div className="sd-empty">
                  <CalendarDays size={35} />

                  <h3>No classes scheduled</h3>

                  <p>Your upcoming classes will appear here.</p>
                </div>
              ) : (
                <div className="sd-class-list">
                  {todayClasses.map((item, index) => (
                    <div className="sd-class-item" key={item.id || index}>
                      <div className="sd-class-time">
                        <Clock size={15} />
                        <span>{item.startTime}</span>
                      </div>

                      <div className="sd-class-timeline">
                        <div className="sd-timeline-dot"></div>
                        <div className="sd-timeline-line"></div>
                      </div>

                      <div className="sd-class-content">
                        <h3>{item.subjectName}</h3>

                        <p>{item.subjectCode}</p>

                        <div className="sd-class-meta">
                          <span>{item.endTime}</span>

                          <span>{item.classroomName || "Classroom"}</span>

                          <span>{item.teacherName || "Faculty"}</span>
                        </div>
                      </div>

                      <span
                        className={`sd-class-badge ${
                          item.status === "completed"
                            ? "completed"
                            : "scheduled"
                        }`}
                      >
                        {item.status || "Scheduled"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <Link to="/student/timetable" className="sd-view-schedule-link">
                View Full Timetable
                <ChevronRight size={17} />
              </Link>
            </div>
          </div>

          {/* ATTENDANCE SHORTAGE ALERT */}

          {dashboard.shortageSubjects !== null &&
            dashboard.shortageSubjects > 0 && (
              <div className="sd-shortage-alert">
                <div className="sd-shortage-icon">
                  <AlertTriangle size={23} />
                </div>

                <div className="sd-shortage-content">
                  <span className="sd-shortage-label">ATTENDANCE ALERT</span>

                  <h3>Attendance needs attention</h3>

                  <p>
                    You have {dashboard.shortageSubjects} subject
                    {dashboard.shortageSubjects > 1 ? "s" : ""} below the
                    required attendance percentage. Attend upcoming classes to
                    improve your attendance.
                  </p>
                </div>

                <Link to="/student/shortage" className="sd-shortage-action">
                  View Details
                  <ArrowRight size={18} />
                </Link>
              </div>
            )}

          {/* FOOTER */}

          <div className="sd-footer-note">
            <div className="sd-footer-note-icon">
              <GraduationCap size={20} />
            </div>

            <div>
              <strong>Your success starts with consistency.</strong>

              <span>
                Stay consistent, attend regularly, and keep progressing.
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default StudentDashboard;
