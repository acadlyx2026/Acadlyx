import { useEffect, useState } from "react";
import {
  Search,
  Download,
  Eye,
  AlertTriangle,
} from "lucide-react";
import axios from "axios";

function Shortage() {
  const [shortageStudents, setShortageStudents] = useState([]);

  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");

  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000";

  const getToken = () => {
    return localStorage.getItem("token");
  };

  const getHeaders = () => ({
    Authorization: `Bearer ${getToken()}`,
  });

  // =========================
  // FETCH SHORTAGE DATA
  // =========================
  const fetchShortage = async () => {
    try {
      setLoading(true);

      const response = await axios.get(
        `${API_URL}/reports/shortage`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setShortageStudents(
          response.data.data || response.data.shortage || []
        );
      } else {
        setShortageStudents([]);
      }
    } catch (error) {
      console.error(
        "Failed to fetch shortage report:",
        error
      );

      setShortageStudents([]);
    } finally {
      setLoading(false);
    }
  };

  // =========================
  // FETCH SECTIONS
  // =========================
  const fetchSections = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/sections`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setSections(response.data.data || []);
      }
    } catch (error) {
      console.error(
        "Failed to fetch sections:",
        error
      );
    }
  };

  // =========================
  // FETCH SUBJECTS
  // =========================
  const fetchSubjects = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/subjects`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setSubjects(response.data.data || []);
      }
    } catch (error) {
      console.error(
        "Failed to fetch subjects:",
        error
      );
    }
  };

  useEffect(() => {
    fetchShortage();
    fetchSections();
    fetchSubjects();
  }, []);

  // =========================
  // FILTER
  // =========================
  const filteredStudents = shortageStudents.filter(
    (student) => {
      const searchValue = search
        .trim()
        .toLowerCase();

      const matchesSearch =
        !searchValue ||
        student.studentName
          ?.toLowerCase()
          .includes(searchValue) ||
        student.admissionNumber
          ?.toLowerCase()
          .includes(searchValue) ||
        student.subjectName
          ?.toLowerCase()
          .includes(searchValue);

      const matchesSection =
        !sectionFilter ||
        String(student.sectionId) ===
          String(sectionFilter);

      const matchesSubject =
        !subjectFilter ||
        String(student.subjectId) ===
          String(subjectFilter);

      return (
        matchesSearch &&
        matchesSection &&
        matchesSubject
      );
    }
  );

  // =========================
  // EXPORT REPORT
  // =========================
  const handleExport = async () => {
    try {
      setExporting(true);

      const params = new URLSearchParams();

      if (sectionFilter) {
        params.append(
          "sectionId",
          sectionFilter
        );
      }

      if (subjectFilter) {
        params.append(
          "subjectId",
          subjectFilter
        );
      }

      const response = await axios.get(
        `${API_URL}/reports/shortage/export?${params.toString()}`,
        {
          headers: getHeaders(),
          responseType: "blob",
        }
      );

      const blob = new Blob(
        [response.data],
        {
          type:
            response.headers["content-type"] ||
            "application/octet-stream",
        }
      );

      const url =
        window.URL.createObjectURL(blob);

      const link =
        document.createElement("a");

      link.href = url;
      link.download =
        "attendance-shortage-report.xlsx";

      document.body.appendChild(link);
      link.click();

      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error(
        "Failed to export shortage report:",
        error
      );
    } finally {
      setExporting(false);
    }
  };

  // =========================
  // VIEW DETAILS
  // =========================
  const handleViewDetails = (student) => {
    setSelectedStudent(student);
  };

  // =========================
  // CLOSE DETAILS
  // =========================
  const closeDetails = () => {
    setSelectedStudent(null);
  };

  return (
    <div className="management-page">

      {/* =========================
          HEADER
      ========================= */}
      <div className="page-header">

        <div>
          <h1>Attendance Shortage</h1>

          <p>
            Monitor students below the required
            attendance percentage
          </p>
        </div>

        <button
          className="primary-btn"
          onClick={handleExport}
          disabled={exporting}
        >
          <Download size={18} />

          {exporting
            ? "Exporting..."
            : "Export Report"}
        </button>

      </div>

      {/* =========================
          SUMMARY
      ========================= */}
      <div className="stats-grid">

        <div className="stat-card">

          <div className="stat-icon">
            <AlertTriangle size={22} />
          </div>

          <div>
            <span>
              Shortage Students
            </span>

            <strong>
              {shortageStudents.length}
            </strong>
          </div>

        </div>

      </div>

      {/* =========================
          FILTERS
      ========================= */}
      <div className="filter-card">

        <div className="search-box">

          <Search size={18} />

          <input
            type="text"
            placeholder="Search student, admission number or subject..."
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />

        </div>

        <select
          value={sectionFilter}
          onChange={(e) =>
            setSectionFilter(e.target.value)
          }
        >
          <option value="">
            All Sections
          </option>

          {sections.map((section) => (
            <option
              key={section.sectionId}
              value={section.sectionId}
            >
              {section.name}
            </option>
          ))}
        </select>

        <select
          value={subjectFilter}
          onChange={(e) =>
            setSubjectFilter(e.target.value)
          }
        >
          <option value="">
            All Subjects
          </option>

          {subjects.map((subject) => (
            <option
              key={subject.subjectId}
              value={subject.subjectId}
            >
              {subject.name}
            </option>
          ))}
        </select>

      </div>

      {/* =========================
          TABLE
      ========================= */}
      <div className="table-card">

        <div className="table-wrapper">

          <table>

            <thead>
              <tr>
                <th>Student</th>
                <th>Admission No.</th>
                <th>Subject</th>
                <th>Section</th>
                <th>Total Classes</th>
                <th>Present</th>
                <th>Attendance %</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan="9"
                    className="empty-state"
                  >
                    Loading shortage records...
                  </td>
                </tr>

              ) : filteredStudents.length === 0 ? (

                <tr>
                  <td
                    colSpan="9"
                    className="empty-state"
                  >
                    No shortage records found.
                  </td>
                </tr>

              ) : (

                filteredStudents.map(
                  (student) => (

                    <tr
                      key={
                        student.attendanceId ||
                        `${student.studentId}-${student.subjectId}`
                      }
                    >

                      <td>
                        <strong>
                          {student.studentName ||
                            "—"}
                        </strong>
                      </td>

                      <td>
                        {student.admissionNumber ||
                          "—"}
                      </td>

                      <td>
                        {student.subjectName ||
                          "—"}
                      </td>

                      <td>
                        {student.sectionName ||
                          "—"}
                      </td>

                      <td>
                        {student.totalClasses ??
                          "—"}
                      </td>

                      <td>
                        {student.presentClasses ??
                          "—"}
                      </td>

                      <td>
                        <strong>
                          {student.attendancePercentage !=
                          null
                            ? `${Number(
                                student.attendancePercentage
                              ).toFixed(2)}%`
                            : "—"}
                        </strong>
                      </td>

                      <td>
                        <span className="status-badge inactive">
                          Shortage
                        </span>
                      </td>

                      <td>

                        <button
                          className="icon-btn"
                          title="View Details"
                          onClick={() =>
                            handleViewDetails(
                              student
                            )
                          }
                        >
                          <Eye size={17} />
                        </button>

                      </td>

                    </tr>

                  )
                )

              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* =========================
          DETAILS MODAL
      ========================= */}
      {selectedStudent && (

        <div
          className="modal-overlay"
          onClick={closeDetails}
        >

          <div
            className="modal-card"
            onClick={(e) =>
              e.stopPropagation()
            }
          >

            <div className="modal-header">

              <div>
                <h2>
                  Attendance Details
                </h2>

                <p>
                  {selectedStudent.studentName ||
                    "Student"}
                </p>
              </div>

              <button
                className="icon-btn"
                onClick={closeDetails}
                title="Close"
              >
                ×
              </button>

            </div>

            <div className="details-grid">

              <div>
                <span>
                  Student
                </span>

                <strong>
                  {selectedStudent.studentName ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Admission Number
                </span>

                <strong>
                  {selectedStudent.admissionNumber ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Subject
                </span>

                <strong>
                  {selectedStudent.subjectName ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Section
                </span>

                <strong>
                  {selectedStudent.sectionName ||
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Total Classes
                </span>

                <strong>
                  {selectedStudent.totalClasses ??
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Present Classes
                </span>

                <strong>
                  {selectedStudent.presentClasses ??
                    "—"}
                </strong>
              </div>

              <div>
                <span>
                  Attendance Percentage
                </span>

                <strong>
                  {selectedStudent.attendancePercentage !=
                  null
                    ? `${Number(
                        selectedStudent.attendancePercentage
                      ).toFixed(2)}%`
                    : "—"}
                </strong>
              </div>

              <div>
                <span>
                  Required Percentage
                </span>

                <strong>
                  {selectedStudent.requiredPercentage !=
                  null
                    ? `${selectedStudent.requiredPercentage}%`
                    : "75%"}
                </strong>
              </div>

            </div>

            <div className="modal-actions">

              <button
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

export default Shortage;