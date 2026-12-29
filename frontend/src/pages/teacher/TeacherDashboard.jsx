import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  CalendarDays,
  ClipboardCheck,
  Clock3,
  Users,
  QrCode,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  GraduationCap,
} from "lucide-react";

function TeacherDashboard() {
  const navigate = useNavigate();

  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(false);

  // Backend integration will be added later.
  useEffect(() => {
    setLoading(false);
  }, []);

  // ==================================================
  // NAVIGATION
  // ==================================================

  const openAttendance = () => {
    navigate("/teacher/attendance");
  };

  const openTimetable = () => {
    navigate("/teacher/my-timetable");
  };

  // ==================================================
  // STATISTICS
  // ==================================================

  const statistics = [
    {
      title: "Today's Classes",
      value: dashboardData?.todaysClasses ?? "—",
      icon: CalendarDays,
      color: "purple",
      description: "Scheduled for today",
    },
    {
      title: "Completed Classes",
      value: dashboardData?.completedClasses ?? "—",
      icon: CheckCircle2,
      color: "green",
      description: "Classes completed",
    },
    {
      title: "Pending Attendance",
      value: dashboardData?.pendingAttendance ?? "—",
      icon: Clock3,
      color: "orange",
      description: "Attendance to submit",
    },
    {
      title: "Total Students",
      value: dashboardData?.totalStudents ?? "—",
      icon: Users,
      color: "blue",
      description: "Across assigned classes",
    },
  ];

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <div className="att-page acadlyx-teacher-dashboard">
      <div className="att-container">

        {/* ==========================================
            PAGE HEADER
        ========================================== */}

        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">
              FACULTY PORTAL
            </span>

            <h1 className="att-page-title">
              Teacher Dashboard
            </h1>

            <p className="att-page-description">
              Manage your classes, attendance and
              student performance from one place.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={openTimetable}
          >
            <CalendarDays size={16} />
            View Timetable
          </button>
        </div>

        {/* ==========================================
            LOADING STATE
        ========================================== */}

        {loading ? (
          <div className="att-card">
            <div className="att-dashboard-loading">
              <div className="att-loading-spinner" />

              <h3>Loading Dashboard</h3>

              <p>Preparing your faculty dashboard...</p>
            </div>
          </div>
        ) : (
          <>

            {/* ======================================
                WELCOME CARD
            ====================================== */}

            <div className="att-card acadlyx-dashboard-welcome">
              <div className="acadlyx-welcome-content">
                <div className="acadlyx-welcome-icon">
                  <GraduationCap size={24} />
                </div>

                <div>
                  <h3>Faculty Overview</h3>

                  <p>
                    Manage your assigned subjects,
                    classes and student attendance.
                  </p>
                </div>
              </div>

              <div className="acadlyx-system-status">
                <span className="acadlyx-status-dot" />
                Teacher Portal
              </div>
            </div>

            {/* ======================================
                STATISTICS
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Teaching Statistics</h2>

                <p>
                  Overview of your classes and
                  attendance activities.
                </p>
              </div>
            </div>

            <div className="att-stats-grid acadlyx-teacher-stats">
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
                TODAY'S CLASSES
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Today's Classes</h2>

                <p>
                  Your scheduled classes for today.
                </p>
              </div>
            </div>

            <section className="att-card acadlyx-teacher-panel">

              <div className="att-dashboard-panel-header">
                <div className="att-dashboard-panel-title">
                  <div className="att-dashboard-panel-icon att-dashboard-icon-blue">
                    <CalendarDays size={20} />
                  </div>

                  <div>
                    <h3>Class Schedule</h3>

                    <p>
                      Your assigned timetable
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="att-btn att-btn-secondary acadlyx-small-button"
                  onClick={openTimetable}
                >
                  View Schedule
                  <ArrowRight size={15} />
                </button>
              </div>

              {dashboardData?.todaysClassesList?.length > 0 ? (
                <div className="acadlyx-teacher-class-list">

                  {dashboardData.todaysClassesList.map(
                    (classItem) => (
                      <div
                        className="acadlyx-teacher-class-item"
                        key={classItem.id}
                      >
                        <div className="acadlyx-teacher-class-icon">
                          <BookOpen size={20} />
                        </div>

                        <div className="acadlyx-teacher-class-info">
                          <h3>
                            {classItem.subjectName}
                          </h3>

                          <p>
                            {classItem.sectionName}
                          </p>
                        </div>

                        <div className="acadlyx-teacher-class-time">
                          <Clock3 size={15} />

                          <span>
                            {classItem.startTime} – {classItem.endTime}
                          </span>
                        </div>

                        <div className="acadlyx-teacher-class-room">
                          {classItem.classroomName}
                        </div>

                        <span className="acadlyx-teacher-class-status">
                          {classItem.attendanceStatus}
                        </span>
                      </div>
                    )
                  )}

                </div>
              ) : (
                <div className="acadlyx-teacher-empty">
                  <div className="acadlyx-teacher-empty-icon">
                    <CalendarDays size={26} />
                  </div>

                  <h3>No classes scheduled</h3>

                  <p>
                    Your assigned timetable will appear here
                    when dashboard integration is available.
                  </p>

                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={openTimetable}
                  >
                    View Timetable
                    <ArrowRight size={15} />
                  </button>
                </div>
              )}

            </section>

            {/* ======================================
                ATTENDANCE QUICK ACTION
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Attendance Management</h2>

                <p>
                  Choose how you want to record
                  classroom attendance.
                </p>
              </div>
            </div>

            <section className="att-card acadlyx-teacher-attendance-card">

              <div className="acadlyx-teacher-attendance-intro">
                <div className="acadlyx-teacher-attendance-icon">
                  <ClipboardCheck size={25} />
                </div>

                <div>
                  <h3>Take Class Attendance</h3>

                  <p>
                    Open your attendance workspace and
                    choose QR attendance or manual
                    attendance.
                  </p>
                </div>
              </div>

              <div className="acadlyx-teacher-attendance-options">

                {/* QR OPTION */}

                <div className="acadlyx-teacher-attendance-option">
                  <div className="acadlyx-option-icon qr">
                    <QrCode size={23} />
                  </div>

                  <div>
                    <h4>QR Attendance</h4>

                    <p>
                      Generate a QR code for students
                      to scan and mark attendance.
                    </p>
                  </div>
                </div>

                {/* MANUAL OPTION */}

                <div className="acadlyx-teacher-attendance-option">
                  <div className="acadlyx-option-icon manual">
                    <ClipboardCheck size={23} />
                  </div>

                  <div>
                    <h4>Manual Attendance</h4>

                    <p>
                      View your student list and manually
                      mark attendance.
                    </p>
                  </div>
                </div>

              </div>

              <div className="acadlyx-teacher-attendance-footer">
                <span>
                  Both methods are available in the same
                  attendance workspace.
                </span>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={openAttendance}
                >
                  Open Attendance
                  <ArrowRight size={16} />
                </button>
              </div>

            </section>

            {/* ======================================
                ATTENDANCE OVERVIEW
            ====================================== */}

            <div className="acadlyx-section-heading">
              <div>
                <h2>Student Attendance Overview</h2>

                <p>
                  Attendance performance across your
                  assigned subjects.
                </p>
              </div>
            </div>

            <section className="att-card acadlyx-teacher-panel">

              <div className="att-dashboard-panel-header">
                <div className="att-dashboard-panel-title">
                  <div className="att-dashboard-panel-icon att-dashboard-icon-purple">
                    <TrendingUp size={20} />
                  </div>

                  <div>
                    <h3>Attendance Performance</h3>

                    <p>
                      Subject-wise attendance statistics
                    </p>
                  </div>
                </div>
              </div>

              {dashboardData?.attendanceSummary?.length > 0 ? (
                <div className="acadlyx-teacher-attendance-list">

                  {dashboardData.attendanceSummary.map(
                    (item) => {
                      const percentage = Math.min(
                        100,
                        Math.max(
                          0,
                          Number(item.percentage) || 0
                        )
                      );

                      return (
                        <div
                          className="acadlyx-teacher-attendance-item"
                          key={item.subjectId}
                        >
                          <div className="acadlyx-teacher-attendance-details">
                            <div>
                              <h3>{item.subjectName}</h3>

                              <p>
                                {item.presentStudents} /{" "}
                                {item.totalStudents} students
                              </p>
                            </div>

                            <strong>
                              {item.percentage}%
                            </strong>
                          </div>

                          <div className="acadlyx-teacher-progress-track">
                            <div
                              className="acadlyx-teacher-progress-fill"
                              style={{
                                width: `${percentage}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    }
                  )}

                </div>
              ) : (
                <div className="acadlyx-teacher-empty">
                  <div className="acadlyx-teacher-empty-icon">
                    <Users size={26} />
                  </div>

                  <h3>No attendance data available</h3>

                  <p>
                    Attendance statistics will appear
                    when dashboard data integration
                    is implemented.
                  </p>
                </div>
              )}

            </section>

            {/* ======================================
                ALERTS
            ====================================== */}

            {dashboardData?.alerts?.length > 0 && (
              <section className="att-card acadlyx-teacher-panel acadlyx-teacher-alert-panel">

                <div className="att-dashboard-panel-header">
                  <div className="att-dashboard-panel-title">
                    <div className="att-dashboard-panel-icon att-dashboard-icon-purple">
                      <AlertCircle size={20} />
                    </div>

                    <div>
                      <h3>Attention Required</h3>

                      <p>
                        Important attendance notifications
                      </p>
                    </div>
                  </div>
                </div>

                <div className="acadlyx-teacher-alert-list">
                  {dashboardData.alerts.map((alert) => (
                    <div
                      className="acadlyx-teacher-alert-item"
                      key={alert.id}
                    >
                      <AlertCircle size={19} />

                      <div>
                        <h3>{alert.title}</h3>

                        <p>{alert.message}</p>
                      </div>
                    </div>
                  ))}
                </div>

              </section>
            )}

          </>
        )}

      </div>
    </div>
  );
}

export default TeacherDashboard;