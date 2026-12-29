import { useEffect, useState } from "react";
import {
  BookOpen,
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Search,
  ArrowRight,
  GraduationCap,
  Filter,
} from "lucide-react";



function MyClasses() {
  const [classes, setClasses] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    /*
      Backend integration will be added later.

      Flask API:
      GET /teacher/classes

      Expected response:
      [
        {
          id,
          subjectName,
          subjectCode,
          courseName,
          sectionName,
          classroomName,
          day,
          startTime,
          endTime,
          studentCount,
          attendanceStatus
        }
      ]
    */

    setLoading(false);
  }, []);

  const filteredClasses = classes.filter((item) => {
    const searchValue = search.toLowerCase();

    return (
      item.subjectName?.toLowerCase().includes(searchValue) ||
      item.subjectCode?.toLowerCase().includes(searchValue) ||
      item.courseName?.toLowerCase().includes(searchValue) ||
      item.sectionName?.toLowerCase().includes(searchValue)
    );
  });

  return (
    <div className="teacher-classes-page">
      {/* PAGE HEADER */}
      <div className="tc-page-header">
        <div>
          <div className="tc-eyebrow">FACULTY PORTAL</div>

          <h1>My Classes</h1>

          <p>
            View and manage the classes and subjects assigned to you.
          </p>
        </div>

        <div className="tc-header-icon">
          <GraduationCap size={26} />
        </div>
      </div>

      {/* SEARCH SECTION */}
      <div className="tc-search-panel">
        <div className="tc-search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search subject, course, code or section..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="tc-clear-search"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}
        </div>

        <div className="tc-results-info">
          <Filter size={16} />

          <span>
            {search
              ? `${filteredClasses.length} matching classes`
              : `${classes.length} assigned classes`}
          </span>
        </div>
      </div>

      {/* LOADING STATE */}
      {loading && (
        <div className="tc-empty-panel">
          <div className="tc-loading-spinner" />

          <h3>Loading your classes...</h3>

          <p>Please wait while we load your assigned classes.</p>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredClasses.length === 0 && (
        <div className="tc-empty-panel">
          <div className="tc-empty-icon">
            <BookOpen size={30} />
          </div>

          <h2>
            {search ? "No matching classes found" : "No classes assigned yet"}
          </h2>

          <p>
            {search
              ? "Try searching with a different subject, course or section."
              : "Your assigned classes and subjects will appear here once the administrator assigns them."}
          </p>

          {search && (
            <button
              type="button"
              className="tc-reset-button"
              onClick={() => setSearch("")}
            >
              Clear Search
            </button>
          )}
        </div>
      )}

      {/* CLASSES GRID */}
      {!loading && filteredClasses.length > 0 && (
        <div className="tc-classes-grid">
          {filteredClasses.map((item) => (
            <div className="tc-class-card" key={item.id}>
              {/* CARD HEADER */}
              <div className="tc-class-card-header">
                <div className="tc-class-subject-icon">
                  <BookOpen size={22} />
                </div>

                <span
                  className={`tc-status-badge ${
                    item.attendanceStatus === "completed"
                      ? "completed"
                      : item.attendanceStatus === "pending"
                      ? "pending"
                      : "not-started"
                  }`}
                >
                  {item.attendanceStatus || "Not Started"}
                </span>
              </div>

              {/* SUBJECT */}
              <div className="tc-class-subject">
                <h2>{item.subjectName}</h2>

                <span className="tc-subject-code">
                  {item.subjectCode || "Subject Code"}
                </span>
              </div>

              {/* CLASS INFORMATION */}
              <div className="tc-class-information">
                <div className="tc-class-info-row">
                  <Users size={17} />

                  <span>
                    {item.courseName} - {item.sectionName}
                  </span>
                </div>

                <div className="tc-class-info-row">
                  <CalendarDays size={17} />

                  <span>{item.day || "Schedule not assigned"}</span>
                </div>

                <div className="tc-class-info-row">
                  <Clock size={17} />

                  <span>
                    {item.startTime && item.endTime
                      ? `${item.startTime} - ${item.endTime}`
                      : "Time not assigned"}
                  </span>
                </div>

                <div className="tc-class-info-row">
                  <MapPin size={17} />

                  <span>
                    {item.classroomName || "Classroom not assigned"}
                  </span>
                </div>
              </div>

              {/* STUDENT COUNT */}
              <div className="tc-class-students">
                <div className="tc-students-icon">
                  <Users size={17} />
                </div>

                <span>
                  <strong>{item.studentCount ?? 0}</strong> Students
                </span>
              </div>

              {/* ACTION */}
              <button
                type="button"
                className="tc-view-class-button"
              >
                View Class Details
                <ArrowRight size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyClasses;