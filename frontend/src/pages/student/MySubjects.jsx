import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  GraduationCap,
  Building2,
  CalendarDays,
  User,
  Search,
  Layers,
  Award,
} from "lucide-react";



const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000";

function MySubjects() {
  const [subjects, setSubjects] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // =====================================================
  // LOAD STUDENT SUBJECTS
  // =====================================================

  const loadSubjects = async () => {
    setLoading(true);
    setError("");

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Authentication required. Please log in again.");
      }

      const response = await fetch(
        `${API_URL}/subject-registration/my-subjects`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data.success === false) {
        throw new Error(
          data.message ||
            data.error ||
            "Unable to load your subjects."
        );
      }

      const records = Array.isArray(data.subjects)
        ? data.subjects
        : [];

      // Normalize backend registration records.
      const normalizedSubjects = records.map((subject, index) => ({
        id:
          subject.subjectId ||
          subject.registrationId ||
          index,

        registrationId: subject.registrationId,

        subjectId: subject.subjectId,

        subjectName:
          subject.subjectName ||
          subject.name ||
          "Unnamed Subject",

        subjectCode:
          subject.subjectCode ||
          subject.code ||
          "No subject code",

        // Backend stores theory/practical separately.
        type:
          subject.subjectAcademicType ||
          subject.type ||
          "theory",

        credits: Number(subject.credits || 0),

        lectureHours: subject.lectureHours || 0,
        tutorialHours: subject.tutorialHours || 0,
        practicalHours: subject.practicalHours || 0,

        courseName: subject.courseName || "",
        departmentName: subject.departmentName || "",
        semesterName: subject.semesterName || "",
        sectionName: subject.sectionName || "",
        academicYearName: subject.academicYearName || "",
        teacherName: subject.teacherName || "",

        courseId: subject.courseId || "",
        departmentId: subject.departmentId || "",
        semesterId: subject.semesterId || "",
        sectionId: subject.sectionId || "",
        academicYearId: subject.academicYearId || "",

        status: subject.registrationStatus || "registered",

        registeredAt: subject.registeredAt || "",
      }));

      setSubjects(normalizedSubjects);

    } catch (err) {
      console.error("My Subjects API Error:", err);

      setError(
        err.message || "Unable to load your academic subjects."
      );

      setSubjects([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubjects();
  }, []);

  // =====================================================
  // SEARCH
  // =====================================================

  const filteredSubjects = useMemo(() => {
    const value = search.toLowerCase().trim();

    if (!value) return subjects;

    return subjects.filter((subject) => {
      return (
        subject.subjectName.toLowerCase().includes(value) ||
        subject.subjectCode.toLowerCase().includes(value) ||
        subject.courseName.toLowerCase().includes(value) ||
        subject.departmentName.toLowerCase().includes(value) ||
        subject.teacherName.toLowerCase().includes(value) ||
        String(subject.type || "").toLowerCase().includes(value)
      );
    });
  }, [subjects, search]);

  // =====================================================
  // SUMMARY
  // =====================================================

  const totalCredits = subjects.reduce(
    (total, subject) => total + subject.credits,
    0
  );

  const activeSubjects = subjects.filter(
    (subject) =>
      subject.status.toLowerCase() === "registered" ||
      subject.status.toLowerCase() === "active"
  ).length;

  // =====================================================
  // SUBJECT CARD
  // =====================================================

  const SubjectCard = ({ subject }) => {
    const isActive =
      subject.status.toLowerCase() === "registered" ||
      subject.status.toLowerCase() === "active";

    return (
      <div className="subjects-card" key={subject.id}>

        <div className="subjects-card-top">

          <div className="subjects-card-icon">
            <BookOpen size={22} />
          </div>

          <span
            className={`subjects-status ${
              isActive ? "active" : ""
            }`}
          >
            {subject.status}
          </span>

        </div>

        <div className="subjects-card-title">

          <h2>{subject.subjectName}</h2>

          <span className="subjects-code">
            {subject.subjectCode}
          </span>

        </div>

        <div className="subjects-details">

          <div className="subjects-detail-item">
            <GraduationCap size={17} />

            <div>
              <span className="subjects-detail-label">
                Course
              </span>

              <strong>
                {subject.courseName || "—"}
              </strong>
            </div>
          </div>

          <div className="subjects-detail-item">
            <Building2 size={17} />

            <div>
              <span className="subjects-detail-label">
                Department
              </span>

              <strong>
                {subject.departmentName || "—"}
              </strong>
            </div>
          </div>

          <div className="subjects-detail-item">
            <CalendarDays size={17} />

            <div>
              <span className="subjects-detail-label">
                Semester
              </span>

              <strong>
                {subject.semesterName || "—"}
              </strong>
            </div>
          </div>

          <div className="subjects-detail-item">
            <User size={17} />

            <div>
              <span className="subjects-detail-label">
                Faculty
              </span>

              <strong>
                {subject.teacherName || "Not assigned"}
              </strong>
            </div>
          </div>

        </div>

        <div className="subjects-card-footer">

          <div className="subjects-footer-item">
            <Layers size={15} />

            <span>
              Section: {subject.sectionName || "—"}
            </span>
          </div>

          <div className="subjects-footer-item">
            <CalendarDays size={15} />

            <span>
              {subject.academicYearName || "Academic Year"}
            </span>
          </div>

        </div>

        <div className="subjects-card-meta">

          <div>
            <span>Credits</span>
            <strong>{subject.credits}</strong>
          </div>

          <div>
            <span>Subject Type</span>
            <strong>
              {subject.type}
            </strong>
          </div>

        </div>

      </div>
    );
  };

  // =====================================================
  // PAGE
  // =====================================================

  return (
    <div className="student-page student-subjects">

      {/* HEADER */}

      <div className="student-page-header subjects-header">

        <div>
          <div className="subjects-eyebrow">
            ACADEMIC OVERVIEW
          </div>

          <h1>My Subjects</h1>

          <p>
            Explore your enrolled subjects, faculty members,
            and academic information.
          </p>
        </div>

        <div className="subjects-header-icon">
          <BookOpen size={28} />
        </div>

      </div>

      {/* SUMMARY CARDS */}

      {!loading && (
        <div className="subjects-summary-grid">

          <div className="subjects-summary-card">

            <div className="subjects-summary-icon blue">
              <BookOpen size={20} />
            </div>

            <div>
              <span>Total Subjects</span>
              <h2>{subjects.length}</h2>
            </div>

          </div>

          <div className="subjects-summary-card">

            <div className="subjects-summary-icon purple">
              <Award size={20} />
            </div>

            <div>
              <span>Total Credits</span>
              <h2>{totalCredits}</h2>
            </div>

          </div>

          <div className="subjects-summary-card">

            <div className="subjects-summary-icon green">
              <GraduationCap size={20} />
            </div>

            <div>
              <span>Active Subjects</span>
              <h2>{activeSubjects}</h2>
            </div>

          </div>

        </div>
      )}

      {/* SEARCH */}

      <div className="student-card subjects-search-card">

        <div className="subjects-search-header">

          <div>
            <h3>Subject Directory</h3>

            <p>
              Search your subjects and faculty information.
            </p>
          </div>

        </div>

        <div className="student-search-box subjects-search-box">

          <Search size={18} />

          <input
            type="text"
            placeholder="Search subject, code, course, department, faculty or type..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />

          {search && (
            <button
              type="button"
              className="subjects-clear-search"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}

        </div>

      </div>

      {/* LOADING */}

      {loading && (
        <div className="student-card subjects-state-card">

          <div className="subjects-loading-spinner" />

          <h3>Loading subjects...</h3>

          <p>
            Please wait while we load your academic information.
          </p>

        </div>
      )}

      {/* ERROR */}

      {!loading && error && (
        <div className="student-card subjects-state-card">

          <h3>Unable to load subjects</h3>

          <p>{error}</p>

          <button
            className="student-btn student-btn-primary"
            onClick={loadSubjects}
          >
            Retry
          </button>

        </div>
      )}

      {/* EMPTY STATE */}

      {!loading && !error && filteredSubjects.length === 0 && (
        <div className="student-card subjects-state-card">

          <div className="subjects-empty-icon">
            <BookOpen size={32} />
          </div>

          <h3>
            {search
              ? "No matching subjects"
              : "No subjects assigned yet"}
          </h3>

          <p>
            {search
              ? "Try searching with a different subject name, code, or teacher."
              : "Your subjects will appear here once they are assigned or registered."}
          </p>

          {search && (
            <button
              className="student-btn student-btn-primary"
              onClick={() => setSearch("")}
            >
              Clear Search
            </button>
          )}

        </div>
      )}

      {/* SUBJECT GRID */}

      {!loading && !error && filteredSubjects.length > 0 && (
        <>

          <div className="subjects-results-header">

            <h3>Your Subjects</h3>

            <span className="subjects-results-count">
              {filteredSubjects.length}{" "}
              {filteredSubjects.length === 1
                ? "subject"
                : "subjects"}
            </span>

          </div>

          <div className="subjects-grid">

            {filteredSubjects.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
              />
            ))}

          </div>

        </>
      )}

    </div>
  );
}

export default MySubjects;