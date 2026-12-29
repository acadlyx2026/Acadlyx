import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle,
  Search,
  Percent,
  CalendarDays,
  TrendingUp,
  ShieldAlert,
  ArrowUpRight,
} from "lucide-react";

function Shortage() {
  const [data, setData] = useState({
    threshold: null,
    totalShortageSubjects: null,
    subjects: [],
  });

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    /*
      Backend API:

      GET /student/shortage

      Expected response:

      {
        threshold: 75,
        totalShortageSubjects: 2,
        subjects: [
          {
            subjectId,
            subjectName,
            subjectCode,
            totalClasses,
            attendedClasses,
            percentage,
            requiredPercentage,
            shortage,
            classesNeeded
          }
        ]
      }

      Threshold must come from the backend.
      Do not hardcode it.
    */

    setData({
      threshold: null,
      totalShortageSubjects: null,
      subjects: [],
    });

    setLoading(false);
  }, []);

  const filteredSubjects = useMemo(() => {
    const value = search.toLowerCase().trim();

    return data.subjects.filter((subject) => {
      return (
        subject.subjectName?.toLowerCase().includes(value) ||
        subject.subjectCode?.toLowerCase().includes(value)
      );
    });
  }, [data.subjects, search]);

  const shortageSubjects = data.subjects.filter(
    (subject) => subject.shortage
  );

  const safeSubjects = data.subjects.filter(
    (subject) => !subject.shortage
  );

  const getAttendanceColor = (percentage) => {
    if (percentage >= (data.threshold ?? 75)) return "safe";
    if (percentage >= 60) return "warning";
    return "danger";
  };

  const getAttendanceMessage = (subject) => {
    if (!subject.shortage) return "Attendance is on track";

    if (subject.classesNeeded > 0) {
      return `Attend the next ${subject.classesNeeded} classes to improve your attendance`;
    }

    return "Attendance needs improvement";
  };

  return (
    <div className="student-page student-shortage-page">

      {/* Page Header */}
      <div className="shortage-page-header">

        <div className="shortage-header-content">

          <div className="shortage-header-icon">
            <AlertTriangle size={24} />
          </div>

          <div>
            <span className="shortage-eyebrow">
              ATTENDANCE MONITORING
            </span>

            <h1>Attendance Shortage</h1>

            <p>
              Keep track of subjects that need your attention
              and stay on track with your attendance goals.
            </p>
          </div>

        </div>

        <div className="shortage-header-badge">
          <ShieldAlert size={18} />
          <span>Academic Monitoring</span>
        </div>

      </div>

      {/* Loading */}
      {loading && (
        <div className="shortage-loading-card">
          <div className="shortage-loader" />

          <p>Loading attendance information...</p>
        </div>
      )}

      {!loading && (
        <>

          {/* Summary Cards */}
          <div className="shortage-stats-grid">

            {/* Required Percentage */}
            <div className="shortage-stat-card">

              <div className="shortage-stat-top">
                <div className="shortage-stat-icon purple">
                  <Percent size={21} />
                </div>

                <span className="shortage-stat-label">
                  Minimum Requirement
                </span>
              </div>

              <div className="shortage-stat-value">
                {data.threshold != null
                  ? `${data.threshold}%`
                  : "—"}
              </div>

              <p className="shortage-stat-description">
                Required attendance percentage
              </p>

            </div>

            {/* Shortage Subjects */}
            <div className="shortage-stat-card">

              <div className="shortage-stat-top">
                <div className="shortage-stat-icon red">
                  <AlertTriangle size={21} />
                </div>

                <span className="shortage-stat-label">
                  Subjects at Risk
                </span>
              </div>

              <div className="shortage-stat-value">
                {data.totalShortageSubjects ?? "—"}
              </div>

              <p className="shortage-stat-description">
                Subjects below requirement
              </p>

            </div>

            {/* Subjects Checked */}
            <div className="shortage-stat-card">

              <div className="shortage-stat-top">
                <div className="shortage-stat-icon blue">
                  <BookOpen size={21} />
                </div>

                <span className="shortage-stat-label">
                  Total Subjects
                </span>
              </div>

              <div className="shortage-stat-value">
                {data.subjects.length}
              </div>

              <p className="shortage-stat-description">
                Subjects being monitored
              </p>

            </div>

            {/* Safe Subjects */}
            <div className="shortage-stat-card">

              <div className="shortage-stat-top">
                <div className="shortage-stat-icon green">
                  <CheckCircle size={21} />
                </div>

                <span className="shortage-stat-label">
                  On Track
                </span>
              </div>

              <div className="shortage-stat-value">
                {safeSubjects.length}
              </div>

              <p className="shortage-stat-description">
                Subjects meeting requirements
              </p>

            </div>

          </div>

          {/* Shortage Alert */}
          {shortageSubjects.length > 0 && (
            <div className="shortage-main-alert">

              <div className="shortage-alert-icon">
                <AlertTriangle size={23} />
              </div>

              <div className="shortage-alert-content">
                <h3>Attendance Needs Your Attention</h3>

                <p>
                  You have{" "}
                  <strong>{shortageSubjects.length}</strong>{" "}
                  {shortageSubjects.length === 1
                    ? "subject"
                    : "subjects"}{" "}
                  below the required attendance percentage.
                  Regular attendance is important to avoid
                  academic difficulties.
                </p>
              </div>

              <div className="shortage-alert-count">
                {shortageSubjects.length}
              </div>

            </div>
          )}

          {/* All Clear */}
          {data.subjects.length > 0 &&
            shortageSubjects.length === 0 && (
              <div className="shortage-success-alert">

                <CheckCircle size={23} />

                <div>
                  <h3>You're on Track!</h3>

                  <p>
                    All your subjects are meeting the
                    required attendance percentage.
                  </p>
                </div>

              </div>
            )}

          {/* Subject Section */}
          <div className="shortage-content-card">

            {/* Section Header */}
            <div className="shortage-section-header">

              <div>
                <div className="shortage-section-title-row">
                  <h2>Subject-wise Attendance</h2>

                  <span className="shortage-subject-count">
                    {data.subjects.length} Subjects
                  </span>
                </div>

                <p>
                  Monitor attendance and identify subjects
                  that require improvement.
                </p>
              </div>

            </div>

            {/* Search */}
            <div className="shortage-search-wrapper">

              <Search size={18} />

              <input
                type="text"
                placeholder="Search by subject name or code..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />

              {search && (
                <button
                  type="button"
                  className="shortage-search-clear"
                  onClick={() => setSearch("")}
                >
                  Clear
                </button>
              )}

            </div>

            {/* Empty State */}
            {filteredSubjects.length === 0 && (
              <div className="shortage-empty-state">

                <div className="shortage-empty-icon">
                  <CheckCircle size={35} />
                </div>

                <h3>
                  {search
                    ? "No matching subjects"
                    : "No shortage records"}
                </h3>

                <p>
                  {search
                    ? "Try searching with a different subject name or code."
                    : "Your attendance information will appear here once available."}
                </p>

              </div>
            )}

            {/* Subject Cards */}
            {filteredSubjects.length > 0 && (
              <div className="shortage-subject-list">

                {filteredSubjects.map((subject) => {
                  const percentage =
                    Number(subject.percentage) || 0;

                  const colorClass =
                    getAttendanceColor(percentage);

                  return (
                    <div
                      className={`shortage-subject-card ${
                        subject.shortage
                          ? "has-shortage"
                          : "is-safe"
                      }`}
                      key={subject.subjectId}
                    >

                      {/* Subject Header */}
                      <div className="shortage-subject-header">

                        <div className="shortage-subject-info">

                          <div className="shortage-subject-icon">
                            <BookOpen size={20} />
                          </div>

                          <div>
                            <h3>
                              {subject.subjectName || "Unknown Subject"}
                            </h3>

                            <span className="shortage-subject-code">
                              {subject.subjectCode || "No subject code"}
                            </span>
                          </div>

                        </div>

                        <div className="shortage-status">

                          {subject.shortage ? (
                            <span className="shortage-status-badge danger">
                              <AlertTriangle size={14} />
                              Shortage
                            </span>
                          ) : (
                            <span className="shortage-status-badge safe">
                              <CheckCircle size={14} />
                              On Track
                            </span>
                          )}

                        </div>

                      </div>

                      {/* Attendance Percentage */}
                      <div className="shortage-attendance-section">

                        <div className="shortage-attendance-top">

                          <div>
                            <span className="shortage-attendance-label">
                              Attendance Percentage
                            </span>

                            <div className={`shortage-percentage ${colorClass}`}>
                              {subject.percentage != null
                                ? `${subject.percentage}%`
                                : "—"}
                            </div>
                          </div>

                          <div className="shortage-required-info">
                            <span>Required</span>

                            <strong>
                              {subject.requiredPercentage != null
                                ? `${subject.requiredPercentage}%`
                                : data.threshold != null
                                ? `${data.threshold}%`
                                : "—"}
                            </strong>
                          </div>

                        </div>

                        {/* Progress Bar */}
                        <div className="shortage-progress-track">

                          <div
                            className={`shortage-progress-fill ${colorClass}`}
                            style={{
                              width: `${Math.min(
                                Math.max(percentage, 0),
                                100
                              )}%`,
                            }}
                          />

                          {data.threshold != null && (
                            <div
                              className="shortage-progress-marker"
                              style={{
                                left: `${Math.min(
                                  data.threshold,
                                  100
                                )}%`,
                              }}
                            />
                          )}

                        </div>

                        <div className="shortage-progress-labels">
                          <span>0%</span>
                          <span>
                            Required{" "}
                            {subject.requiredPercentage ??
                              data.threshold ??
                              "—"}
                            %
                          </span>
                          <span>100%</span>
                        </div>

                      </div>

                      {/* Attendance Details */}
                      <div className="shortage-details-grid">

                        <div className="shortage-detail-item">

                          <span className="shortage-detail-label">
                            Total Classes
                          </span>

                          <strong>
                            {subject.totalClasses ?? "—"}
                          </strong>

                        </div>

                        <div className="shortage-detail-item">

                          <span className="shortage-detail-label">
                            Classes Attended
                          </span>

                          <strong className="shortage-attended-value">
                            {subject.attendedClasses ?? "—"}
                          </strong>

                        </div>

                        <div className="shortage-detail-item">

                          <span className="shortage-detail-label">
                            Classes Needed
                          </span>

                          <strong className={
                            subject.shortage
                              ? "shortage-needed-value"
                              : "shortage-safe-value"
                          }>
                            {subject.classesNeeded ?? "—"}
                          </strong>

                        </div>

                      </div>

                      {/* Footer */}
                      <div className={`shortage-subject-footer ${
                        subject.shortage
                          ? "danger"
                          : "safe"
                      }`}>

                        {subject.shortage ? (
                          <>
                            <AlertTriangle size={16} />

                            <span>
                              {getAttendanceMessage(subject)}
                            </span>
                          </>
                        ) : (
                          <>
                            <CheckCircle size={16} />

                            <span>
                              {getAttendanceMessage(subject)}
                            </span>
                          </>
                        )}

                      </div>

                    </div>
                  );
                })}

              </div>
            )}

          </div>

          {/* Attendance Information */}
          <div className="shortage-information-card">

            <div className="shortage-information-icon">
              <CalendarDays size={23} />
            </div>

            <div className="shortage-information-content">
              <h3>Understanding Your Attendance</h3>

              <p>
                Attendance percentages and shortage calculations
                are generated by the attendance system using
                recorded attendance and institution-configured
                rules. Attend every upcoming class to improve
                your attendance and maintain academic eligibility.
              </p>
            </div>

            <div className="shortage-information-decoration">
              <TrendingUp size={35} />
            </div>

          </div>

        </>
      )}

    </div>
  );
}

export default Shortage;