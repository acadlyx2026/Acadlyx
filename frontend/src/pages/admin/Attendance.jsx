import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Eye,
  CalendarDays,
  Download,
  RefreshCw,
  X,
  ClipboardCheck,
} from "lucide-react";

import api from "../../services/api";

function Attendance() {
  const [attendance, setAttendance] = useState([]);

  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("all");
  const [sectionFilter, setSectionFilter] =
    useState("");
  const [subjectFilter, setSubjectFilter] =
    useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);
  const [exporting, setExporting] =
    useState(false);

  const [error, setError] = useState("");

  const [selectedRecord, setSelectedRecord] =
    useState(null);

  // ============================================================
  // FETCH ATTENDANCE
  // ============================================================

  const fetchAttendance = async (
    isRefresh = false
  ) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const params = {};

      if (date) {
        params.date = date;
      }

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      if (sectionFilter) {
        params.sectionId = sectionFilter;
      }

      if (subjectFilter) {
        params.subjectId = subjectFilter;
      }

      const response = await api.get(
        "/admin/attendance",
        { params }
      );

      const data = response.data;

      setAttendance(
        data.attendance ||
          data.records ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load attendance:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load attendance records."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ============================================================
  // FETCH SECTIONS
  // ============================================================

  const fetchSections = async () => {
    try {
      const response = await api.get(
        "/admin/sections"
      );

      const data = response.data;

      setSections(
        data.sections ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load sections:",
        err
      );
    }
  };

  // ============================================================
  // FETCH SUBJECTS
  // ============================================================

  const fetchSubjects = async () => {
    try {
      const response = await api.get(
        "/admin/subjects"
      );

      const data = response.data;

      setSubjects(
        data.subjects ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load subjects:",
        err
      );
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    fetchAttendance();
    fetchSections();
    fetchSubjects();
  }, []);

  // ============================================================
  // RELOAD WHEN FILTERS CHANGE
  // ============================================================

  useEffect(() => {
    if (!loading) {
      fetchAttendance(true);
    }
  }, [
    date,
    statusFilter,
    sectionFilter,
    subjectFilter,
  ]);

  // ============================================================
  // LOOKUP HELPERS
  // ============================================================

  const getSectionName = (sectionId) => {
    const section = sections.find(
      (item) =>
        String(item.sectionId) ===
        String(sectionId)
    );

    return section?.name || "—";
  };

  const getSubjectName = (subjectId) => {
    const subject = subjects.find(
      (item) =>
        String(item.subjectId) ===
        String(subjectId)
    );

    return subject?.name || "—";
  };

  const getSubjectCode = (subjectId) => {
    const subject = subjects.find(
      (item) =>
        String(item.subjectId) ===
        String(subjectId)
    );

    return subject?.code || "";
  };

  // ============================================================
  // FILTER SEARCH
  // ============================================================

  const filteredAttendance = useMemo(() => {
    const searchValue =
      search.trim().toLowerCase();

    return attendance.filter((record) => {
      const subjectName =
        record.subjectName ||
        getSubjectName(
          record.subjectId
        );

      const sectionName =
        record.sectionName ||
        getSectionName(
          record.sectionId
        );

      const matchesSearch =
        !searchValue ||
        [
          record.studentName,
          record.admissionNumber,
          record.studentId,
          subjectName,
          record.subjectCode,
          sectionName,
          record.teacherName,
          record.attendanceId,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value)
              .toLowerCase()
              .includes(searchValue)
          );

      return matchesSearch;
    });
  }, [
    attendance,
    sections,
    subjects,
    search,
  ]);

  // ============================================================
  // STATISTICS
  // ============================================================

  const presentCount =
    filteredAttendance.filter(
      (record) =>
        record.status === "present"
    ).length;

  const absentCount =
    filteredAttendance.filter(
      (record) =>
        record.status === "absent"
    ).length;

  const lateCount =
    filteredAttendance.filter(
      (record) =>
        record.status === "late"
    ).length;

  const excusedCount =
    filteredAttendance.filter(
      (record) =>
        record.status === "excused"
    ).length;

  // ============================================================
  // EXPORT
  // ============================================================

  const handleExport = async () => {
    try {
      setExporting(true);
      setError("");

      const params = {};

      if (date) {
        params.date = date;
      }

      if (statusFilter !== "all") {
        params.status = statusFilter;
      }

      if (sectionFilter) {
        params.sectionId = sectionFilter;
      }

      if (subjectFilter) {
        params.subjectId = subjectFilter;
      }

      const response = await api.get(
        "/admin/attendance/export",
        {
          params,
          responseType: "blob",
        }
      );

      const blob = new Blob([
        response.data,
      ]);

      const url =
        window.URL.createObjectURL(blob);

      const link =
        document.createElement("a");

      link.href = url;

      link.download = `attendance-${
        date || "report"
      }.xlsx`;

      document.body.appendChild(link);

      link.click();

      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(
        "Failed to export attendance:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to export attendance report."
      );
    } finally {
      setExporting(false);
    }
  };

  // ============================================================
  // CLEAR FILTERS
  // ============================================================

  const clearFilters = () => {
    setSearch("");
    setDate("");
    setStatusFilter("all");
    setSectionFilter("");
    setSubjectFilter("");
  };

  // ============================================================
  // CLOSE DETAILS
  // ============================================================

  const closeDetails = () => {
    setSelectedRecord(null);
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="management-page">

      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="page-header">
        <div>
          <h1>Attendance</h1>

          <p>
            Monitor student attendance
            records.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "10px",
          }}
        >
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              fetchAttendance(true)
            }
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={
                refreshing
                  ? "spin"
                  : ""
              }
            />

            {refreshing
              ? "Refreshing..."
              : "Refresh"}
          </button>

          <button
            type="button"
            className="primary-btn"
            onClick={handleExport}
            disabled={exporting}
          >
            <Download size={18} />

            {exporting
              ? "Exporting..."
              : "Export"}
          </button>
        </div>
      </div>

      {/* ======================================================
          STATISTICS
      ======================================================= */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Total Records</span>
              <h2>
                {filteredAttendance.length}
              </h2>
            </div>

            <div className="stat-icon">
              <ClipboardCheck
                size={21}
              />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Present</span>
              <h2>{presentCount}</h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Absent</span>
              <h2>{absentCount}</h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Late</span>
              <h2>{lateCount}</h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Excused</span>
              <h2>{excusedCount}</h2>
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================
          FILTERS
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="teachers-filters">

          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search student, admission number or subject..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />
          </div>

          <div className="date-input">
            <CalendarDays size={18} />

            <input
              type="date"
              value={date}
              onChange={(event) =>
                setDate(
                  event.target.value
                )
              }
            />
          </div>

          <select
            value={sectionFilter}
            onChange={(event) =>
              setSectionFilter(
                event.target.value
              )
            }
          >
            <option value="">
              All Sections
            </option>

            {sections.map(
              (section) => (
                <option
                  key={
                    section.sectionId
                  }
                  value={
                    section.sectionId
                  }
                >
                  {section.name}
                </option>
              )
            )}
          </select>

          <select
            value={subjectFilter}
            onChange={(event) =>
              setSubjectFilter(
                event.target.value
              )
            }
          >
            <option value="">
              All Subjects
            </option>

            {subjects.map(
              (subject) => (
                <option
                  key={
                    subject.subjectId
                  }
                  value={
                    subject.subjectId
                  }
                >
                  {subject.code
                    ? `${subject.code} - ${subject.name}`
                    : subject.name}
                </option>
              )
            )}
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Status
            </option>

            <option value="present">
              Present
            </option>

            <option value="absent">
              Absent
            </option>

            <option value="late">
              Late
            </option>

            <option value="excused">
              Excused
            </option>
          </select>

          <button
            type="button"
            className="secondary-btn"
            onClick={clearFilters}
          >
            Clear
          </button>

        </div>

      </section>

      {/* ======================================================
          ERROR
      ======================================================= */}

      {error && (
        <div className="page-error">
          {error}
        </div>
      )}

      {/* ======================================================
          ATTENDANCE TABLE
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="panel-header">
          <div>
            <h3>
              Attendance Records
            </h3>

            <p>
              {filteredAttendance.length} record
              {filteredAttendance.length !==
              1
                ? "s"
                : ""}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading attendance records...
          </div>
        ) : filteredAttendance.length ===
          0 ? (
          <div className="empty-dashboard-state">
            <ClipboardCheck
              size={35}
            />

            <h4>
              No attendance records found
            </h4>

            <p>
              Attendance records will appear
              here after teachers mark
              attendance.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">

            <table className="data-table">

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Student</th>
                  <th>Admission No.</th>
                  <th>Subject</th>
                  <th>Section</th>
                  <th>Teacher</th>
                  <th>Status</th>
                  <th>Marked At</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredAttendance.map(
                  (record) => {
                    const status =
                      String(
                        record.status ||
                          ""
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          record.attendanceId ||
                          `${record.studentId}-${record.sessionId}-${record.date}`
                        }
                      >

                        <td>
                          {record.date ||
                            "—"}
                        </td>

                        <td>
                          <strong>
                            {record.studentName ||
                              "—"}
                          </strong>
                        </td>

                        <td>
                          {record.admissionNumber ||
                            "—"}
                        </td>

                        <td>
                          <div>
                            <strong>
                              {record.subjectName ||
                                getSubjectName(
                                  record.subjectId
                                )}
                            </strong>

                            {!record.subjectName &&
                              getSubjectCode(
                                record.subjectId
                              ) && (
                                <small
                                  style={{
                                    display:
                                      "block",
                                    opacity:
                                      0.65,
                                    marginTop:
                                      "3px",
                                  }}
                                >
                                  {getSubjectCode(
                                    record.subjectId
                                  )}
                                </small>
                              )}
                          </div>
                        </td>

                        <td>
                          {record.sectionName ||
                            getSectionName(
                              record.sectionId
                            )}
                        </td>

                        <td>
                          {record.teacherName ||
                            "—"}
                        </td>

                        <td>
                          <span
                            className={`status-badge ${status}`}
                          >
                            {status
                              ? status
                                  .charAt(0)
                                  .toUpperCase() +
                                status.slice(
                                  1
                                )
                              : "—"}
                          </span>
                        </td>

                        <td>
                          {record.markedAt ||
                            record.createdAt ||
                            "—"}
                        </td>

                        <td>
                          <button
                            type="button"
                            className="icon-btn"
                            title="View Details"
                            onClick={() =>
                              setSelectedRecord(
                                record
                              )
                            }
                          >
                            <Eye
                              size={17}
                            />
                          </button>
                        </td>

                      </tr>
                    );
                  }
                )}
              </tbody>

            </table>

          </div>
        )}

      </section>

      {/* ======================================================
          DETAILS MODAL
      ======================================================= */}

      {selectedRecord && (
        <div className="modal-overlay">

          <div className="modal">

            <div className="modal-header">

              <div>
                <h2>
                  Attendance Details
                </h2>

                <p>
                  Attendance record
                  information.
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeDetails}
              >
                <X size={20} />
              </button>

            </div>

            <div className="form-grid">

              <div className="form-group">
                <label>
                  Student
                </label>

                <div>
                  {selectedRecord.studentName ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Admission Number
                </label>

                <div>
                  {selectedRecord.admissionNumber ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Date
                </label>

                <div>
                  {selectedRecord.date ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Subject
                </label>

                <div>
                  {selectedRecord.subjectName ||
                    getSubjectName(
                      selectedRecord.subjectId
                    )}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Section
                </label>

                <div>
                  {selectedRecord.sectionName ||
                    getSectionName(
                      selectedRecord.sectionId
                    )}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Teacher
                </label>

                <div>
                  {selectedRecord.teacherName ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Status
                </label>

                <div>
                  <span
                    className={`status-badge ${String(
                      selectedRecord.status ||
                        ""
                    ).toLowerCase()}`}
                  >
                    {selectedRecord.status ||
                      "—"}
                  </span>
                </div>
              </div>

              <div className="form-group">
                <label>
                  Source
                </label>

                <div>
                  {selectedRecord.source ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Marked At
                </label>

                <div>
                  {selectedRecord.markedAt ||
                    selectedRecord.createdAt ||
                    "—"}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Attendance ID
                </label>

                <div>
                  {selectedRecord.attendanceId ||
                    "—"}
                </div>
              </div>

            </div>

            <div className="modal-actions">

              <button
                type="button"
                className="secondary-btn"
                onClick={closeDetails}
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

export default Attendance;