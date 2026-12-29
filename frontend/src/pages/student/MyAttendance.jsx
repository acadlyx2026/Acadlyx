import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CheckCircle,
  XCircle,
  Clock3,
  AlertTriangle,
  Search,
  TrendingUp,
  Activity,
} from "lucide-react";

import api from "../../services/api";

function MyAttendance() {
  const [attendance, setAttendance] = useState({
    overall: null,
    subjects: [],
  });

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadAttendance();
  }, []);

  
const loadAttendance = async () => {
  try {
    setLoading(true);
    setError("");

    const response = await api.get("/student/dashboard");

    if (!response.data?.success) {
      throw new Error(
        response.data?.message || "Unable to load attendance."
      );
    }

    const result = response.data.data;
    const summary = result?.attendance || {};

    setAttendance({
      overall: {
        ...summary,
        totalClasses: summary.totalClasses ?? summary.total ?? 0,
        percentage:
          summary.attendancePercentage ?? summary.percentage ?? 0,
        shortage: summary.shortage ?? false,
      },

      subjects: Array.isArray(summary.subjects)
        ? summary.subjects
        : [],
    });

  } catch (err) {
    console.error("Failed to load attendance:", err);

    setError(
      err.response?.data?.message ||
      err.message ||
      "Unable to load attendance records."
    );
  } finally {
    setLoading(false);
  }
};

  const filteredSubjects = useMemo(() => {
    const value = search.toLowerCase();

    return attendance.subjects.filter((subject) => {
      return (
        subject.subjectName?.toLowerCase().includes(value) ||
        subject.subjectCode?.toLowerCase().includes(value)
      );
    });
  }, [attendance.subjects, search]);

  const getPercentageClass = (percentage) => {
    if (percentage === null || percentage === undefined) {
      return "";
    }

    if (percentage >= 75) return "attendance-good";
    if (percentage >= 60) return "attendance-warning";

    return "attendance-danger";
  };

  return (
    <div className="student-page student-attendance">
      <div className="attendance-page-header">
        <div>
          <span className="attendance-eyebrow">
            STUDENT ACADEMIC RECORD
          </span>

          <h1>My Attendance</h1>

          <p>
            Monitor your attendance performance and track your
            subject-wise attendance throughout the semester.
          </p>
        </div>

        <div className="attendance-header-icon">
          <BarChart3 size={28} />
        </div>
      </div>

      {loading ? (
        <div className="student-card attendance-loading">
          <div className="student-spinner" />
          <p>Loading your attendance records...</p>
        </div>
      ) : error ? (
        <div className="student-card attendance-empty-state">
          <AlertTriangle size={30} />

          <h3>Unable to load attendance</h3>

          <p>{error}</p>

          <button onClick={loadAttendance}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="attendance-overview-grid">
            <div className="attendance-main-card student-card">
              <div className="attendance-main-top">
                <div>
                  <span className="attendance-label">
                    OVERALL ATTENDANCE
                  </span>

                  <h3>Attendance Performance</h3>
                </div>

                <div className="attendance-main-icon">
                  <Activity size={22} />
                </div>
              </div>

              <div className="attendance-main-percentage">
                <span
                  className={getPercentageClass(
                    attendance.overall?.percentage
                  )}
                >
                  {attendance.overall?.percentage != null
                    ? `${attendance.overall.percentage}%`
                    : "0%"}
                </span>
              </div>

              <p className="attendance-main-description">
                Based on all recorded classes
              </p>

              {attendance.overall && (
                <div className="attendance-progress-track">
                  <div
                    className="attendance-progress-fill"
                    style={{
                      width: `${Math.min(
                        attendance.overall.percentage || 0,
                        100
                      )}%`,
                    }}
                  />
                </div>
              )}

              <div className="attendance-threshold">
                <TrendingUp size={16} />

                <span>
                  Required attendance threshold: <strong>75%</strong>
                </span>
              </div>
            </div>

            <div className="attendance-stat-card student-card">
              <div className="attendance-stat-top">
                <div className="attendance-stat-icon total">
                  <BookOpen size={21} />
                </div>
              </div>

              <span className="attendance-stat-label">
                Total Classes
              </span>

              <strong className="attendance-stat-value">
                {attendance.overall?.totalClasses ?? 0}
              </strong>

              <span className="attendance-stat-footer">
                Classes conducted
              </span>
            </div>

            <div className="attendance-stat-card student-card">
              <div className="attendance-stat-top">
                <div className="attendance-stat-icon present">
                  <CheckCircle size={21} />
                </div>
              </div>

              <span className="attendance-stat-label">
                Present
              </span>

              <strong className="attendance-stat-value">
                {attendance.overall?.present ?? 0}
              </strong>

              <span className="attendance-stat-footer">
                Classes attended
              </span>
            </div>

            <div className="attendance-stat-card student-card">
              <div className="attendance-stat-top">
                <div className="attendance-stat-icon absent">
                  <XCircle size={21} />
                </div>
              </div>

              <span className="attendance-stat-label">
                Absent
              </span>

              <strong className="attendance-stat-value">
                {attendance.overall?.absent ?? 0}
              </strong>

              <span className="attendance-stat-footer">
                Missed classes
              </span>
            </div>

            <div className="attendance-stat-card student-card">
              <div className="attendance-stat-top">
                <div className="attendance-stat-icon late">
                  <Clock3 size={21} />
                </div>
              </div>

              <span className="attendance-stat-label">
                Late
              </span>

              <strong className="attendance-stat-value">
                {attendance.overall?.late ?? 0}
              </strong>

              <span className="attendance-stat-footer">
                Late arrivals
              </span>
            </div>

            <div className="attendance-stat-card student-card">
              <div className="attendance-stat-top">
                <div className="attendance-stat-icon excused">
                  <CheckCircle size={21} />
                </div>
              </div>

              <span className="attendance-stat-label">
                Excused
              </span>

              <strong className="attendance-stat-value">
                {attendance.overall?.excused ?? 0}
              </strong>

              <span className="attendance-stat-footer">
                Approved exemptions
              </span>
            </div>
          </div>

          {attendance.overall?.shortage && (
            <div className="attendance-shortage-alert">
              <div className="attendance-alert-icon">
                <AlertTriangle size={22} />
              </div>

              <div>
                <h3>Attendance Shortage</h3>

                <p>
                  Your overall attendance is below the required
                  threshold. Attend upcoming classes regularly to
                  improve your attendance percentage.
                </p>
              </div>
            </div>
          )}

          <div className="student-card attendance-subject-section">
            <div className="attendance-section-header">
              <div>
                <span className="attendance-label">
                  ATTENDANCE BREAKDOWN
                </span>

                <h2>Subject-wise Attendance</h2>

                <p>
                  View your attendance record for every registered subject.
                </p>
              </div>
            </div>

            <div className="attendance-search-box">
              <Search size={19} />

              <input
                type="text"
                placeholder="Search by subject name or code..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            {filteredSubjects.length === 0 && (
              <div className="attendance-empty-state">
                <div className="attendance-empty-icon">
                  <BookOpen size={30} />
                </div>

                <h3>No attendance records found</h3>

                <p>
                  Subject attendance will appear here once
                  attendance records are available.
                </p>
              </div>
            )}

            {filteredSubjects.length > 0 && (
              <div className="attendance-table-container">
                <table className="attendance-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Total</th>
                      <th>Present</th>
                      <th>Absent</th>
                      <th>Late</th>
                      <th>Excused</th>
                      <th>Percentage</th>
                      <th>Status</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredSubjects.map((subject) => (
                      <tr key={subject.subjectId}>
                        <td className="attendance-subject-cell">
                          <strong>
                            {subject.subjectName || "—"}
                          </strong>

                          <span>
                            {subject.subjectCode || "—"}
                          </span>
                        </td>

                        <td>{subject.totalClasses ?? 0}</td>
                        <td>{subject.present ?? 0}</td>
                        <td>{subject.absent ?? 0}</td>
                        <td>{subject.late ?? 0}</td>
                        <td>{subject.excused ?? 0}</td>

                        <td>
                          <strong
                            className={getPercentageClass(
                              subject.percentage
                            )}
                          >
                            {subject.percentage != null
                              ? `${subject.percentage}%`
                              : "0%"}
                          </strong>
                        </td>

                        <td>
                          {subject.shortage ? (
                            <span className="attendance-status-badge danger">
                              Shortage
                            </span>
                          ) : (
                            <span className="attendance-status-badge success">
                              Good
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="attendance-table-footer">
              <div className="attendance-legend">
                <span>
                  <i className="legend-dot good" />
                  Good: 75% or above
                </span>

                <span>
                  <i className="legend-dot warning" />
                  Warning: 60–74%
                </span>

                <span>
                  <i className="legend-dot danger" />
                  Low: Below 60%
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default MyAttendance;