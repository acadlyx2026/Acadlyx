import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  BookOpen,
  CalendarDays,
  CheckCircle,
  XCircle,
  Clock,
  AlertTriangle,
  Eye,
  ArrowLeft,
  GraduationCap,
  TrendingUp,
  UserRound,
  ClipboardList,
} from "lucide-react";



function StudentAttendance() {
  const [students, setStudents] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [attendance, setAttendance] = useState(null);

  const [search, setSearch] = useState("");

  const [loadingStudents, setLoadingStudents] = useState(true);
  const [loadingAttendance, setLoadingAttendance] = useState(false);

  useEffect(() => {
    /*
      Backend API:

      GET /teacher/students

      Expected response:

      [
        {
          id,
          admissionNumber,
          name,
          courseName,
          sectionName
        }
      ]

      Only students belonging to classes/sections
      assigned to the logged-in teacher should be returned.
    */

    setStudents([]);
    setLoadingStudents(false);
  }, []);

  const filteredStudents = useMemo(() => {
    const value = search.toLowerCase().trim();

    return students.filter(
      (student) =>
        student.name?.toLowerCase().includes(value) ||
        student.admissionNumber
          ?.toLowerCase()
          .includes(value) ||
        student.courseName
          ?.toLowerCase()
          .includes(value) ||
        student.sectionName
          ?.toLowerCase()
          .includes(value)
    );
  }, [students, search]);

  const handleSelectStudent = async (student) => {
    setSelectedStudent(student);
    setLoadingAttendance(true);
    setAttendance(null);

    try {
      /*
        Backend API:

        GET /teacher/students/{student_id}/attendance

        Expected response:

        {
          overallPercentage,
          totalClasses,
          present,
          absent,
          late,
          excused,
          shortage,
          subjects: [],
          history: []
        }

        Only authorized student records should be returned.
      */

    } catch (error) {
      console.error("Unable to load attendance.", error);
    } finally {
      setLoadingAttendance(false);
    }
  };

  const handleBack = () => {
    setSelectedStudent(null);
    setAttendance(null);
  };

  const getStatusClass = (status) => {
    const normalizedStatus = status?.toLowerCase();

    if (normalizedStatus === "present") return "tsa-status-present";
    if (normalizedStatus === "absent") return "tsa-status-absent";
    if (normalizedStatus === "late") return "tsa-status-late";
    if (normalizedStatus === "excused") return "tsa-status-excused";

    return "tsa-status-default";
  };

  const getAttendanceColor = (percentage) => {
    if (percentage >= 75) return "tsa-percentage-good";
    if (percentage >= 60) return "tsa-percentage-warning";

    return "tsa-percentage-danger";
  };

  return (
    <div className="teacher-student-attendance-page">

      {/* PAGE HEADER */}
      <div className="tsa-page-header">
        <div>
          <div className="tsa-eyebrow">
            STUDENT MANAGEMENT
          </div>

          <h1>Student Attendance</h1>

          <p>
            Track student attendance performance across your assigned classes.
          </p>
        </div>

        <div className="tsa-header-icon">
          <Users size={28} />
        </div>
      </div>

      {/* SEARCH PANEL */}
      <section className="tsa-search-panel">
        <div className="tsa-panel-header">
          <div className="tsa-panel-icon">
            <Search size={20} />
          </div>

          <div>
            <h2>Find a Student</h2>

            <p>
              Search students to view their attendance records.
            </p>
          </div>
        </div>

        <div className="tsa-search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search name, admission number, course, section..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="tsa-clear-search"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}
        </div>

        {!selectedStudent && !loadingStudents && (
          <div className="tsa-search-results-info">
            <Users size={15} />

            <span>
              {filteredStudents.length} students found
            </span>
          </div>
        )}
      </section>

      {/* STUDENT DIRECTORY */}
      {!selectedStudent && (
        <section className="tsa-student-directory">

          {loadingStudents ? (
            <div className="tsa-empty-panel">
              <div className="tsa-loading-spinner" />

              <h3>Loading students...</h3>

              <p>Please wait while student records load.</p>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="tsa-empty-panel">
              <div className="tsa-empty-icon">
                <Users size={35} />
              </div>

              <h2>No Students Found</h2>

              <p>
                {search
                  ? "No students match your search. Try another name or admission number."
                  : "Students assigned to your classes will appear here."}
              </p>

              {search && (
                <button
                  type="button"
                  className="tsa-reset-button"
                  onClick={() => setSearch("")}
                >
                  Clear Search
                </button>
              )}
            </div>
          ) : (
            <div className="tsa-table-panel">

              <div className="tsa-table-header">
                <div>
                  <h2>Student Directory</h2>

                  <p>
                    Select a student to view attendance details.
                  </p>
                </div>

                <div className="tsa-table-header-icon">
                  <GraduationCap size={21} />
                </div>
              </div>

              <div className="tsa-table-container">
                <table className="tsa-student-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Admission Number</th>
                      <th>Course</th>
                      <th>Section</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredStudents.map((student) => (
                      <tr key={student.id}>
                        <td>
                          <div className="tsa-student-cell">
                            <div className="tsa-student-avatar">
                              {student.name
                                ?.charAt(0)
                                ?.toUpperCase()}
                            </div>

                            <strong>{student.name}</strong>
                          </div>
                        </td>

                        <td>
                          <span className="tsa-admission-number">
                            {student.admissionNumber}
                          </span>
                        </td>

                        <td>{student.courseName}</td>

                        <td>
                          <span className="tsa-section-badge">
                            {student.sectionName}
                          </span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className="tsa-view-button"
                            onClick={() =>
                              handleSelectStudent(student)
                            }
                          >
                            <Eye size={16} />
                            View Attendance
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* SELECTED STUDENT */}
      {selectedStudent && (
        <div className="tsa-attendance-details">

          {/* BACK BUTTON */}
          <button
            type="button"
            className="tsa-back-button"
            onClick={handleBack}
          >
            <ArrowLeft size={17} />
            Back to Students
          </button>

          {/* STUDENT PROFILE */}
          <section className="tsa-student-profile-panel">
            <div className="tsa-profile-avatar">
              {selectedStudent.name
                ?.charAt(0)
                ?.toUpperCase()}
            </div>

            <div className="tsa-profile-information">
              <div className="tsa-profile-name-row">
                <h2>{selectedStudent.name}</h2>

                <span className="tsa-student-tag">
                  Student
                </span>
              </div>

              <p>
                Admission No: {selectedStudent.admissionNumber}
              </p>

              <div className="tsa-profile-meta">
                <span>
                  <GraduationCap size={15} />
                  {selectedStudent.courseName}
                </span>

                <span>
                  <Users size={15} />
                  Section {selectedStudent.sectionName}
                </span>
              </div>
            </div>
          </section>

          {/* LOADING */}
          {loadingAttendance && (
            <div className="tsa-empty-panel tsa-attendance-loading">
              <div className="tsa-loading-spinner" />

              <h3>Loading Attendance</h3>

              <p>
                Fetching attendance records for this student.
              </p>
            </div>
          )}

          {/* ATTENDANCE DATA */}
          {!loadingAttendance && attendance && (
            <>
              {/* SUMMARY STATS */}
              <div className="tsa-stats-grid">
                <div className="tsa-stat-card tsa-stat-total">
                  <div className="tsa-stat-icon">
                    <CalendarDays size={21} />
                  </div>

                  <div>
                    <span>Total Classes</span>

                    <strong>
                      {attendance.totalClasses ?? 0}
                    </strong>
                  </div>
                </div>

                <div className="tsa-stat-card tsa-stat-present">
                  <div className="tsa-stat-icon">
                    <CheckCircle size={21} />
                  </div>

                  <div>
                    <span>Present</span>

                    <strong>
                      {attendance.present ?? 0}
                    </strong>
                  </div>
                </div>

                <div className="tsa-stat-card tsa-stat-absent">
                  <div className="tsa-stat-icon">
                    <XCircle size={21} />
                  </div>

                  <div>
                    <span>Absent</span>

                    <strong>
                      {attendance.absent ?? 0}
                    </strong>
                  </div>
                </div>

                <div className="tsa-stat-card tsa-stat-late">
                  <div className="tsa-stat-icon">
                    <Clock size={21} />
                  </div>

                  <div>
                    <span>Late</span>

                    <strong>
                      {attendance.late ?? 0}
                    </strong>
                  </div>
                </div>
              </div>

              {/* OVERALL ATTENDANCE */}
              <section className="tsa-data-panel">
                <div className="tsa-data-panel-header">
                  <div>
                    <h2>Overall Attendance</h2>

                    <p>
                      Attendance performance across all subjects.
                    </p>
                  </div>

                  <div
                    className={`tsa-percentage-display ${getAttendanceColor(
                      attendance.overallPercentage ?? 0
                    )}`}
                  >
                    {attendance.overallPercentage ?? 0}%
                  </div>
                </div>

                <div className="tsa-progress-container">
                  <div
                    className={`tsa-progress-bar ${getAttendanceColor(
                      attendance.overallPercentage ?? 0
                    )}`}
                    style={{
                      width: `${Math.min(
                        Math.max(attendance.overallPercentage ?? 0, 0),
                        100
                      )}%`,
                    }}
                  />
                </div>

                {attendance.shortage && (
                  <div className="tsa-shortage-alert">
                    <AlertTriangle size={18} />

                    <span>
                      This student is below the required attendance threshold.
                    </span>
                  </div>
                )}
              </section>

              {/* SUBJECT-WISE ATTENDANCE */}
              <section className="tsa-data-panel">
                <div className="tsa-data-panel-header">
                  <div>
                    <h2>Subject-wise Attendance</h2>

                    <p>
                      Attendance statistics for each subject.
                    </p>
                  </div>

                  <BookOpen size={22} className="tsa-section-icon" />
                </div>

                {!attendance.subjects?.length ? (
                  <div className="tsa-inline-empty">
                    No subject attendance records available.
                  </div>
                ) : (
                  <div className="tsa-table-container">
                    <table className="tsa-data-table">
                      <thead>
                        <tr>
                          <th>Subject</th>
                          <th>Total</th>
                          <th>Present</th>
                          <th>Absent</th>
                          <th>Late</th>
                          <th>Excused</th>
                          <th>Attendance</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {attendance.subjects.map((subject) => (
                          <tr key={subject.subjectId}>
                            <td>
                              <div className="tsa-subject-cell">
                                <strong>
                                  {subject.subjectName}
                                </strong>

                                <span>
                                  {subject.subjectCode}
                                </span>
                              </div>
                            </td>

                            <td>{subject.totalClasses}</td>
                            <td>{subject.present}</td>
                            <td>{subject.absent}</td>
                            <td>{subject.late}</td>
                            <td>{subject.excused}</td>

                            <td>
                              <strong
                                className={getAttendanceColor(
                                  subject.percentage ?? 0
                                )}
                              >
                                {subject.percentage ?? 0}%
                              </strong>
                            </td>

                            <td>
                              <span
                                className={
                                  subject.shortage
                                    ? "tsa-shortage-badge"
                                    : "tsa-good-badge"
                                }
                              >
                                {subject.shortage
                                  ? "Shortage"
                                  : "Good"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* ATTENDANCE HISTORY */}
              <section className="tsa-data-panel">
                <div className="tsa-data-panel-header">
                  <div>
                    <h2>Attendance History</h2>

                    <p>
                      Recent attendance records for this student.
                    </p>
                  </div>

                  <ClipboardList
                    size={22}
                    className="tsa-section-icon"
                  />
                </div>

                {!attendance.history?.length ? (
                  <div className="tsa-inline-empty">
                    No attendance history available.
                  </div>
                ) : (
                  <div className="tsa-table-container">
                    <table className="tsa-data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Subject</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {attendance.history.map((record, index) => (
                          <tr key={record.id ?? index}>
                            <td>{record.date}</td>

                            <td>{record.subjectName}</td>

                            <td>
                              <span
                                className={`tsa-status-badge ${getStatusClass(
                                  record.status
                                )}`}
                              >
                                {record.status}
                              </span>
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
      )}
    </div>
  );
}

export default StudentAttendance;