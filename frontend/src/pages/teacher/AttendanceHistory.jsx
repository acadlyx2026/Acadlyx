import { useEffect, useMemo, useState } from "react";
import {
  History,
  Search,
  CalendarDays,
  BookOpen,
  Users,
  CheckCircle,
  Clock,
  Lock,
  Eye,
  X,
  FileText,
  ClipboardCheck,
  AlertCircle,
  TrendingUp,
  Filter,
} from "lucide-react";



function AttendanceHistory() {
  const [records, setRecords] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [selectedRecord, setSelectedRecord] = useState(null);

  useEffect(() => {
    /*
      Backend API:

      GET /teacher/attendance-history

      Expected response:

      [
        {
          id,
          date,
          subjectName,
          subjectCode,
          courseName,
          sectionName,
          classroomName,
          totalStudents,
          presentCount,
          absentCount,
          lateCount,
          excusedCount,
          attendanceMethod,
          status,
          lockedAt
        }
      ]

      Records must only include attendance sessions
      created by or assigned to the logged-in teacher.
    */

    setRecords([]);
    setLoading(false);
  }, []);

  // FILTER RECORDS
  const filteredRecords = useMemo(() => {
    const value = search.toLowerCase().trim();

    return records.filter((record) => {
      const matchesSearch =
        record.subjectName?.toLowerCase().includes(value) ||
        record.subjectCode?.toLowerCase().includes(value) ||
        record.courseName?.toLowerCase().includes(value) ||
        record.sectionName?.toLowerCase().includes(value) ||
        record.classroomName?.toLowerCase().includes(value);

      const matchesStatus =
        !statusFilter || record.status === statusFilter;

      const matchesFromDate =
        !fromDate || record.date >= fromDate;

      const matchesToDate =
        !toDate || record.date <= toDate;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesFromDate &&
        matchesToDate
      );
    });
  }, [records, search, statusFilter, fromDate, toDate]);

  // SUMMARY STATISTICS
  const statistics = useMemo(() => {
    const totalSessions = records.length;

    const totalStudents = records.reduce(
      (sum, record) => sum + (record.totalStudents || 0),
      0
    );

    const totalPresent = records.reduce(
      (sum, record) => sum + (record.presentCount || 0),
      0
    );

    const totalAbsent = records.reduce(
      (sum, record) => sum + (record.absentCount || 0),
      0
    );

    const lockedSessions = records.filter(
      (record) => record.status === "locked"
    ).length;

    const attendancePercentage =
      totalStudents > 0
        ? Math.round((totalPresent / totalStudents) * 100)
        : 0;

    return {
      totalSessions,
      totalStudents,
      totalPresent,
      totalAbsent,
      lockedSessions,
      attendancePercentage,
    };
  }, [records]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setFromDate("");
    setToDate("");
  };

  const getStatusClass = (status) => {
    if (status === "locked") return "ath-status-locked";
    if (status === "completed") return "ath-status-completed";

    return "ath-status-default";
  };

  const getMethodLabel = (method) => {
    if (!method) return "Manual";

    return method
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  };

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date + "T00:00:00").toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  };

  return (
    <div className="teacher-attendance-history-page">

      {/* PAGE HEADER */}
      <div className="ath-page-header">
        <div>
          <div className="ath-eyebrow">
            ATTENDANCE MANAGEMENT
          </div>

          <h1>Attendance History</h1>

          <p>
            Review, search and monitor your previous attendance sessions.
          </p>
        </div>

        <div className="ath-header-icon">
          <History size={28} />
        </div>
      </div>

      {/* STATISTICS */}
      <div className="ath-stats-grid">

        <div className="ath-stat-card">
          <div className="ath-stat-icon ath-purple">
            <ClipboardCheck size={21} />
          </div>

          <div>
            <span>Total Sessions</span>
            <strong>{statistics.totalSessions}</strong>
          </div>
        </div>

        <div className="ath-stat-card">
          <div className="ath-stat-icon ath-blue">
            <Users size={21} />
          </div>

          <div>
            <span>Students Recorded</span>
            <strong>{statistics.totalStudents}</strong>
          </div>
        </div>

        <div className="ath-stat-card">
          <div className="ath-stat-icon ath-green">
            <CheckCircle size={21} />
          </div>

          <div>
            <span>Present Records</span>
            <strong>{statistics.totalPresent}</strong>
          </div>
        </div>

        <div className="ath-stat-card">
          <div className="ath-stat-icon ath-orange">
            <Lock size={21} />
          </div>

          <div>
            <span>Locked Sessions</span>
            <strong>{statistics.lockedSessions}</strong>
          </div>
        </div>

      </div>

      {/* FILTER PANEL */}
      <section className="ath-filter-panel">

        <div className="ath-panel-header">
          <div className="ath-panel-icon">
            <Filter size={20} />
          </div>

          <div>
            <h2>Filter Attendance</h2>

            <p>
              Search and filter previous attendance records.
            </p>
          </div>
        </div>

        {/* SEARCH */}
        <div className="ath-search-box">
          <Search size={18} />

          <input
            type="text"
            placeholder="Search subject, course, section, classroom..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="ath-clear-search"
              onClick={() => setSearch("")}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* FILTERS */}
        <div className="ath-filter-grid">

          <div className="ath-filter-group">
            <label>Status</label>

            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="">All Status</option>
              <option value="completed">Completed</option>
              <option value="locked">Locked</option>
            </select>
          </div>

          <div className="ath-filter-group">
            <label>From Date</label>

            <div className="ath-date-input">
              <CalendarDays size={17} />

              <input
                type="date"
                value={fromDate}
                onChange={(event) =>
                  setFromDate(event.target.value)
                }
              />
            </div>
          </div>

          <div className="ath-filter-group">
            <label>To Date</label>

            <div className="ath-date-input">
              <CalendarDays size={17} />

              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) =>
                  setToDate(event.target.value)
                }
              />
            </div>
          </div>

          <button
            type="button"
            className="ath-reset-button"
            onClick={clearFilters}
          >
            Clear Filters
          </button>

        </div>

        <div className="ath-filter-result">
          <Search size={15} />

          Showing <strong>{filteredRecords.length}</strong> of{" "}
          <strong>{records.length}</strong> attendance sessions
        </div>

      </section>

      {/* LOADING */}
      {loading && (
        <div className="ath-empty-panel">
          <div className="ath-loading-spinner" />

          <h3>Loading Attendance History</h3>

          <p>Please wait while your attendance records load.</p>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredRecords.length === 0 && (
        <div className="ath-empty-panel">

          <div className="ath-empty-icon">
            <History size={35} />
          </div>

          <h2>No Attendance Records Found</h2>

          <p>
            {records.length === 0
              ? "Your previous attendance sessions will appear here once attendance is recorded."
              : "No records match your current filters. Try changing your search or date range."}
          </p>

          {(search || statusFilter || fromDate || toDate) && (
            <button
              type="button"
              className="ath-empty-reset"
              onClick={clearFilters}
            >
              Clear All Filters
            </button>
          )}

        </div>
      )}

      {/* ATTENDANCE TABLE */}
      {!loading && filteredRecords.length > 0 && (
        <section className="ath-table-panel">

          <div className="ath-table-header">
            <div>
              <h2>Attendance Sessions</h2>

              <p>
                Detailed information about recorded classes.
              </p>
            </div>

            <div className="ath-table-header-icon">
              <FileText size={21} />
            </div>
          </div>

          <div className="ath-table-container">
            <table className="ath-table">

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Section</th>
                  <th>Students</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>Method</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRecords.map((record) => (
                  <tr key={record.id}>

                    <td>
                      <div className="ath-date-cell">
                        <CalendarDays size={15} />

                        {formatDate(record.date)}
                      </div>
                    </td>

                    <td>
                      <div className="ath-subject-cell">
                        <div className="ath-subject-icon">
                          <BookOpen size={16} />
                        </div>

                        <div>
                          <strong>{record.subjectName}</strong>

                          <span>{record.subjectCode}</span>
                        </div>
                      </div>
                    </td>

                    <td>
                      <div className="ath-section-cell">
                        <strong>{record.courseName}</strong>

                        <span>Section {record.sectionName}</span>
                      </div>
                    </td>

                    <td>
                      <div className="ath-number-cell">
                        <Users size={15} />
                        {record.totalStudents ?? 0}
                      </div>
                    </td>

                    <td>
                      <div className="ath-present-cell">
                        <CheckCircle size={15} />
                        {record.presentCount ?? 0}
                      </div>
                    </td>

                    <td>
                      <span className="ath-absent-count">
                        {record.absentCount ?? 0}
                      </span>
                    </td>

                    <td>
                      <span className="ath-method-badge">
                        {getMethodLabel(record.attendanceMethod)}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`ath-status-badge ${getStatusClass(
                          record.status
                        )}`}
                      >
                        {record.status}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="ath-view-button"
                        title="View attendance details"
                        onClick={() => setSelectedRecord(record)}
                      >
                        <Eye size={16} />
                        View
                      </button>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>

        </section>
      )}

      {/* DETAILS MODAL */}
      {selectedRecord && (
        <div
          className="ath-modal-overlay"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="ath-modal"
            onClick={(event) => event.stopPropagation()}
          >

            {/* MODAL HEADER */}
            <div className="ath-modal-header">
              <div className="ath-modal-title-icon">
                <ClipboardCheck size={22} />
              </div>

              <div>
                <h2>Attendance Details</h2>

                <p>{selectedRecord.subjectName}</p>
              </div>

              <button
                type="button"
                className="ath-modal-close"
                onClick={() => setSelectedRecord(null)}
              >
                <X size={19} />
              </button>
            </div>

            {/* SESSION STATUS */}
            <div className="ath-modal-status">
              <span>Session Status</span>

              <span
                className={`ath-status-badge ${getStatusClass(
                  selectedRecord.status
                )}`}
              >
                {selectedRecord.status}
              </span>
            </div>

            {/* DETAILS */}
            <div className="ath-details-grid">

              <div className="ath-detail-item">
                <span>Date</span>
                <strong>{formatDate(selectedRecord.date)}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Subject</span>
                <strong>{selectedRecord.subjectName}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Subject Code</span>
                <strong>{selectedRecord.subjectCode || "-"}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Course</span>
                <strong>{selectedRecord.courseName || "-"}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Section</span>
                <strong>{selectedRecord.sectionName || "-"}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Classroom</span>
                <strong>{selectedRecord.classroomName || "-"}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Total Students</span>
                <strong>{selectedRecord.totalStudents ?? 0}</strong>
              </div>

              <div className="ath-detail-item">
                <span>Present</span>
                <strong className="ath-detail-present">
                  {selectedRecord.presentCount ?? 0}
                </strong>
              </div>

              <div className="ath-detail-item">
                <span>Absent</span>
                <strong className="ath-detail-absent">
                  {selectedRecord.absentCount ?? 0}
                </strong>
              </div>

              <div className="ath-detail-item">
                <span>Late</span>
                <strong>
                  {selectedRecord.lateCount ?? 0}
                </strong>
              </div>

              <div className="ath-detail-item">
                <span>Excused</span>
                <strong>
                  {selectedRecord.excusedCount ?? 0}
                </strong>
              </div>

              <div className="ath-detail-item">
                <span>Attendance Method</span>
                <strong>
                  {getMethodLabel(selectedRecord.attendanceMethod)}
                </strong>
              </div>

            </div>

            {/* LOCK INFORMATION */}
            {selectedRecord.lockedAt && (
              <div className="ath-lock-information">
                <Lock size={17} />

                <div>
                  <strong>Attendance Locked</strong>

                  <p>
                    This attendance session was locked on{" "}
                    {new Date(selectedRecord.lockedAt).toLocaleString(
                      "en-IN"
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* MODAL ACTION */}
            <div className="ath-modal-actions">
              <button
                type="button"
                className="ath-modal-close-button"
                onClick={() => setSelectedRecord(null)}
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

export default AttendanceHistory;