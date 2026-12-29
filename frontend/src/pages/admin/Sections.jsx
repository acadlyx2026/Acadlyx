import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import axios from "axios";

function Sections() {
  const [sections, setSections] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [search, setSearch] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);

  const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000";

  const getToken = () => {
    return localStorage.getItem("token");
  };

  const getHeaders = () => ({
    Authorization: `Bearer ${getToken()}`,
  });

  // =========================================================
  // FETCH SECTIONS
  // =========================================================

  const fetchSections = async () => {
    try {
      setLoading(true);

      const response = await axios.get(
        `${API_URL}/admin/sections`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setSections(response.data.data || []);
      } else {
        setSections([]);
      }
    } catch (error) {
      console.error(
        "Failed to fetch sections:",
        error
      );

      setSections([]);
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // FETCH COURSES
  // =========================================================

  const fetchCourses = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/courses`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setCourses(response.data.data || []);
      }
    } catch (error) {
      console.error(
        "Failed to fetch courses:",
        error
      );

      setCourses([]);
    }
  };

  // =========================================================
  // FETCH ACADEMIC YEARS
  // =========================================================

  const fetchAcademicYears = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/academic-years`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setAcademicYears(
          response.data.data || []
        );
      }
    } catch (error) {
      console.error(
        "Failed to fetch academic years:",
        error
      );

      setAcademicYears([]);
    }
  };

  // =========================================================
  // FETCH SEMESTERS
  // =========================================================

  const fetchSemesters = async () => {
    try {
      const response = await axios.get(
        `${API_URL}/admin/semesters`,
        {
          headers: getHeaders(),
        }
      );

      if (response.data?.success) {
        setSemesters(
          response.data.data || []
        );
      }
    } catch (error) {
      console.error(
        "Failed to fetch semesters:",
        error
      );

      setSemesters([]);
    }
  };

  // =========================================================
  // INITIAL LOAD
  // =========================================================

  useEffect(() => {
    fetchSections();
    fetchCourses();
    fetchAcademicYears();
    fetchSemesters();
  }, []);

  // =========================================================
  // FILTER SECTIONS
  // =========================================================

  const filteredSections = sections.filter(
    (section) => {
      const searchValue = search
        .trim()
        .toLowerCase();

      const matchesSearch =
        !searchValue ||
        section.name
          ?.toLowerCase()
          .includes(searchValue) ||
        section.code
          ?.toLowerCase()
          .includes(searchValue);

      const matchesCourse =
        !courseFilter ||
        String(section.courseId) ===
          String(courseFilter);

      const matchesAcademicYear =
        !academicYearFilter ||
        String(section.academicYearId) ===
          String(academicYearFilter);

      const matchesSemester =
        !semesterFilter ||
        String(section.semesterId) ===
          String(semesterFilter);

      const matchesStatus =
        !statusFilter ||
        section.status === statusFilter;

      return (
        matchesSearch &&
        matchesCourse &&
        matchesAcademicYear &&
        matchesSemester &&
        matchesStatus
      );
    }
  );

  // =========================================================
  // LOOKUP HELPERS
  // =========================================================

  const getCourseName = (courseId) => {
    const course = courses.find(
      (item) =>
        String(item.courseId) ===
        String(courseId)
    );

    return course?.name || "—";
  };

  const getAcademicYearName = (
    academicYearId
  ) => {
    const year = academicYears.find(
      (item) =>
        String(item.academicYearId) ===
        String(academicYearId)
    );

    return (
      year?.name ||
      year?.year ||
      "—"
    );
  };

  const getSemesterName = (semesterId) => {
    const semester = semesters.find(
      (item) =>
        String(item.semesterId) ===
        String(semesterId)
    );

    return semester?.name || "—";
  };

  // =========================================================
  // RENDER
  // =========================================================

  return (
    <div className="management-page">

      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="page-header">

        <div>
          <h1>Sections</h1>

          <p>
            View and monitor class sections
          </p>
        </div>

      </div>

      {/* =====================================================
          SUMMARY
      ===================================================== */}

      <div className="stats-grid">

        <div className="stat-card">

          <div className="stat-icon">
            <span>§</span>
          </div>

          <div>
            <span>Total Sections</span>

            <strong>
              {sections.length}
            </strong>
          </div>

        </div>

        <div className="stat-card">

          <div className="stat-icon">
            <span>✓</span>
          </div>

          <div>
            <span>Active Sections</span>

            <strong>
              {
                sections.filter(
                  (section) =>
                    section.status ===
                    "active"
                ).length
              }
            </strong>
          </div>

        </div>

        <div className="stat-card">

          <div className="stat-icon">
            <span>×</span>
          </div>

          <div>
            <span>Inactive Sections</span>

            <strong>
              {
                sections.filter(
                  (section) =>
                    section.status ===
                    "inactive"
                ).length
              }
            </strong>
          </div>

        </div>

      </div>

      {/* =====================================================
          FILTERS
      ===================================================== */}

      <div className="filter-card">

        <div className="search-box">

          <Search size={18} />

          <input
            type="text"
            placeholder="Search by section name or code..."
            value={search}
            onChange={(e) =>
              setSearch(e.target.value)
            }
          />

        </div>

        <select
          value={courseFilter}
          onChange={(e) =>
            setCourseFilter(e.target.value)
          }
        >
          <option value="">
            All Courses
          </option>

          {courses.map((course) => (
            <option
              key={course.courseId}
              value={course.courseId}
            >
              {course.name}
            </option>
          ))}
        </select>

        <select
          value={academicYearFilter}
          onChange={(e) =>
            setAcademicYearFilter(
              e.target.value
            )
          }
        >
          <option value="">
            All Academic Years
          </option>

          {academicYears.map((year) => (
            <option
              key={year.academicYearId}
              value={year.academicYearId}
            >
              {year.name || year.year}
            </option>
          ))}
        </select>

        <select
          value={semesterFilter}
          onChange={(e) =>
            setSemesterFilter(e.target.value)
          }
        >
          <option value="">
            All Semesters
          </option>

          {semesters.map((semester) => (
            <option
              key={semester.semesterId}
              value={semester.semesterId}
            >
              {semester.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value)
          }
        >
          <option value="">
            All Status
          </option>

          <option value="active">
            Active
          </option>

          <option value="inactive">
            Inactive
          </option>
        </select>

      </div>

      {/* =====================================================
          TABLE
      ===================================================== */}

      <div className="table-card">

        <div className="table-wrapper">

          <table>

            <thead>
              <tr>
                <th>Code</th>
                <th>Section Name</th>
                <th>Course</th>
                <th>Academic Year</th>
                <th>Semester</th>
                <th>Capacity</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan="7"
                    className="empty-state"
                  >
                    Loading sections...
                  </td>
                </tr>

              ) : filteredSections.length ===
                0 ? (

                <tr>
                  <td
                    colSpan="7"
                    className="empty-state"
                  >
                    No sections found.
                  </td>
                </tr>

              ) : (

                filteredSections.map(
                  (section) => (

                    <tr
                      key={
                        section.sectionId
                      }
                    >

                      <td>
                        <strong>
                          {section.code ||
                            "—"}
                        </strong>
                      </td>

                      <td>
                        {section.name ||
                          "—"}
                      </td>

                      <td>
                        {getCourseName(
                          section.courseId
                        )}
                      </td>

                      <td>
                        {getAcademicYearName(
                          section.academicYearId
                        )}
                      </td>

                      <td>
                        {getSemesterName(
                          section.semesterId
                        )}
                      </td>

                      <td>
                        {section.capacity ??
                          "—"}
                      </td>

                      <td>

                        <span
                          className={`status-badge ${
                            section.status ===
                            "active"
                              ? "active"
                              : "inactive"
                          }`}
                        >
                          {section.status ===
                          "active"
                            ? "Active"
                            : "Inactive"}
                        </span>

                      </td>

                    </tr>

                  )
                )

              )}

            </tbody>

          </table>

        </div>

      </div>

    </div>
  );
}

export default Sections;