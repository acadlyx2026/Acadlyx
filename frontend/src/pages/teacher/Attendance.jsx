import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";

import {
  ClipboardCheck,
  Users,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Lock,
  Save,
  ShieldCheck,
  CalendarDays,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  UserRound,
  QrCode,
  Radio,
} from "lucide-react";

import QRCodeDisplay from "../../components/attendance/QRCodeDisplay";


const API_URL = "http://127.0.0.1:5000";

const STATUS_OPTIONS = ["present", "absent", "late", "excused"];

function Attendance() {
  const [classes, setClasses] = useState([]);
  const [selectedTimetableId, setSelectedTimetableId] = useState("");
  const [selectedSession, setSelectedSession] = useState("");
  const [startingSession, setStartingSession] = useState(false);

  const [attendanceMode, setAttendanceMode] = useState("manual");

  const [students, setStudents] = useState([]);
  const [sessionInfo, setSessionInfo] = useState(null);

  const [activeSession, setActiveSession] = useState(null);
  const [closingSession, setClosingSession] = useState(false);

  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [saving, setSaving] = useState(false);
  const [locking, setLocking] = useState(false);

  const [updatingStudent, setUpdatingStudent] = useState(null);

  const [locked, setLocked] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // =====================================================
  // HELPERS
  // =====================================================

  const getToken = () => localStorage.getItem("token");

  const getHeaders = () => ({
    Authorization: `Bearer ${getToken()}`,
  });

  const formatStatus = (status) => {
    if (!status) return "Not Marked";

    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "present":
        return "ma-status-present";

      case "absent":
        return "ma-status-absent";

      case "late":
        return "ma-status-late";

      case "excused":
        return "ma-status-excused";

      default:
        return "ma-status-unmarked";
    }
  };

  const isSessionExpired = (session) => {
    if (!session?.expiresAt) return true;

    const expiry = new Date(session.expiresAt);

    if (Number.isNaN(expiry.getTime())) return true;

    return Date.now() >= expiry.getTime();
  };

  const sessionInactive =
    sessionInfo &&
    (sessionInfo.status !== "active" || isSessionExpired(sessionInfo));

  const attendanceDisabled = locked || sessionInactive;

  // =====================================================
  // LOAD TEACHER'S ASSIGNED TIMETABLE CLASSES
  // Requires GET /teacher/attendance-classes in Flask.
  // =====================================================

  const loadSessions = useCallback(async () => {
    try {
      setLoadingSessions(true);
      setError("");

      if (!getToken()) {
        setError("Authentication token not found. Please log in again.");
        setClasses([]);
        return;
      }

      const response = await axios.get(
        `${API_URL}/teacher/attendance-classes`,
        { headers: getHeaders() },
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to fetch assigned classes.",
        );
      }

      const classList = response.data.classes ?? response.data.data ?? [];
      setClasses(Array.isArray(classList) ? classList : []);
    } catch (err) {
      console.error("Assigned classes fetch error:", err.response?.data || err);
      setClasses([]);
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load your assigned timetable classes.",
      );
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  // =====================================================
  // LOAD EXISTING ACTIVE ATTENDANCE SESSION
  // =====================================================

  const loadActiveSession = useCallback(async () => {
    if (!getToken()) return;

    try {
      const response = await axios.get(
        `${API_URL}/teacher/attendance-sessions`,
        { headers: getHeaders() },
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to load attendance sessions.",
        );
      }

      const payload = response.data.sessions ?? response.data.data ?? [];
      const sessions = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.sessions)
          ? payload.sessions
          : payload?.session
            ? [payload.session]
            : [];

      // Keep expired-but-still-active sessions visible so the teacher can close them.
      const currentActiveSession = sessions
        .filter((session) => String(session.status).toLowerCase() === "active")
        .sort(
          (a, b) =>
            new Date(b.createdAt || b.startTime || 0).getTime() -
            new Date(a.createdAt || a.startTime || 0).getTime(),
        )[0];

      setActiveSession(currentActiveSession || null);

      if (currentActiveSession?.sessionId) {
        setSelectedSession(currentActiveSession.sessionId);
        setSelectedTimetableId(currentActiveSession.timetableId || "");
      } else {
        setSelectedSession("");
        setSelectedTimetableId("");
        setSessionInfo(null);
        setStudents([]);
        setLocked(false);
      }
    } catch (err) {
      console.error(
        "Active attendance session fetch error:",
        err.response?.data || err,
      );
    }
  }, []);

  // =====================================================
  // CLOSE ACTIVE ATTENDANCE SESSION
  // =====================================================

  const closeAttendanceSession = async () => {
    if (!activeSession?.sessionId || closingSession) return;

    const confirmed = window.confirm(
      "Close this attendance session? Students will no longer be able to submit QR attendance. Existing attendance records will be preserved.",
    );

    if (!confirmed) return;

    try {
      setClosingSession(true);
      setError("");
      setMessage("");

      const response = await axios.put(
        `${API_URL}/teacher/attendance-sessions/${activeSession.sessionId}/close`,
        {},
        { headers: getHeaders() },
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to close attendance session.",
        );
      }

      setActiveSession(null);
      setSelectedSession("");
      setSelectedTimetableId("");
      setSessionInfo(null);
      setStudents([]);
      setLocked(false);
      setMessage("Attendance session closed successfully.");

      await loadSessions();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to close attendance session.",
      );
    } finally {
      setClosingSession(false);
    }
  };

  // Select a timetable class and create/retrieve its attendance session.
  const handleClassSelection = async (timetableId) => {
    if (activeSession) {
      setError(
        "Close your existing attendance session before starting another.",
      );
      return;
    }
    setSelectedTimetableId(timetableId);
    setSelectedSession("");
    setStudents([]);
    setSessionInfo(null);
    setLocked(false);
    setError("");
    setMessage("");

    if (!timetableId) return;

    const selectedClass = classes.find(
      (item) => String(item.timetableId) === String(timetableId),
    );

    if (!selectedClass) {
      setError(
        "Selected timetable class was not found. Refresh and try again.",
      );
      setSelectedTimetableId("");
      return;
    }

    if (!selectedClass.subjectId || !selectedClass.sectionId) {
      setError(
        "This timetable entry is missing its subject or section information.",
      );
      setSelectedTimetableId("");
      return;
    }

    try {
      setStartingSession(true);

      const response = await axios.post(
        `${API_URL}/teacher/attendance-sessions`,
        {
          timetableId: selectedClass.timetableId,
          subjectId: selectedClass.subjectId,
          sectionId: selectedClass.sectionId,
          durationMinutes: 120,
        },
        { headers: getHeaders() },
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to start attendance.",
        );
      }

      const session =
        response.data.session || response.data.data || response.data;

      const sessionId = session.sessionId || response.data.sessionId;

      if (!sessionId) {
        throw new Error("The server did not return an attendance session ID.");
      }

      setSelectedSession(sessionId);
      setActiveSession({
        ...session,
        sessionId,
        timetableId: selectedClass.timetableId,
        subjectId: selectedClass.subjectId,
        subjectName: selectedClass.subjectName,
        sectionId: selectedClass.sectionId,
        sectionName: selectedClass.sectionName,
        status: session.status || "active",
      });
      setMessage("Attendance session started successfully.");
    } catch (err) {
      console.error(
        "Create attendance session error:",
        err.response?.data || err,
      );
      setSelectedTimetableId("");
      setError(
        err.response?.data?.message ||
          (err.response?.status === 409
            ? "You already have another active attendance session. Close it below before starting this class."
            : err.message) ||
          "Unable to start attendance session.",
      );

      if (err.response?.status === 409) {
        await loadActiveSession();
      }
    } finally {
      setStartingSession(false);
    }
  };

  // =====================================================
  // LOAD ATTENDANCE
  // =====================================================

  const loadAttendance = useCallback(async (sessionId, showLoader = true) => {
    if (!sessionId) {
      setStudents([]);
      setSessionInfo(null);
      setLocked(false);
      return;
    }

    try {
      if (showLoader) {
        setLoadingStudents(true);
      }

      const response = await axios.get(
        `${API_URL}/teacher/manual-attendance/${sessionId}`,
        {
          headers: getHeaders(),
        },
      );

      if (response.data.success) {
        const attendanceStudents = (response.data.students || []).map(
          (student) => ({
            ...student,
            status: student.status || "absent",
          }),
        );

        setStudents(attendanceStudents);

        const session = response.data.session || null;

        setSessionInfo(session);

        setLocked(session?.attendanceLocked === true);
      }
    } catch (err) {
      if (showLoader) {
        setError(err.response?.data?.message || "Unable to load attendance.");

        setStudents([]);
        setSessionInfo(null);
        setLocked(false);
      }
    } finally {
      if (showLoader) {
        setLoadingStudents(false);
      }
    }
  }, []);

  // =====================================================
  // INITIAL LOAD
  // =====================================================

  useEffect(() => {
    const initializeAttendance = async () => {
      await Promise.all([loadSessions(), loadActiveSession()]);
    };

    initializeAttendance();
  }, [loadSessions, loadActiveSession]);

  useEffect(() => {
    setStudents([]);
    setSessionInfo(null);
    setLocked(false);

    setSearch("");
    setStatusFilter("all");

    setError("");
    setMessage("");

    if (selectedSession) {
      loadAttendance(selectedSession);
    }
  }, [selectedSession, loadAttendance]);

  // =====================================================
  // AUTOMATIC QR ATTENDANCE REFRESH
  // =====================================================

  useEffect(() => {
    if (!selectedSession || attendanceMode !== "qr") {
      return;
    }

    const interval = setInterval(() => {
      loadAttendance(selectedSession, false);
    }, 5000);

    return () => clearInterval(interval);
  }, [selectedSession, attendanceMode, loadAttendance]);

  // =====================================================
  // STATISTICS
  // =====================================================

  const statistics = useMemo(() => {
    const total = students.length;

    const present = students.filter(
      (student) => student.status === "present",
    ).length;

    const absent = students.filter(
      (student) => student.status === "absent",
    ).length;

    const late = students.filter((student) => student.status === "late").length;

    const excused = students.filter(
      (student) => student.status === "excused",
    ).length;

    const unmarked = students.filter((student) => !student.status).length;

    return {
      total,
      present,
      absent,
      late,
      excused,
      unmarked,
    };
  }, [students]);

  // =====================================================
  // FILTER STUDENTS
  // =====================================================

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        student.name?.toLowerCase().includes(searchText) ||
        student.admissionNumber?.toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "all" ||
        student.status === statusFilter ||
        (statusFilter === "unmarked" && !student.status);

      return matchesSearch && matchesStatus;
    });
  }, [students, search, statusFilter]);

  // =====================================================
  // CHANGE UNMARKED STUDENT STATUS
  // =====================================================

  const changeStatus = (studentId, status) => {
    setStudents((currentStudents) =>
      currentStudents.map((student) =>
        student.studentId === studentId
          ? {
              ...student,
              status,
            }
          : student,
      ),
    );
  };

  // =====================================================
  // SAVE MANUAL ATTENDANCE
  // =====================================================

  const saveAttendance = async () => {
    if (!selectedSession) {
      setError("Please select an attendance session.");
      return;
    }

    if (attendanceDisabled) {
      setError("This attendance session is no longer editable.");
      return;
    }

    if (students.length === 0) {
      setError("No students available.");
      return;
    }

    
    // Send only records that have not already been saved.
    const newAttendance = students
      .filter((student) => !student.attendanceId)
      .map((student) => ({
        studentId: student.studentId,
        status: student.status,
      }));

    if (newAttendance.length === 0) {
      setMessage("All attendance records are already saved.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const response = await axios.post(
        `${API_URL}/teacher/manual-attendance`,
        {
          sessionId: selectedSession,
          attendance: newAttendance,
        },
        {
          headers: getHeaders(),
        },
      );

      if (response.data.success) {
        setMessage(
          `Attendance processed. Saved: ${response.data.savedCount}, Skipped: ${response.data.skippedCount}`,
        );

        await loadAttendance(selectedSession);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save attendance.");

      await loadAttendance(selectedSession);
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // UPDATE EXISTING ATTENDANCE
  // =====================================================

  const updateAttendance = async (attendanceId, status, studentId) => {
    if (!attendanceId || attendanceDisabled) {
      return;
    }

    try {
      setUpdatingStudent(studentId);
      setError("");
      setMessage("");

      await axios.put(
        `${API_URL}/teacher/manual-attendance/${attendanceId}`,
        {
          status,
        },
        {
          headers: getHeaders(),
        },
      );

      setMessage("Attendance updated successfully.");

      await loadAttendance(selectedSession, false);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update attendance.");

      await loadAttendance(selectedSession, false);
    } finally {
      setUpdatingStudent(null);
    }
  };

  // =====================================================
  // HANDLE STATUS CHANGE
  // =====================================================

  const handleStatusChange = (student, newStatus) => {
    if (attendanceDisabled) return;

    if (student.attendanceId) {
      updateAttendance(student.attendanceId, newStatus, student.studentId);
    } else {
      changeStatus(student.studentId, newStatus);
    }
  };

  // =====================================================
  // LOCK ATTENDANCE
  // =====================================================

  const lockAttendance = async () => {
    if (!selectedSession || attendanceDisabled) {
      return;
    }

    if (students.length === 0) {
      setError("No attendance records available to lock.");
      return;
    }

    if (statistics.unmarked > 0) {
      setError("Please complete attendance for every student before locking.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to lock attendance? You will not be able to edit it afterwards.",
    );

    if (!confirmed) return;

    try {
      setLocking(true);
      setError("");
      setMessage("");

      const response = await axios.post(
        `${API_URL}/teacher/manual-attendance/${selectedSession}/lock`,
        {},
        {
          headers: getHeaders(),
        },
      );

      if (response.data.success) {
        setLocked(true);

        setMessage("Attendance has been locked successfully.");

        await loadAttendance(selectedSession);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Unable to lock attendance.");
    } finally {
      setLocking(false);
    }
  };

  // =====================================================
  // RESET FILTERS
  // =====================================================

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
  };

  // =====================================================
  // MANUAL ATTENDANCE TABLE
  // =====================================================

  const renderStudentTable = () => {
    if (loadingStudents) {
      return (
        <div className="ma-loading-state">
          <div className="ma-loading-spinner"></div>

          <h3>Loading students</h3>

          <p>Fetching attendance information...</p>
        </div>
      );
    }

    if (students.length === 0) {
      return (
        <div className="ma-empty-state">
          <div className="ma-empty-icon">
            <Users size={27} />
          </div>

          <h3>No students found</h3>

          <p>There are no students available for this attendance session.</p>
        </div>
      );
    }

    if (filteredStudents.length === 0) {
      return (
        <div className="ma-empty-state">
          <div className="ma-empty-icon">
            <Search size={27} />
          </div>

          <h3>No matching students</h3>

          <p>Try changing your search or status filter.</p>

          <button
            type="button"
            className="ma-reset-button"
            onClick={resetFilters}
          >
            Clear Filters
          </button>
        </div>
      );
    }

    return (
      <div className="ma-table-container">
        <table className="ma-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Student</th>
              <th>Admission Number</th>
              <th>Attendance Status</th>
              <th>Source</th>
            </tr>
          </thead>

          <tbody>
            {filteredStudents.map((student, index) => (
              <tr key={student.studentId}>
                <td className="ma-serial">{index + 1}</td>

                <td>
                  <div className="ma-student-cell">
                    <div className="ma-student-avatar">
                      <UserRound size={19} />
                    </div>

                    <div className="ma-student-name">
                      <span>{student.name}</span>

                      <small>Student</small>
                    </div>
                  </div>
                </td>

                <td>
                  <span className="ma-admission-number">
                    {student.admissionNumber || "—"}
                  </span>
                </td>

                <td>
                  <div className="ma-status-cell">
                    <select
                      value={student.status || ""}
                      disabled={
                        attendanceDisabled ||
                        updatingStudent === student.studentId
                      }
                      onChange={(event) =>
                        handleStatusChange(student, event.target.value)
                      }
                      className={`ma-status-select ${getStatusClass(
                        student.status,
                      )}`}
                    >
                      <option value="">Select Status</option>

                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {formatStatus(status)}
                        </option>
                      ))}
                    </select>

                    {updatingStudent === student.studentId && (
                      <RefreshCw size={15} className="ma-spin ma-update-icon" />
                    )}
                  </div>
                </td>

                <td>
                  <span className="ma-source-badge">
                    {student.source
                      ? student.source.toUpperCase() === "QR"
                        ? "QR"
                        : "Manual"
                      : "Not Marked"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="ma-page">
      {/* HEADER */}

      <div className="ma-page-header">
        <div className="ma-header-content">
          <div className="ma-eyebrow">
            <ClipboardCheck size={16} />
            ATTENDANCE MANAGEMENT
          </div>

          <h1>Attendance</h1>

          <p>
            Manage manual and QR attendance for your assigned classes from one
            place.
          </p>
        </div>

        <div className="ma-header-icon">
          <ClipboardCheck size={30} />
        </div>
      </div>

      {/* ALERTS */}

      {error && (
        <div className="ma-alert ma-alert-error">
          <AlertCircle size={19} />

          <span>{error}</span>

          <button type="button" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}

      {message && (
        <div className="ma-alert ma-alert-success">
          <CheckCircle size={19} />

          <span>{message}</span>

          <button type="button" onClick={() => setMessage("")}>
            ×
          </button>
        </div>
      )}

      {/* ACTIVE ATTENDANCE SESSION */}

      {activeSession && (
        <div className="ma-active-session-card">
          <div className="ma-active-session-content">
            <div className="ma-active-session-icon">
              <Radio size={23} />
            </div>

            <div className="ma-active-session-details">
              <div className="ma-active-session-heading">
                <h2>Active Attendance Session</h2>
                <span className="ma-open-badge">
                  <span></span>
                  {isSessionExpired(activeSession)
                    ? "Expired — Close Session"
                    : "Live"}
                </span>
              </div>

              <p>
                An attendance session is already running. Close it before
                starting another class.
              </p>

              <div className="ma-active-session-meta">
                <span>
                  <strong>Subject:</strong>{" "}
                  {activeSession.subjectName || activeSession.subjectId || "—"}
                </span>
                <span>
                  <strong>Section:</strong>{" "}
                  {activeSession.sectionName || activeSession.sectionId || "—"}
                </span>
                <span>
                  <strong>Started:</strong>{" "}
                  {activeSession.startTime || activeSession.createdAt
                    ? new Date(
                        activeSession.startTime || activeSession.createdAt,
                      ).toLocaleString()
                    : "—"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="ma-close-session-button"
            onClick={closeAttendanceSession}
            disabled={closingSession}
          >
            {closingSession ? (
              <>
                <RefreshCw size={17} className="ma-spin" />
                Closing...
              </>
            ) : (
              <>
                <Lock size={17} />
                Close Attendance
              </>
            )}
          </button>
        </div>
      )}

      {/* SESSION SELECTION */}

      <div className="ma-session-card">
        <div className="ma-session-heading">
          <div className="ma-session-icon">
            <CalendarDays size={21} />
          </div>

          <div>
            <h2>Select Your Class</h2>

            <p>
              Select a class from your assigned timetable to start attendance.
            </p>
          </div>
        </div>

        <div className="ma-session-select-wrapper">
          <label htmlFor="ma-session-select">Assigned Timetable Class</label>

          {loadingSessions ? (
            <div className="ma-loading-session">
              <RefreshCw size={17} className="ma-spin" />
              Loading your timetable classes...
            </div>
          ) : (
            <>
              <select
                id="ma-session-select"
                value={selectedTimetableId}
                onChange={(event) => handleClassSelection(event.target.value)}
                className="ma-session-select"
                disabled={startingSession || !!activeSession}
              >
                <option value="">Select your assigned class</option>
                {classes.map((item) => (
                  <option key={item.timetableId} value={item.timetableId}>
                    {item.subjectCode ? `${item.subjectCode} — ` : ""}
                    {item.subjectName || item.subjectId || "Subject"}
                    {" | "}
                    {item.courseName || item.courseId || ""}
                    {" | "}
                    {item.sectionName || item.sectionId || ""}
                    {" | "}
                    {item.day || ""}
                    {item.startTime ? ` ${item.startTime}` : ""}
                  </option>
                ))}
              </select>

              {startingSession && (
                <div className="ma-loading-session">
                  <RefreshCw size={16} className="ma-spin" />
                  Starting attendance session...
                </div>
              )}

              {!startingSession && classes.length === 0 && (
                <div className="ma-empty-state">
                  <h3>No assigned classes found</h3>
                  <p>
                    Your published timetable classes could not be found. Ask the
                    administrator to verify your teacher assignment and
                    timetable publication.
                  </p>
                  <button
                    type="button"
                    className="ma-reset-button"
                    onClick={loadSessions}
                  >
                    <RefreshCw size={16} /> Refresh Classes
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ATTENDANCE CONTENT */}

      {selectedSession && (
        <>
          {/* SESSION STATUS */}

          {sessionInfo && (
            <div className="ma-session-status">
              {locked ? (
                <div className="ma-locked-badge">
                  <Lock size={15} />
                  Attendance Locked
                </div>
              ) : sessionInactive ? (
                <div className="ma-locked-badge">
                  <AlertCircle size={15} />
                  Session Expired or Inactive
                </div>
              ) : (
                <div className="ma-open-badge">
                  <span></span>
                  Session Active
                </div>
              )}
            </div>
          )}

          {/* METHOD SELECTOR */}

          <div className="ma-method-selector">
            <div className="ma-method-heading">
              <h2>Choose Attendance Method</h2>

              <p>Select how you want to record attendance for this session.</p>
            </div>

            <div className="ma-method-options">
              {/* MANUAL */}

              <button
                type="button"
                className={`ma-method-card ${
                  attendanceMode === "manual" ? "active" : ""
                }`}
                onClick={() => setAttendanceMode("manual")}
                aria-pressed={attendanceMode === "manual"}
              >
                <div className="ma-method-icon">
                  <ClipboardCheck size={23} />
                </div>

                <div className="ma-method-copy">
                  <h3>Manual Attendance</h3>

                  <p>Mark each student's attendance from the class list.</p>
                </div>

                {attendanceMode === "manual" && (
                  <CheckCircle2 className="ma-method-check" size={20} />
                )}
              </button>

              {/* QR */}

              <button
                type="button"
                className={`ma-method-card ${
                  attendanceMode === "qr" ? "active" : ""
                }`}
                onClick={() => setAttendanceMode("qr")}
                aria-pressed={attendanceMode === "qr"}
              >
                <div className="ma-method-icon">
                  <QrCode size={23} />
                </div>

                <div className="ma-method-copy">
                  <h3>QR Attendance</h3>

                  <p>Generate a QR code for students to scan inside Acadlyx.</p>
                </div>

                {attendanceMode === "qr" && (
                  <CheckCircle2 className="ma-method-check" size={20} />
                )}
              </button>
            </div>
          </div>

          {/* STATISTICS */}

          <div className="ma-stats-grid">
            <div className="ma-stat-card ma-stat-total">
              <div className="ma-stat-top">
                <span className="ma-stat-label">Total Students</span>

                <div className="ma-stat-icon">
                  <Users size={19} />
                </div>
              </div>

              <h3>{statistics.total}</h3>

              <p>Students in this class</p>
            </div>

            <div className="ma-stat-card ma-stat-present">
              <div className="ma-stat-top">
                <span className="ma-stat-label">Present</span>

                <div className="ma-stat-icon">
                  <CheckCircle2 size={19} />
                </div>
              </div>

              <h3>{statistics.present}</h3>

              <p>
                {statistics.total > 0
                  ? Math.round((statistics.present / statistics.total) * 100)
                  : 0}
                % attendance
              </p>
            </div>

            <div className="ma-stat-card ma-stat-absent">
              <div className="ma-stat-top">
                <span className="ma-stat-label">Absent</span>

                <div className="ma-stat-icon">
                  <XCircle size={19} />
                </div>
              </div>

              <h3>{statistics.absent}</h3>

              <p>Students absent</p>
            </div>

            <div className="ma-stat-card ma-stat-pending">
              <div className="ma-stat-top">
                <span className="ma-stat-label">Unmarked</span>

                <div className="ma-stat-icon">
                  <Clock size={19} />
                </div>
              </div>

              <h3>{statistics.unmarked}</h3>

              <p>Pending attendance</p>
            </div>
          </div>

          {/* QR MODE */}

          {attendanceMode === "qr" && (
            <div className="ma-qr-section">
              <div className="ma-attendance-card">
                <div className="ma-attendance-header">
                  <div className="ma-attendance-title">
                    <div className="ma-attendance-title-icon">
                      <QrCode size={21} />
                    </div>

                    <div>
                      <h2>QR Code Attendance</h2>

                      <p>
                        Students can scan this code from their Acadlyx student
                        portal.
                      </p>
                    </div>
                  </div>

                  <div className="ma-open-badge">
                    <Radio size={15} />
                    Live Attendance
                  </div>
                </div>

                <div className="ma-qr-display-wrapper">
                  {attendanceDisabled ? (
                    <div className="ma-empty-state">
                      <Lock size={30} />

                      <h3>QR Attendance Unavailable</h3>

                      <p>
                        This attendance session is locked, expired or inactive.
                      </p>
                    </div>
                  ) : (
                    <QRCodeDisplay sessionId={selectedSession} />
                  )}
                </div>
              </div>

              <div className="ma-security-note">
                <div className="ma-security-icon">
                  <ShieldCheck size={20} />
                </div>

                <div>
                  <strong>QR Attendance Security</strong>

                  <p>
                    Only authenticated students belonging to the selected class
                    can submit attendance. The student portal records attendance
                    directly in Acadlyx.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STUDENT ATTENDANCE */}

          <div className="ma-attendance-card">
            <div className="ma-attendance-header">
              <div className="ma-attendance-title">
                <div className="ma-attendance-title-icon">
                  <Users size={21} />
                </div>

                <div>
                  <h2>
                    {attendanceMode === "qr"
                      ? "Live Student Attendance"
                      : "Student Attendance"}
                  </h2>

                  <p>
                    Attendance from both manual and QR methods is displayed
                    here.
                  </p>
                </div>
              </div>

              <div className="ma-header-actions">
                {attendanceDisabled ? (
                  <div className="ma-locked-badge">
                    <Lock size={15} />
                    Editing Disabled
                  </div>
                ) : (
                  <div className="ma-open-badge">
                    <span></span>
                    Editing Enabled
                  </div>
                )}
              </div>
            </div>

            {/* TOOLBAR */}

            <div className="ma-toolbar">
              <div className="ma-search-wrapper">
                <Search size={18} />

                <input
                  type="text"
                  placeholder="Search student name or admission number..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />

                {search && (
                  <button
                    type="button"
                    className="ma-clear-search"
                    onClick={() => setSearch("")}
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="ma-filter-wrapper">
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  className="ma-status-filter"
                >
                  <option value="all">All Students</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                  <option value="excused">Excused</option>
                  <option value="unmarked">Unmarked</option>
                </select>
              </div>

              <button
                type="button"
                className="ma-reset-button"
                onClick={() => loadAttendance(selectedSession)}
                disabled={loadingStudents}
              >
                <RefreshCw
                  size={16}
                  className={loadingStudents ? "ma-spin" : ""}
                />
                Refresh
              </button>
            </div>

            {/* STUDENT TABLE */}

            {renderStudentTable()}

            {/* FOOTER */}

            {!loadingStudents && students.length > 0 && (
              <div className="ma-table-footer">
                <div className="ma-table-footer-info">
                  Showing <strong>{filteredStudents.length}</strong> of{" "}
                  <strong>{students.length}</strong> students
                </div>

                <div className="ma-footer-actions">
                  {/* SAVE MANUAL ATTENDANCE */}

                  {attendanceMode === "manual" && !attendanceDisabled && (
                    <button
                      type="button"
                      className="ma-save-button"
                      onClick={saveAttendance}
                      disabled={
                        saving || loadingStudents || students.length === 0
                      }
                    >
                      {saving ? (
                        <>
                          <RefreshCw size={17} className="ma-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save size={17} />
                          Save Attendance
                        </>
                      )}
                    </button>
                  )}

                  {/* LOCK ATTENDANCE */}

                  {!attendanceDisabled && (
                    <button
                      type="button"
                      className="ma-lock-button"
                      onClick={lockAttendance}
                      disabled={
                        saving ||
                        locking ||
                        students.length === 0 ||
                        statistics.unmarked > 0
                      }
                    >
                      {locking ? (
                        <>
                          <RefreshCw size={17} className="ma-spin" />
                          Locking...
                        </>
                      ) : (
                        <>
                          <Lock size={17} />
                          Lock Attendance
                        </>
                      )}
                    </button>
                  )}

                  {locked && (
                    <div className="ma-finalized-message">
                      <ShieldCheck size={18} />
                      Attendance finalized and secured
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* SECURITY INFORMATION */}

          <div className="ma-security-note">
            <div className="ma-security-icon">
              <ShieldCheck size={20} />
            </div>

            <div>
              <strong>Attendance Security</strong>

              <p>
                Manual and QR attendance are stored in the same attendance
                records. Once attendance is locked, further modifications and QR
                submissions are disabled.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default Attendance;
