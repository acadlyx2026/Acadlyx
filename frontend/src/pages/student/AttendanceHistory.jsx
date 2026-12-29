import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  BookOpen,
  Clock3,
  Search,
  QrCode,
  ClipboardCheck,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Filter,
  History,
  RefreshCcw,
} from "lucide-react";

function AttendanceHistory() {
  const [records, setRecords] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    /*
      Backend API:

      GET /student/attendance-history

      Optional query parameters:
      ?date=YYYY-MM-DD
      ?status=present
      ?search=subject

      Expected response:

      [
        {
          id,
          date,
          subjectName,
          subjectCode,
          startTime,
          endTime,
          classroomName,
          status,
          source,
          correctionStatus
        }
      ]

      The backend identifies the logged-in
      student using the JWT.
    */

    setRecords([]);
    setLoading(false);
  }, []);

  const filteredRecords = useMemo(() => {
    const value = search.toLowerCase().trim();

    return records.filter((record) => {
      const matchesSearch =
        record.subjectName?.toLowerCase().includes(value) ||
        record.subjectCode?.toLowerCase().includes(value) ||
        record.classroomName?.toLowerCase().includes(value);

      const matchesStatus =
        !statusFilter || record.status === statusFilter;

      const matchesDate =
        !dateFilter || record.date === dateFilter;

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [records, search, statusFilter, dateFilter]);

  const getStatusIcon = (status) => {
    switch (status) {
      case "present":
        return <CheckCircle size={15} />;

      case "absent":
        return <XCircle size={15} />;

      case "late":
        return <Clock size={15} />;

      case "excused":
        return <AlertCircle size={15} />;

      default:
        return null;
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "present":
        return "present";

      case "absent":
        return "absent";

      case "late":
        return "late";

      case "excused":
        return "excused";

      default:
        return "unknown";
    }
  };

  const getSourceIcon = (source) => {
    if (source === "qr") {
      return <QrCode size={15} />;
    }

    if (source === "manual") {
      return <ClipboardCheck size={15} />;
    }

    return <History size={15} />;
  };

  const formatStatus = (value) => {
    if (!value) return "—";

    return value.charAt(0).toUpperCase() + value.slice(1);
  };

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setDateFilter("");
  };

  const hasFilters = search || statusFilter || dateFilter;

  return (
    <div className="student-page student-attendance-history">

      {/* Header */}
      <div className="history-page-header">
        <div>
          <span className="history-eyebrow">
            ATTENDANCE RECORDS
          </span>

          <h1>Attendance History</h1>

          <p>
            Review your daily attendance records, class timings,
            attendance status, and correction requests.
          </p>
        </div>

        <div className="history-header-icon">
          <History size={27} />
        </div>
      </div>

      {/* Filter Section */}
      <div className="student-card history-filter-card">

        <div className="history-filter-heading">
          <div className="history-filter-icon">
            <Filter size={18} />
          </div>

          <div>
            <h3>Filter Records</h3>
            <p>Find attendance records quickly</p>
          </div>
        </div>

        <div className="history-filters-grid">

          {/* Search */}
          <div className="history-search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search subject or classroom..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          {/* Date */}
          <div className="history-date-filter">
            <CalendarDays size={18} />

            <input
              type="date"
              value={dateFilter}
              onChange={(event) =>
                setDateFilter(event.target.value)
              }
            />
          </div>

          {/* Status */}
          <div className="history-status-filter">
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value)
              }
            >
              <option value="">All Status</option>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
              <option value="excused">Excused</option>
            </select>
          </div>

          {/* Clear */}
          {hasFilters && (
            <button
              className="history-clear-filters"
              onClick={clearFilters}
              type="button"
            >
              <RefreshCcw size={15} />
              Clear Filters
            </button>
          )}

        </div>
      </div>

      {/* Results Header */}
      {!loading && (
        <div className="history-results-header">
          <div>
            <h2>Attendance Records</h2>
            <p>
              Showing {filteredRecords.length}{" "}
              {filteredRecords.length === 1
                ? "record"
                : "records"}
            </p>
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="student-card history-loading">
          <div className="student-spinner" />
          <p>Loading attendance history...</p>
        </div>
      )}

      {/* Empty */}
      {!loading && filteredRecords.length === 0 && (
        <div className="student-card history-empty-state">

          <div className="history-empty-icon">
            <CalendarDays size={32} />
          </div>

          <h2>
            {hasFilters
              ? "No matching records found"
              : "No attendance records yet"}
          </h2>

          <p>
            {hasFilters
              ? "Try changing your search criteria or clearing the filters."
              : "Your attendance history will appear here once attendance is recorded."}
          </p>

          {hasFilters && (
            <button
              type="button"
              className="history-empty-button"
              onClick={clearFilters}
            >
              Clear Filters
            </button>
          )}

        </div>
      )}

      {/* Records */}
      {!loading && filteredRecords.length > 0 && (
        <div className="student-card history-records-card">

          <div className="history-table-container">

            <table className="history-table">

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Class Time</th>
                  <th>Classroom</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Correction</th>
                </tr>
              </thead>

              <tbody>
                {filteredRecords.map((record) => (
                  <tr key={record.id}>

                    {/* Date */}
                    <td>
                      <div className="history-date-cell">
                        <div className="history-date-icon">
                          <CalendarDays size={16} />
                        </div>

                        <span>{record.date || "—"}</span>
                      </div>
                    </td>

                    {/* Subject */}
                    <td>
                      <div className="history-subject-cell">
                        <strong>
                          {record.subjectName || "—"}
                        </strong>

                        <span>
                          {record.subjectCode || "No code"}
                        </span>
                      </div>
                    </td>

                    {/* Time */}
                    <td>
                      <div className="history-time-cell">
                        <Clock3 size={15} />

                        <span>
                          {record.startTime || "—"}
                          {" - "}
                          {record.endTime || "—"}
                        </span>
                      </div>
                    </td>

                    {/* Classroom */}
                    <td>
                      <div className="history-classroom-cell">
                        <BookOpen size={15} />

                        <span>
                          {record.classroomName || "—"}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td>
                      <span
                        className={`history-status-badge ${getStatusClass(
                          record.status
                        )}`}
                      >
                        {getStatusIcon(record.status)}

                        {formatStatus(record.status)}
                      </span>
                    </td>

                    {/* Source */}
                    <td>
                      <span className="history-source-badge">
                        {getSourceIcon(record.source)}

                        {formatStatus(record.source)}
                      </span>
                    </td>

                    {/* Correction */}
                    <td>
                      {record.correctionStatus ? (
                        <span className="history-correction-badge">
                          {formatStatus(record.correctionStatus)}
                        </span>
                      ) : (
                        <span className="history-no-correction">
                          —
                        </span>
                      )}
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>

          </div>

        </div>
      )}

    </div>
  );
}

export default AttendanceHistory;