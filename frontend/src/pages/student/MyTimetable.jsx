import { useEffect, useMemo, useState } from "react";

import {
  CalendarDays,
  Clock3,
  BookOpen,
  User,
  MapPin,
  Search,
  GraduationCap,
  Layers,
} from "lucide-react";

import api from "../../services/api";


function MyTimetable() {

  const [timetable, setTimetable] = useState([]);

  const [student, setStudent] = useState(null);

  const [search, setSearch] = useState("");

  const [selectedDay, setSelectedDay] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");


  // =====================================================
  // FETCH STUDENT TIMETABLE AUTOMATICALLY
  // =====================================================

  useEffect(() => {

    let cancelled = false;

    const fetchTimetable = async () => {

      try {

        setLoading(true);

        setError("");

        const response = await api.get(
          "/student/timetable"
        );

        if (cancelled) return;

        const responseData = response.data;

        if (responseData?.success) {

          setTimetable(
            Array.isArray(responseData.data)
              ? responseData.data
              : []
          );

          setStudent(
            responseData.student || null
          );

        } else {

          setTimetable([]);

          setStudent(null);

          setError(
            responseData?.message ||
            "Unable to load timetable."
          );

        }

      } catch (error) {

        console.error(
          "Student timetable API error:",
          error.response?.data || error.message
        );

        if (!cancelled) {

          setTimetable([]);

          setStudent(null);

          setError(
            error.response?.data?.message ||
            "Unable to fetch your timetable. Please try again."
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


  // =====================================================
  // AVAILABLE DAYS
  // =====================================================

  const days = useMemo(() => {

    const dayOrder = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];

    const availableDays = [
      ...new Set(
        timetable
          .map((item) => item.day)
          .filter(Boolean)
      ),
    ];

    return dayOrder.filter((day) =>
      availableDays.includes(day)
    );

  }, [timetable]);


  // =====================================================
  // SEARCH AND DAY FILTER
  // =====================================================

  const filteredTimetable = useMemo(() => {

    const value = search.toLowerCase().trim();

    return timetable.filter((item) => {

      const matchesSearch =

        !value ||

        item.subjectName?.toLowerCase().includes(value) ||

        item.subjectCode?.toLowerCase().includes(value) ||

        item.teacherName?.toLowerCase().includes(value) ||

        item.classroomName?.toLowerCase().includes(value) ||

        item.courseName?.toLowerCase().includes(value) ||

        item.sectionName?.toLowerCase().includes(value);

      const matchesDay =
        !selectedDay || item.day === selectedDay;

      return matchesSearch && matchesDay;

    });

  }, [timetable, search, selectedDay]);


  // =====================================================
  // SUMMARY
  // =====================================================

  const totalClasses = timetable.length;

  const totalDays = days.length;

  const totalSubjects = useMemo(() => {

    return new Set(
      timetable
        .map((item) => item.subjectId || item.subjectName)
        .filter(Boolean)
    ).size;

  }, [timetable]);


  // =====================================================
  // DAY COUNTS
  // =====================================================

  const dayCounts = useMemo(() => {

    const counts = {};

    timetable.forEach((item) => {

      if (item.day) {

        counts[item.day] =
          (counts[item.day] || 0) + 1;

      }

    });

    return counts;

  }, [timetable]);


  // =====================================================
  // RENDER
  // =====================================================

  return (

    <div className="student-page student-timetable">

      {/* PAGE HEADER */}

      <div className="student-page-header timetable-page-header">

        <div>

          <div className="timetable-eyebrow">
            ACADEMIC SCHEDULE
          </div>

          <h1>My Timetable</h1>

          <p>
            Stay organized with your weekly classes,
            faculty members and classroom details.
          </p>

          {student && (

            <div className="timetable-student-info">

              {student.name && (
                <span>
                  {student.name}
                </span>
              )}

              {student.rollNumber && (
                <span>
                  Roll No: {student.rollNumber}
                </span>
              )}

            </div>

          )}

        </div>

        <div className="timetable-header-icon">

          <CalendarDays size={28} />

        </div>

      </div>


      {/* SUMMARY CARDS */}

      {!loading && (

        <div className="timetable-summary-grid">

          <div className="timetable-summary-card">

            <div className="timetable-summary-icon blue">

              <CalendarDays size={21} />

            </div>

            <div>

              <span>Total Classes</span>

              <h2>{totalClasses}</h2>

            </div>

          </div>


          <div className="timetable-summary-card">

            <div className="timetable-summary-icon purple">

              <BookOpen size={21} />

            </div>

            <div>

              <span>Subjects</span>

              <h2>{totalSubjects}</h2>

            </div>

          </div>


          <div className="timetable-summary-card">

            <div className="timetable-summary-icon green">

              <Layers size={21} />

            </div>

            <div>

              <span>Scheduled Days</span>

              <h2>{totalDays}</h2>

            </div>

          </div>

        </div>

      )}


      {/* FILTER SECTION */}

      <div className="student-card timetable-filter-card">

        <div className="timetable-filter-heading">

          <div>

            <h3>Class Schedule</h3>

            <p>
              Find your classes by subject, faculty or day.
            </p>

          </div>

        </div>


        <div className="timetable-filters">

          {/* SEARCH */}

          <div className="student-search-box timetable-search-box">

            <Search size={18} />

            <input
              type="text"
              placeholder="Search subject, teacher or classroom..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

            {search && (

              <button
                type="button"
                onClick={() => setSearch("")}
                className="timetable-clear-btn"
              >
                Clear
              </button>

            )}

          </div>


          {/* DAY FILTER */}

          <select
            className="timetable-day-select"
            value={selectedDay}
            onChange={(event) =>
              setSelectedDay(event.target.value)
            }
          >

            <option value="">
              All Days
            </option>

            {days.map((day) => (

              <option key={day} value={day}>

                {day} ({dayCounts[day] || 0})

              </option>

            ))}

          </select>

        </div>


        {/* DAY FILTER CHIPS */}

        {!loading && days.length > 0 && (

          <div className="timetable-day-chips">

            <button
              className={`timetable-day-chip ${
                selectedDay === "" ? "selected" : ""
              }`}
              onClick={() => setSelectedDay("")}
            >
              All Days
            </button>

            {days.map((day) => (

              <button
                key={day}
                className={`timetable-day-chip ${
                  selectedDay === day ? "selected" : ""
                }`}
                onClick={() => setSelectedDay(day)}
              >
                {day}
              </button>

            ))}

          </div>

        )}

      </div>


      {/* LOADING */}

      {loading && (

        <div className="student-card timetable-state-card">

          <div className="timetable-loading-spinner" />

          <h3>Loading timetable...</h3>

          <p>
            Preparing your class schedule.
          </p>

        </div>

      )}


      {/* ERROR */}

      {!loading && error && (

        <div className="student-card timetable-state-card">

          <div className="timetable-empty-icon">

            <CalendarDays size={34} />

          </div>

          <h3>Unable to load timetable</h3>

          <p>{error}</p>

          <button
            className="student-btn student-btn-primary"
            onClick={() => window.location.reload()}
          >
            Reload Page
          </button>

        </div>

      )}


      {/* EMPTY STATE */}

      {!loading && !error && filteredTimetable.length === 0 && (

        <div className="student-card timetable-state-card">

          <div className="timetable-empty-icon">

            <CalendarDays size={34} />

          </div>

          <h3>

            {search || selectedDay
              ? "No matching classes found"
              : "No timetable available"}

          </h3>

          <p>

            {search || selectedDay

              ? "Try changing your search or selecting another day."

              : "Your scheduled classes will appear here once your timetable has been published."}

          </p>

          {(search || selectedDay) && (

            <button
              className="student-btn student-btn-primary"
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


      {/* TIMETABLE RESULTS */}

      {!loading && !error && filteredTimetable.length > 0 && (

        <div className="timetable-results">

          <div className="timetable-results-header">

            <h3>Scheduled Classes</h3>

            <span className="timetable-results-count">

              {filteredTimetable.length}{" "}

              {filteredTimetable.length === 1
                ? "class"
                : "classes"}

            </span>

          </div>


          <div className="timetable-modern-grid">

            {filteredTimetable.map((item, index) => (

              <div
                className="timetable-modern-card"
                key={item.id || item.timetableId || index}
              >

                {/* TOP SECTION */}

                <div className="timetable-modern-top">

                  <div className="timetable-day-label">

                    <CalendarDays size={15} />

                    <span>
                      {item.day || "—"}
                    </span>

                  </div>

                  <span className="timetable-period-label">

                    Period {item.period || "—"}

                  </span>

                </div>


                {/* SUBJECT */}

                <div className="timetable-modern-subject">

                  <div className="timetable-modern-subject-icon">

                    <BookOpen size={22} />

                  </div>

                  <div className="timetable-modern-subject-text">

                    <h2>
                      {item.subjectName || "Unnamed Subject"}
                    </h2>

                    <span>
                      {item.subjectCode || "No subject code"}
                    </span>

                  </div>

                </div>


                {/* TIME */}

                <div className="timetable-time-box">

                  <Clock3 size={17} />

                  <strong>

                    {item.startTime || "—"}

                    {" – "}

                    {item.endTime || "—"}

                  </strong>

                </div>


                {/* DETAILS */}

                <div className="timetable-modern-details">

                  {/* TEACHER */}

                  <div className="timetable-modern-detail">

                    <User size={16} />

                    <div>

                      <span>Faculty</span>

                      <strong>
                        {item.teacherName || "Not assigned"}
                      </strong>

                    </div>

                  </div>


                  {/* CLASSROOM */}

                  <div className="timetable-modern-detail">

                    <MapPin size={16} />

                    <div>

                      <span>Classroom</span>

                      <strong>
                        {item.classroomName || "Not assigned"}
                      </strong>

                    </div>

                  </div>


                  {/* COURSE */}

                  <div className="timetable-modern-detail">

                    <GraduationCap size={16} />

                    <div>

                      <span>Course</span>

                      <strong>
                        {item.courseName || "—"}
                      </strong>

                    </div>

                  </div>

                </div>


                {/* FOOTER */}

                <div className="timetable-modern-footer">

                  <span>
                    Section: {item.sectionName || "—"}
                  </span>

                  <span>
                    Semester: {item.semesterName || "—"}
                  </span>

                </div>


                {/* SESSION TYPE */}

                <div className="timetable-session-type">

                  {item.sessionType || "theory"}

                </div>

              </div>

            ))}

          </div>

        </div>

      )}

    </div>

  );

}

export default MyTimetable;