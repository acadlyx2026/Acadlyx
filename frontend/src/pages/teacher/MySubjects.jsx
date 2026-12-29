import { useEffect, useState } from "react";
import {
  BookOpen,
  GraduationCap,
  CalendarDays,
  Users,
  Search,
  ArrowRight,
  Layers,
} from "lucide-react";



function MySubjects() {
  const [subjects, setSubjects] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    /*
      Backend API integration will be added later.

      Flask API:
      GET /teacher/subjects

      Expected response:
      [
        {
          id,
          subjectName,
          subjectCode,
          courseName,
          semesterName,
          sectionName,
          academicYearName,
          status
        }
      ]
    */

    setLoading(false);
  }, []);

  const filteredSubjects = subjects.filter((subject) => {
    const value = search.toLowerCase();

    return (
      subject.subjectName?.toLowerCase().includes(value) ||
      subject.subjectCode?.toLowerCase().includes(value) ||
      subject.courseName?.toLowerCase().includes(value) ||
      subject.sectionName?.toLowerCase().includes(value) ||
      subject.semesterName?.toLowerCase().includes(value) ||
      subject.academicYearName?.toLowerCase().includes(value)
    );
  });

  return (
    <div className="teacher-subjects-page">
      {/* PAGE HEADER */}
      <div className="ts-page-header">
        <div>
          <div className="ts-eyebrow">FACULTY PORTAL</div>

          <h1>My Subjects</h1>

          <p>
            View and manage the subjects assigned to your teacher account.
          </p>
        </div>

        <div className="ts-header-icon">
          <BookOpen size={26} />
        </div>
      </div>

      {/* SEARCH PANEL */}
      <div className="ts-search-panel">
        <div className="ts-search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search subject, code, course, semester or section..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="ts-clear-search"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}
        </div>

        <div className="ts-results-info">
          <Layers size={16} />

          <span>
            {search
              ? `${filteredSubjects.length} matching subjects`
              : `${subjects.length} assigned subjects`}
          </span>
        </div>
      </div>

      {/* LOADING */}
      {loading && (
        <div className="ts-empty-panel">
          <div className="ts-loading-spinner" />

          <h3>Loading your subjects...</h3>

          <p>Please wait while we load your assigned subjects.</p>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredSubjects.length === 0 && (
        <div className="ts-empty-panel">
          <div className="ts-empty-icon">
            <BookOpen size={30} />
          </div>

          <h2>
            {search
              ? "No matching subjects found"
              : "No subjects assigned yet"}
          </h2>

          <p>
            {search
              ? "Try searching using a different subject, course, semester or section."
              : "Subjects assigned to you by the administrator will appear here."}
          </p>

          {search && (
            <button
              type="button"
              className="ts-reset-button"
              onClick={() => setSearch("")}
            >
              Clear Search
            </button>
          )}
        </div>
      )}

      {/* SUBJECT GRID */}
      {!loading && filteredSubjects.length > 0 && (
        <div className="ts-subjects-grid">
          {filteredSubjects.map((subject) => (
            <div className="ts-subject-card" key={subject.id}>
              {/* CARD HEADER */}
              <div className="ts-subject-card-header">
                <div className="ts-subject-icon">
                  <BookOpen size={22} />
                </div>

                <span
                  className={`ts-status-badge ${
                    subject.status?.toLowerCase() === "active"
                      ? "active"
                      : "inactive"
                  }`}
                >
                  {subject.status || "Active"}
                </span>
              </div>

              {/* SUBJECT DETAILS */}
              <div className="ts-subject-main">
                <h2>{subject.subjectName}</h2>

                <span className="ts-subject-code">
                  {subject.subjectCode || "Subject Code"}
                </span>
              </div>

              {/* INFORMATION */}
              <div className="ts-subject-information">
                <div className="ts-subject-info-row">
                  <GraduationCap size={17} />
                  <span>{subject.courseName || "Course not assigned"}</span>
                </div>

                <div className="ts-subject-info-row">
                  <CalendarDays size={17} />
                  <span>{subject.semesterName || "Semester not assigned"}</span>
                </div>

                <div className="ts-subject-info-row">
                  <Users size={17} />
                  <span>
                    Section: {subject.sectionName || "Not assigned"}
                  </span>
                </div>

                <div className="ts-subject-info-row">
                  <CalendarDays size={17} />
                  <span>
                    Academic Year: {subject.academicYearName || "Not assigned"}
                  </span>
                </div>
              </div>

              {/* FOOTER */}
              <div className="ts-subject-card-footer">
                <span>Assigned Subject</span>

                <div className="ts-subject-footer-icon">
                  <ArrowRight size={16} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MySubjects;