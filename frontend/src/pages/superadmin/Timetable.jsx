import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  Clock,
  BookOpen,
  Users,
  GraduationCap,
  MapPin,
  CalendarCheck,
  ChevronDown,
} from "lucide-react";

import api from "../../services/api";
import TimetableGenerator from "./TimetableGenerator";

const emptyForm = {
  day: "Monday",
  period: 1,
  startTime: "",
  endTime: "",
  teacherId: "",
  subjectId: "",
  courseId: "",
  sectionId: "",
  classroomId: "",
  academicYearId: "",
  semesterId: "",
};

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const dayColors = {
  Monday: "monday",
  Tuesday: "tuesday",
  Wednesday: "wednesday",
  Thursday: "thursday",
  Friday: "friday",
  Saturday: "saturday",
};

function Timetable() {
  const [timetable, setTimetable] = useState([]);

  // Generated timetable draft
  const [generatedPreview, setGeneratedPreview] = useState([]);
  const [generatedVersionId, setGeneratedVersionId] = useState(null);
  const [savingPreview, setSavingPreview] = useState(false);

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [search, setSearch] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    loadPageData();
  }, []);

  // ==========================================
  // LOAD DATA
  // ==========================================

  const loadPageData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        timetableResponse,
        teachersResponse,
        subjectsResponse,
        coursesResponse,
        sectionsResponse,
        classroomsResponse,
        academicYearsResponse,
        semestersResponse,
      ] = await Promise.all([
        api.get("/superadmin/timetable"),
        api.get("/superadmin/teachers"),
        api.get("/superadmin/subjects"),
        api.get("/superadmin/courses"),
        api.get("/superadmin/sections"),
        api.get("/superadmin/classrooms"),
        api.get("/superadmin/academic-years"),
        api.get("/superadmin/semesters"),
      ]);

      const timetableData = timetableResponse.data;

      if (!timetableData.success) {
        throw new Error(timetableData.message || "Failed to load timetable.");
      }

      setTimetable(timetableData.data || []);
      setTeachers(teachersResponse.data.data || []);
      setSubjects(subjectsResponse.data.data || []);
      setCourses(coursesResponse.data.data || []);
      setSections(sectionsResponse.data.data || []);
      setClassrooms(classroomsResponse.data.data || []);
      setAcademicYears(academicYearsResponse.data.data || []);
      setSemesters(semestersResponse.data.data || []);
    } catch (err) {
      console.error("Timetable loading error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load timetable.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // FILTER TIMETABLE
  // ==========================================

  const filteredTimetable = useMemo(() => {
    const query = search.trim().toLowerCase();

    return timetable
      .filter((item) => {
        const teacher = teachers.find(
          (t) => String(t.teacherId || t.id) === String(item.teacherId),
        );

        const subject = subjects.find(
          (s) => String(s.subjectId || s.id) === String(item.subjectId),
        );

        const course = courses.find(
          (c) => String(c.courseId || c.id) === String(item.courseId),
        );

        const section = sections.find(
          (s) => String(s.sectionId || s.id) === String(item.sectionId),
        );

        const classroom = classrooms.find(
          (c) => String(c.classroomId || c.id) === String(item.classroomId),
        );

        const teacherName =
          item.teacherName ||
          teacher?.name ||
          teacher?.fullName ||
          teacher?.email ||
          "";

        const subjectName =
          item.subjectName || subject?.name || subject?.subjectName || "";

        const subjectCode = item.subjectCode || subject?.code || "";

        const courseName =
          item.courseName ||
          course?.name ||
          course?.courseName ||
          course?.code ||
          "";

        const sectionName =
          item.sectionName ||
          section?.name ||
          section?.sectionName ||
          section?.code ||
          "";

        const classroomName =
          item.classroomName || classroom?.name || classroom?.roomNumber || "";

        const matchesSearch =
          !query ||
          teacherName.toLowerCase().includes(query) ||
          subjectName.toLowerCase().includes(query) ||
          subjectCode.toLowerCase().includes(query) ||
          courseName.toLowerCase().includes(query) ||
          sectionName.toLowerCase().includes(query) ||
          classroomName.toLowerCase().includes(query);

        const matchesDay =
          !dayFilter ||
          String(item.day).toLowerCase() === dayFilter.toLowerCase();

        const matchesStatus =
          !statusFilter ||
          String(item.status || "").toLowerCase() === statusFilter;

        return matchesSearch && matchesDay && matchesStatus;
      })
      .sort((a, b) => {
        const dayOrder = days.indexOf(a.day) - days.indexOf(b.day);

        if (dayOrder !== 0) return dayOrder;

        return Number(a.period || 0) - Number(b.period || 0);
      });
  }, [
    timetable,
    teachers,
    subjects,
    courses,
    sections,
    classrooms,
    search,
    dayFilter,
    statusFilter,
  ]);

  // ==========================================
  // STATISTICS
  // ==========================================

  const activeEntries = timetable.filter(
    (item) => item.status === "active",
  ).length;

  const todaySchedule = timetable.filter(
    (item) =>
      String(item.day).toLowerCase() ===
      new Date().toLocaleDateString("en-US", { weekday: "long" }).toLowerCase(),
  ).length;

  const inactiveEntries = timetable.filter(
    (item) => item.status !== "active",
  ).length;

  // ==========================================
  // CREATE
  // ==========================================

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ==========================================
  // EDIT
  // ==========================================

  const openEditModal = (item) => {
    setEditingId(item.timetableId);

    setForm({
      day: item.day || "Monday",
      period: item.period || 1,
      startTime: item.startTime || "",
      endTime: item.endTime || "",
      teacherId: item.teacherId || "",
      subjectId: item.subjectId || "",
      courseId: item.courseId || "",
      sectionId: item.sectionId || "",
      classroomId: item.classroomId || "",
      academicYearId: item.academicYearId || "",
      semesterId: item.semesterId || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ==========================================
  // CLOSE MODAL
  // ==========================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  // ==========================================
  // FORM INPUT
  // ==========================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ==========================================
  // SAVE MANUAL TIMETABLE
  // ==========================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.day) {
      setError("Day is required.");
      return;
    }

    if (!form.period || Number(form.period) < 1) {
      setError("Valid period is required.");
      return;
    }

    if (!form.startTime || !form.endTime) {
      setError("Start time and end time are required.");
      return;
    }

    if (form.startTime >= form.endTime) {
      setError("End time must be later than start time.");
      return;
    }

    const requiredFields = [
      ["teacherId", "Teacher"],
      ["subjectId", "Subject"],
      ["courseId", "Course"],
      ["sectionId", "Section"],
      ["classroomId", "Classroom"],
      ["academicYearId", "Academic year"],
      ["semesterId", "Semester"],
    ];

    for (const [field, label] of requiredFields) {
      if (!form[field]) {
        setError(`${label} is required.`);
        return;
      }
    }

    try {
      setSaving(true);

      const payload = {
        day: form.day,
        period: Number(form.period),
        startTime: form.startTime,
        endTime: form.endTime,
        teacherId: form.teacherId,
        subjectId: form.subjectId,
        courseId: form.courseId,
        sectionId: form.sectionId,
        classroomId: form.classroomId,
        academicYearId: form.academicYearId,
        semesterId: form.semesterId,
      };

      let response;

      if (editingId) {
        response = await api.put(`/superadmin/timetable/${editingId}`, payload);
      } else {
        response = await api.post("/superadmin/timetable", payload);
      }

      const data = response.data;

      if (!data.success) {
        throw new Error(data.message || "Failed to save timetable entry.");
      }

      setSuccess(
        editingId
          ? "Timetable entry updated successfully."
          : "Timetable entry created successfully. It is currently a draft until published.",
      );

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadPageData();
    } catch (err) {
      console.error("Save timetable error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save timetable entry.",
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // DELETE
  // ==========================================

  const handleDelete = async (timetableId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this timetable entry?",
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await api.delete(`/superadmin/timetable/${timetableId}`);

      if (!response.data.success) {
        throw new Error(
          response.data.message || "Failed to delete timetable entry.",
        );
      }

      setSuccess("Timetable entry deleted successfully.");

      await loadPageData();
    } catch (err) {
      console.error("Delete timetable error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to delete timetable entry.",
      );
    }
  };

  // ==========================================
  // DATA HELPERS
  // ==========================================

  const getTeacherName = (item) => {
    const teacher = teachers.find(
      (t) => String(t.teacherId || t.id) === String(item.teacherId),
    );

    return (
      item.teacherName ||
      teacher?.name ||
      teacher?.fullName ||
      teacher?.email ||
      "Unknown Teacher"
    );
  };

  const getSubjectName = (item) => {
    const subject = subjects.find(
      (s) => String(s.subjectId || s.id) === String(item.subjectId),
    );

    if (item.subjectName) return item.subjectName;

    if (subject) {
      return subject.code
        ? `${subject.code} - ${subject.name}`
        : subject.name || "Unknown Subject";
    }

    return "Unknown Subject";
  };

  const getCourseName = (item) => {
    const course = courses.find(
      (c) => String(c.courseId || c.id) === String(item.courseId),
    );

    return (
      item.courseName ||
      course?.name ||
      course?.courseName ||
      course?.code ||
      "Unknown Course"
    );
  };

  const getSectionName = (item) => {
    const section = sections.find(
      (s) => String(s.sectionId || s.id) === String(item.sectionId),
    );

    return (
      item.sectionName ||
      section?.name ||
      section?.sectionName ||
      section?.code ||
      "Unknown Section"
    );
  };

  const getClassroomName = (item) => {
    const classroom = classrooms.find(
      (c) => String(c.classroomId || c.id) === String(item.classroomId),
    );

    if (item.classroomName) return item.classroomName;

    if (!classroom) return "Unknown Classroom";

    if (classroom.roomNumber && classroom.name) {
      return `${classroom.name} (${classroom.roomNumber})`;
    }

    return classroom.name || classroom.roomNumber || "Unknown Classroom";
  };

  const getSemesterName = (item) => {
    const semester = semesters.find(
      (s) => String(s.semesterId || s.id) === String(item.semesterId),
    );

    return (
      item.semesterName ||
      semester?.name ||
      semester?.semesterNumber ||
      semester?.semester ||
      "Unknown Semester"
    );
  };

  const getAcademicYearName = (item) => {
    const year = academicYears.find(
      (y) => String(y.academicYearId || y.id) === String(item.academicYearId),
    );

    return (
      item.academicYearName ||
      year?.name ||
      year?.year ||
      year?.academicYear ||
      "Unknown Academic Year"
    );
  };

  // ==========================================
  // RECEIVE GENERATED PREVIEW
  // ==========================================

  const handleGeneratedPreview = (result) => {
    console.log("RECEIVED GENERATION RESULT:", result);

    // Handle Axios response or direct response data.
    let payload = result?.data?.success !== undefined ? result.data : result;

    // Handle an additional nested API response wrapper.
    if (
      payload?.data &&
      !Array.isArray(payload.data) &&
      payload.data.success !== undefined
    ) {
      payload = payload.data;
    }

    const entries = Array.isArray(payload?.data)
      ? payload.data
      : Array.isArray(payload?.timetable)
        ? payload.timetable
        : [];

    const versionId =
      payload?.timetableVersionId ||
      payload?.versionId ||
      payload?.data?.timetableVersionId;

    console.log("EXTRACTED VERSION ID:", versionId);
    console.log("GENERATED ENTRIES:", entries);

    if (payload?.success === false) {
      setError(payload.message || "Timetable generation failed.");
      return;
    }

    if (!entries.length) {
      setError("No timetable entries were generated.");
      return;
    }

    if (!versionId) {
      setError(
        "Timetable version ID is missing from the backend response. Check the browser console.",
      );
      return;
    }

    setGeneratedPreview(entries);
    setGeneratedVersionId(versionId);

    setError("");
    setSuccess(
      `${entries.length} timetable entries generated successfully. Review before publishing.`,
    );
  };

  // ==========================================
  // PUBLISH GENERATED TIMETABLE VERSION
  // ==========================================

  const handlePublishGeneratedTimetable = async () => {
    if (!generatedPreview.length) {
      setError("There are no generated timetable entries.");
      return;
    }

    if (!generatedVersionId) {
      setError(
        "Timetable version ID is missing. Please generate the timetable again.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Publish all ${generatedPreview.length} generated timetable entries?\n\nAfter publishing, the timetable will become available to teachers and students.`,
    );

    if (!confirmed) return;

    try {
      setSavingPreview(true);
      setError("");
      setSuccess("");

      const response = await api.put(
        `/superadmin/timetable/version/${encodeURIComponent(
          generatedVersionId,
        )}/publish`,
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to publish timetable.",
        );
      }

      const publishedCount = response.data.publishedCount || 0;

      setGeneratedPreview([]);
      setGeneratedVersionId(null);

      await loadPageData();

      setSuccess(
        `Timetable published successfully. ${publishedCount} entries are now published and available to teachers and students.`,
      );
    } catch (err) {
      console.error("Publish timetable error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to publish timetable.",
      );
    } finally {
      setSavingPreview(false);
    }
  };

  // ==========================================
  // CLEAR GENERATED PREVIEW
  // ==========================================

  const handleClearGeneratedPreview = () => {
    if (savingPreview) return;

    const confirmed = window.confirm(
      "Clear this preview from the page?\n\nThis does not delete the draft timetable records already saved in the database.",
    );

    if (!confirmed) return;

    setGeneratedPreview([]);
    setGeneratedVersionId(null);
    setError("");
    setSuccess(
      "Preview cleared. The generated draft records remain in the database.",
    );
  };

  // ==========================================
  // PAGE
  // ==========================================

  return (
    <div className="att-page timetable-page">
      <div className="att-container">
        {/* HEADER */}

        <div className="att-page-header timetable-header">
          <div className="att-page-heading">
            <div className="att-eyebrow">
              <CalendarDays size={14} />
              Academic Management
            </div>

            <h1 className="att-page-title">Timetable Management</h1>

            <p className="att-page-description">
              Organize class schedules, teachers, subjects, classrooms and
              academic sessions.
            </p>
          </div>

          <div className="timetable-header-actions">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={loadPageData}
              disabled={loading}
            >
              <RefreshCw
                size={16}
                className={loading ? "timetable-spin" : ""}
              />
              Refresh
            </button>

            <TimetableGenerator onGenerated={handleGeneratedPreview} />

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={17} />
              Add Timetable
            </button>
          </div>
        </div>

        {/* GENERATED TIMETABLE PREVIEW */}

        {generatedPreview.length > 0 && (
          <div className="att-card" style={{ marginBottom: 24 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16,
                padding: 20,
                borderBottom: "1px solid #e5e7eb",
              }}
            >
              <div>
                <h2 style={{ margin: 0 }}>Generated Timetable Preview</h2>

                <p
                  style={{
                    margin: "6px 0 0",
                    color: "#64748b",
                  }}
                >
                  Review the generated timetable before publishing it.
                </p>

                <strong
                  style={{
                    display: "block",
                    marginTop: 8,
                  }}
                >
                  {generatedPreview.length} Generated Entries
                </strong>

                <small
                  style={{
                    display: "block",
                    marginTop: 5,
                    color: "#64748b",
                  }}
                >
                  Version: {generatedVersionId}
                </small>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  disabled={savingPreview}
                  onClick={handleClearGeneratedPreview}
                >
                  <X size={16} />
                  Clear Preview
                </button>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  disabled={savingPreview || !generatedVersionId}
                  onClick={handlePublishGeneratedTimetable}
                >
                  {savingPreview ? (
                    <>
                      <RefreshCw size={16} className="timetable-spin" />
                      Publishing...
                    </>
                  ) : (
                    <>
                      <CalendarCheck size={16} />
                      Publish Timetable
                    </>
                  )}
                </button>
              </div>
            </div>

            <div
              style={{
                padding: 20,
                overflowX: "auto",
              }}
            >
              <table className="att-table timetable-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Period</th>
                    <th>Time</th>
                    <th>Subject</th>
                    <th>Type</th>
                    <th>Teacher</th>
                    <th>Course</th>
                    <th>Section</th>
                    <th>Classroom</th>
                  </tr>
                </thead>

                <tbody>
                  {generatedPreview
                    .slice()
                    .sort((a, b) => {
                      const dayOrder =
                        days.indexOf(a.day) - days.indexOf(b.day);

                      if (dayOrder !== 0) return dayOrder;

                      return String(a.startTime || "").localeCompare(
                        String(b.startTime || ""),
                      );
                    })
                    .map((item, index) => (
                      <tr key={item.timetableId || index}>
                        <td>
                          <span
                            className={`timetable-day-badge ${
                              dayColors[
                                item.day?.charAt(0).toUpperCase() +
                                  item.day?.slice(1).toLowerCase()
                              ] || ""
                            }`}
                          >
                            {item.day}
                          </span>
                        </td>

                        <td>P{item.period}</td>

                        <td>
                          {item.startTime} - {item.endTime}
                        </td>

                        <td>{getSubjectName(item)}</td>

                        <td>
                          <span className="timetable-semester">
                            {item.subjectType || "Theory"}
                          </span>
                        </td>

                        <td>{getTeacherName(item)}</td>

                        <td>{getCourseName(item)}</td>

                        <td>{getSectionName(item)}</td>

                        <td>{item.classroomName || getClassroomName(item)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ALERTS */}

        {error && !showModal && (
          <div className="att-alert att-alert-danger timetable-alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && !showModal && (
          <div className="att-alert att-alert-success timetable-alert">
            <CalendarCheck size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* STATISTICS */}

        <div className="att-stats-grid timetable-stats">
          <div className="att-stat-card timetable-stat-card">
            <div className="timetable-stat-content">
              <span className="att-stat-label">Total Entries</span>

              <strong className="att-stat-value">{timetable.length}</strong>

              <span className="timetable-stat-note">All scheduled classes</span>
            </div>

            <div className="att-stat-icon timetable-icon-purple">
              <CalendarDays size={21} />
            </div>
          </div>

          <div className="att-stat-card timetable-stat-card">
            <div className="timetable-stat-content">
              <span className="att-stat-label">Active Entries</span>

              <strong className="att-stat-value">{activeEntries}</strong>

              <span className="timetable-stat-note">
                Currently active schedules
              </span>
            </div>

            <div className="att-stat-icon timetable-icon-green">
              <CalendarCheck size={21} />
            </div>
          </div>

          <div className="att-stat-card timetable-stat-card">
            <div className="timetable-stat-content">
              <span className="att-stat-label">Today's Schedule</span>

              <strong className="att-stat-value">{todaySchedule}</strong>

              <span className="timetable-stat-note">
                Classes scheduled today
              </span>
            </div>

            <div className="att-stat-icon timetable-icon-blue">
              <Clock size={21} />
            </div>
          </div>

          <div className="att-stat-card timetable-stat-card">
            <div className="timetable-stat-content">
              <span className="att-stat-label">Inactive Entries</span>

              <strong className="att-stat-value">{inactiveEntries}</strong>

              <span className="timetable-stat-note">Inactive schedules</span>
            </div>

            <div className="att-stat-icon timetable-icon-orange">
              <AlertCircle size={21} />
            </div>
          </div>
        </div>

        {/* FILTERS */}

        <div className="att-card timetable-filter-card">
          <div className="timetable-filter-heading">
            <div>
              <h3>Find Schedule</h3>
              <p>Search and filter timetable entries</p>
            </div>
          </div>

          <div className="timetable-filters">
            <div className="att-search timetable-search">
              <Search size={17} />

              <input
                type="text"
                placeholder="Search teacher, subject, course, classroom..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  className="timetable-clear-search"
                  onClick={() => setSearch("")}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="timetable-filter-select">
              <CalendarDays size={16} />

              <select
                value={dayFilter}
                onChange={(e) => setDayFilter(e.target.value)}
              >
                <option value="">All Days</option>

                {days.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>

              <ChevronDown size={15} />
            </div>

            <div className="timetable-filter-select">
              <CalendarCheck size={16} />

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

              <ChevronDown size={15} />
            </div>

            {(search || dayFilter || statusFilter) && (
              <button
                type="button"
                className="timetable-reset-filter"
                onClick={() => {
                  setSearch("");
                  setDayFilter("");
                  setStatusFilter("");
                }}
              >
                <X size={15} />
                Clear
              </button>
            )}
          </div>
        </div>

        {/* TABLE */}

        <div className="att-table-card timetable-table-card">
          <div className="att-table-header timetable-table-header">
            <div>
              <h3>Timetable Entries</h3>
              <p>Manage weekly class schedules</p>
            </div>

            <span className="timetable-count-badge">
              {filteredTimetable.length}{" "}
              {filteredTimetable.length === 1 ? "Entry" : "Entries"}
            </span>
          </div>

          <div className="att-table-container timetable-table-container">
            {loading ? (
              <div className="timetable-loading">
                <RefreshCw size={22} className="timetable-spin" />
                <p>Loading timetable...</p>
              </div>
            ) : filteredTimetable.length === 0 ? (
              <div className="timetable-empty-state">
                <div className="timetable-empty-icon">
                  <CalendarDays size={30} />
                </div>

                <h3>No timetable entries found</h3>

                <p>
                  {search || dayFilter || statusFilter
                    ? "Try changing your search or filters."
                    : "Create your first timetable entry to get started."}
                </p>

                {!search && !dayFilter && !statusFilter && (
                  <button
                    type="button"
                    className="att-btn att-btn-primary"
                    onClick={openCreateModal}
                  >
                    <Plus size={16} />
                    Create Timetable
                  </button>
                )}
              </div>
            ) : (
              <table className="att-table timetable-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Period</th>
                    <th>Time</th>
                    <th>Subject</th>
                    <th>Teacher</th>
                    <th>Course</th>
                    <th>Section</th>
                    <th>Classroom</th>
                    <th>Semester</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredTimetable.map((item) => (
                    <tr key={item.timetableId}>
                      <td>
                        <span
                          className={`timetable-day-badge ${
                            dayColors[
                              item.day?.charAt(0).toUpperCase() +
                                item.day?.slice(1).toLowerCase()
                            ] || ""
                          }`}
                        >
                          {item.day}
                        </span>
                      </td>

                      <td>
                        <span className="timetable-period">P{item.period}</span>
                      </td>

                      <td>
                        <div className="timetable-time">
                          <Clock size={14} />
                          <span>
                            {item.startTime} - {item.endTime}
                          </span>
                        </div>
                      </td>

                      <td>
                        <div className="timetable-subject-cell">
                          <div className="timetable-subject-icon">
                            <BookOpen size={16} />
                          </div>

                          <span>{getSubjectName(item)}</span>
                        </div>
                      </td>

                      <td>
                        <div className="timetable-teacher-cell">
                          <div className="timetable-avatar">
                            {getTeacherName(item).charAt(0).toUpperCase()}
                          </div>

                          <span>{getTeacherName(item)}</span>
                        </div>
                      </td>

                      <td>{getCourseName(item)}</td>

                      <td>
                        <span className="timetable-section-badge">
                          {getSectionName(item)}
                        </span>
                      </td>

                      <td>
                        <div className="timetable-classroom">
                          <MapPin size={14} />
                          {getClassroomName(item)}
                        </div>
                      </td>

                      <td>
                        <span className="timetable-semester">
                          {getSemesterName(item)}
                        </span>
                      </td>

                      <td>
                        <span
                          className={`att-badge ${
                            item.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          }`}
                        >
                          <span className="timetable-status-dot" />

                          {item.status === "active" ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td>
                        <div className="timetable-actions">
                          <button
                            type="button"
                            className="att-icon-btn timetable-edit-btn"
                            title="Edit timetable"
                            onClick={() => openEditModal(item)}
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            className="att-icon-btn timetable-delete-btn"
                            title="Delete timetable"
                            onClick={() => handleDelete(item.timetableId)}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}

      {showModal && (
        <div className="timetable-modal-overlay" onClick={closeModal}>
          <div className="timetable-modal" onClick={(e) => e.stopPropagation()}>
            <div className="timetable-modal-header">
              <div className="timetable-modal-title-area">
                <div className="timetable-modal-icon">
                  <CalendarDays size={21} />
                </div>

                <div>
                  <h2>{editingId ? "Edit Timetable" : "Create Timetable"}</h2>

                  <p>
                    {editingId
                      ? "Update the existing class schedule"
                      : "Add a new class schedule to the system"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="timetable-modal-close"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={19} />
              </button>
            </div>

            {error && (
              <div className="att-alert att-alert-danger timetable-modal-alert">
                <AlertCircle size={17} />
                <span>{error}</span>
              </div>
            )}

            <form className="timetable-modal-form" onSubmit={handleSubmit}>
              {/* SCHEDULE INFORMATION */}

              <div className="timetable-form-section">
                <div className="timetable-form-section-title">
                  <CalendarDays size={17} />
                  <h3>Schedule Information</h3>
                </div>

                <div className="timetable-form-grid">
                  <div className="att-form-group">
                    <label className="att-label">
                      Day <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="day"
                      value={form.day}
                      onChange={handleChange}
                      required
                    >
                      {days.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Period <span>*</span>
                    </label>

                    <input
                      className="att-input"
                      type="number"
                      name="period"
                      min="1"
                      max="20"
                      value={form.period}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Start Time <span>*</span>
                    </label>

                    <input
                      className="att-input"
                      type="time"
                      name="startTime"
                      value={form.startTime}
                      onChange={handleChange}
                      required
                    />
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      End Time <span>*</span>
                    </label>

                    <input
                      className="att-input"
                      type="time"
                      name="endTime"
                      value={form.endTime}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* TEACHING INFORMATION */}

              <div className="timetable-form-section">
                <div className="timetable-form-section-title">
                  <Users size={17} />
                  <h3>Teaching Assignment</h3>
                </div>

                <div className="timetable-form-grid">
                  <div className="att-form-group">
                    <label className="att-label">
                      Teacher <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="teacherId"
                      value={form.teacherId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Teacher</option>

                      {teachers.map((teacher) => (
                        <option
                          key={teacher.teacherId || teacher.id}
                          value={teacher.teacherId || teacher.id}
                        >
                          {teacher.name ||
                            teacher.fullName ||
                            teacher.email ||
                            teacher.teacherId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Subject <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="subjectId"
                      value={form.subjectId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Subject</option>

                      {subjects.map((subject) => (
                        <option
                          key={subject.subjectId || subject.id}
                          value={subject.subjectId || subject.id}
                        >
                          {subject.code
                            ? `${subject.code} - ${subject.name}`
                            : subject.name ||
                              subject.subjectName ||
                              subject.subjectId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Course <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="courseId"
                      value={form.courseId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Course</option>

                      {courses.map((course) => (
                        <option
                          key={course.courseId || course.id}
                          value={course.courseId || course.id}
                        >
                          {course.code
                            ? `${course.code} - ${course.name}`
                            : course.name ||
                              course.courseName ||
                              course.code ||
                              course.courseId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Section <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="sectionId"
                      value={form.sectionId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Section</option>

                      {sections.map((section) => (
                        <option
                          key={section.sectionId || section.id}
                          value={section.sectionId || section.id}
                        >
                          {section.code
                            ? `${section.code} - ${section.name}`
                            : section.name ||
                              section.sectionName ||
                              section.code ||
                              section.sectionId}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* CLASSROOM AND ACADEMIC */}

              <div className="timetable-form-section">
                <div className="timetable-form-section-title">
                  <GraduationCap size={17} />
                  <h3>Academic & Classroom Details</h3>
                </div>

                <div className="timetable-form-grid">
                  <div className="att-form-group">
                    <label className="att-label">
                      Classroom <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="classroomId"
                      value={form.classroomId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Classroom</option>

                      {classrooms.map((classroom) => (
                        <option
                          key={classroom.classroomId || classroom.id}
                          value={classroom.classroomId || classroom.id}
                        >
                          {classroom.name
                            ? classroom.roomNumber
                              ? `${classroom.name} (${classroom.roomNumber})`
                              : classroom.name
                            : classroom.roomNumber || classroom.classroomId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Academic Year <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="academicYearId"
                      value={form.academicYearId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Academic Year</option>

                      {academicYears.map((year) => (
                        <option
                          key={year.academicYearId || year.id}
                          value={year.academicYearId || year.id}
                        >
                          {year.name ||
                            year.year ||
                            year.academicYear ||
                            year.academicYearId}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="att-form-group">
                    <label className="att-label">
                      Semester <span>*</span>
                    </label>

                    <select
                      className="att-input timetable-form-select"
                      name="semesterId"
                      value={form.semesterId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Semester</option>

                      {semesters.map((semester) => (
                        <option
                          key={semester.semesterId || semester.id}
                          value={semester.semesterId || semester.id}
                        >
                          {semester.name ||
                            semester.semesterNumber ||
                            semester.semester ||
                            semester.semesterId}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* FOOTER */}

              <div className="timetable-modal-footer">
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="att-btn att-btn-primary timetable-submit-btn"
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <RefreshCw size={16} className="timetable-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CalendarCheck size={16} />
                      {editingId ? "Update Timetable" : "Create Timetable"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Timetable;
