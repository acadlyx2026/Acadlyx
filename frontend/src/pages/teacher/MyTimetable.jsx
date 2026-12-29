import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Clock,
  BookOpen,
  MapPin,
  Users,
  Search,
  Filter,
  GraduationCap,
} from "lucide-react";


import api from "../../services/api";

function MyTimetable() {
  const [timetable, setTimetable] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const fetchTimetable = async () => {
      try {
        setLoading(true);

        const response = await api.get("/superadmin/teachers/timetable");

        if (cancelled) return;

        const responseData = response.data;

        if (responseData?.success) {
          setTimetable(
            Array.isArray(responseData.data) ? responseData.data : [],
          );
        } else {
          setTimetable([]);
          console.error("Teacher timetable:", responseData?.message);
        }
      } catch (error) {
        if (!cancelled) {
          setTimetable([]);

          console.error(
            "Teacher timetable API error:",
            error.response?.data || error.message,
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchTimetable();

    return () => {
      cancelled = true;
    };
  }, []);

  const days = useMemo(() => {
    const uniqueDays = timetable.map((item) => item.day).filter(Boolean);

    return [...new Set(uniqueDays)];
  }, [timetable]);

  const filteredTimetable = timetable.filter((item) => {
    const value = search.toLowerCase();

    const matchesSearch =
      item.subjectName?.toLowerCase().includes(value) ||
      item.subjectCode?.toLowerCase().includes(value) ||
      item.courseName?.toLowerCase().includes(value) ||
      item.sectionName?.toLowerCase().includes(value) ||
      item.classroomName?.toLowerCase().includes(value);

    const matchesDay = !selectedDay || item.day === selectedDay;

    return matchesSearch && matchesDay;
  });

  return (
    <div className="teacher-timetable-page">
      {/* PAGE HEADER */}
      <div className="tt-page-header">
        <div>
          <div className="tt-eyebrow">FACULTY PORTAL</div>

          <h1>My Timetable</h1>

          <p>View your assigned classes, subjects and classroom schedule.</p>
        </div>

        <div className="tt-header-icon">
          <CalendarDays size={26} />
        </div>
      </div>

      {/* FILTER PANEL */}
      <div className="tt-filter-panel">
        <div className="tt-search-box">
          <Search size={19} />

          <input
            type="text"
            placeholder="Search subject, course, section or classroom..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          {search && (
            <button
              type="button"
              className="tt-clear-search"
              onClick={() => setSearch("")}
            >
              Clear
            </button>
          )}
        </div>

        <div className="tt-day-filter">
          <Filter size={17} />

          <select
            value={selectedDay}
            onChange={(event) => setSelectedDay(event.target.value)}
          >
            <option value="">All Days</option>

            {days.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* FILTER INFORMATION */}
      <div className="tt-results-info">
        <div className="tt-results-icon">
          <CalendarDays size={17} />
        </div>

        <span>
          {search || selectedDay
            ? `${filteredTimetable.length} matching classes`
            : `${timetable.length} scheduled classes`}
        </span>
      </div>

      {/* LOADING */}
      {loading && (
        <div className="tt-empty-panel">
          <div className="tt-loading-spinner" />

          <h3>Loading your timetable...</h3>

          <p>Please wait while we load your schedule.</p>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredTimetable.length === 0 && (
        <div className="tt-empty-panel">
          <div className="tt-empty-icon">
            <CalendarDays size={30} />
          </div>

          <h2>
            {search || selectedDay
              ? "No matching timetable entries"
              : "No timetable assigned yet"}
          </h2>

          <p>
            {search || selectedDay
              ? "Try changing your search or selecting a different day."
              : "Your timetable will appear here once the administrator assigns your classes."}
          </p>

          {(search || selectedDay) && (
            <button
              type="button"
              className="tt-reset-button"
              onClick={() => {
                setSearch("");
                setSelectedDay("");
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      )}

      {/* TIMETABLE GRID */}
      {!loading && filteredTimetable.length > 0 && (
        <div className="tt-timetable-grid">
          {filteredTimetable.map((item) => (
            <div className="tt-timetable-card" key={item.id}>
              {/* CARD HEADER */}
              <div className="tt-timetable-header">
                <div className="tt-day-icon">
                  <CalendarDays size={21} />
                </div>

                <div className="tt-day-information">
                  <h2>{item.day}</h2>

                  <span>Period {item.period}</span>
                </div>
              </div>

              {/* SUBJECT */}
              <div className="tt-timetable-subject">
                <div className="tt-subject-icon">
                  <BookOpen size={19} />
                </div>

                <div>
                  <h3>{item.subjectName}</h3>

                  <span>{item.subjectCode || "Subject Code"}</span>
                </div>
              </div>

              {/* CLASS DETAILS */}
              <div className="tt-class-details">
                <div className="tt-detail-row">
                  <Clock size={17} />

                  <span>
                    {item.startTime && item.endTime
                      ? `${item.startTime} – ${item.endTime}`
                      : "Time not assigned"}
                  </span>
                </div>

                <div className="tt-detail-row">
                  <Users size={17} />

                  <span>
                    {item.courseName || "Course"} -{" "}
                    {item.sectionName || "Section"}
                  </span>
                </div>

                <div className="tt-detail-row">
                  <MapPin size={17} />

                  <span>{item.classroomName || "Classroom not assigned"}</span>
                </div>
              </div>

              {/* ACADEMIC DETAILS */}
              <div className="tt-academic-footer">
                <div>
                  <GraduationCap size={15} />

                  <span>{item.academicYearName || "Academic Year"}</span>
                </div>

                <span className="tt-semester-badge">
                  {item.semesterName || "Semester"}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MyTimetable;
