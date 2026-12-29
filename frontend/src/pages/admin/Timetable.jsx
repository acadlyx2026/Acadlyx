import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  RefreshCw,
  X,
  CalendarDays,
} from "lucide-react";

import api from "../../services/api";

function Timetable() {
  const [timetable, setTimetable] = useState([]);

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [academicYears, setAcademicYears] =
    useState([]);
  const [semesters, setSemesters] = useState([]);

  const [search, setSearch] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [statusFilter, setStatusFilter] =
    useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] =
    useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [showModal, setShowModal] =
    useState(false);
  const [editingEntry, setEditingEntry] =
    useState(null);

  const [formData, setFormData] = useState({
    day: "",
    period: "",
    startTime: "",
    endTime: "",
    teacherId: "",
    subjectId: "",
    courseId: "",
    sectionId: "",
    classroomId: "",
    academicYearId: "",
    semesterId: "",
    status: "active",
  });

  // ============================================================
  // FETCH TIMETABLE
  // ============================================================

  const fetchTimetable = async (
    isRefresh = false
  ) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get(
        "/admin/timetable"
      );

      const data = response.data;

      setTimetable(
        data.timetable ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load timetable:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load timetable."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ============================================================
  // FETCH MASTER DATA
  // ============================================================

  const fetchTeachers = async () => {
    try {
      const response = await api.get(
        "/admin/teachers"
      );

      const data = response.data;

      setTeachers(
        data.teachers ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load teachers:",
        err
      );
    }
  };

  const fetchSubjects = async () => {
    try {
      const response = await api.get(
        "/admin/subjects"
      );

      const data = response.data;

      setSubjects(
        data.subjects ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load subjects:",
        err
      );
    }
  };

  const fetchCourses = async () => {
    try {
      const response = await api.get(
        "/admin/courses"
      );

      const data = response.data;

      setCourses(
        data.courses ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load courses:",
        err
      );
    }
  };

  const fetchSections = async () => {
    try {
      const response = await api.get(
        "/admin/sections"
      );

      const data = response.data;

      setSections(
        data.sections ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load sections:",
        err
      );
    }
  };

  const fetchClassrooms = async () => {
    try {
      const response = await api.get(
        "/admin/classrooms"
      );

      const data = response.data;

      setClassrooms(
        data.classrooms ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load classrooms:",
        err
      );
    }
  };

  const fetchAcademicYears = async () => {
    try {
      const response = await api.get(
        "/admin/academic-years"
      );

      const data = response.data;

      setAcademicYears(
        data.academicYears ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load academic years:",
        err
      );
    }
  };

  const fetchSemesters = async () => {
    try {
      const response = await api.get(
        "/admin/semesters"
      );

      const data = response.data;

      setSemesters(
        data.semesters ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load semesters:",
        err
      );
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    fetchTimetable();
    fetchTeachers();
    fetchSubjects();
    fetchCourses();
    fetchSections();
    fetchClassrooms();
    fetchAcademicYears();
    fetchSemesters();
  }, []);

  // ============================================================
  // LOOKUP HELPERS
  // ============================================================

  const getTeacherName = (teacherId) => {
    const teacher = teachers.find(
      (item) =>
        String(item.teacherId) ===
        String(teacherId)
    );

    if (!teacher) return "—";

    return (
      teacher.name ||
      teacher.fullName ||
      teacher.userName ||
      "—"
    );
  };

  const getSubjectName = (subjectId) => {
    const subject = subjects.find(
      (item) =>
        String(item.subjectId) ===
        String(subjectId)
    );

    return subject?.name || "—";
  };

  const getSubjectCode = (subjectId) => {
    const subject = subjects.find(
      (item) =>
        String(item.subjectId) ===
        String(subjectId)
    );

    return subject?.code || "";
  };

  const getCourseName = (courseId) => {
    const course = courses.find(
      (item) =>
        String(item.courseId) ===
        String(courseId)
    );

    return course?.name || "—";
  };

  const getSectionName = (sectionId) => {
    const section = sections.find(
      (item) =>
        String(item.sectionId) ===
        String(sectionId)
    );

    return section?.name || "—";
  };

  const getClassroomName = (
    classroomId
  ) => {
    const classroom = classrooms.find(
      (item) =>
        String(item.classroomId) ===
        String(classroomId)
    );

    if (!classroom) return "—";

    return (
      classroom.roomNumber ||
      classroom.name ||
      "—"
    );
  };

  const getAcademicYearName = (
    academicYearId
  ) => {
    const year = academicYears.find(
      (item) =>
        String(item.academicYearId) ===
        String(academicYearId)
    );

    return year?.name || "—";
  };

  const getSemesterName = (semesterId) => {
    const semester = semesters.find(
      (item) =>
        String(item.semesterId) ===
        String(semesterId)
    );

    return semester?.name || "—";
  };

  // ============================================================
  // FILTER
  // ============================================================

  const filteredTimetable = useMemo(() => {
    const query =
      search.trim().toLowerCase();

    return timetable.filter((entry) => {
      const teacherName =
        getTeacherName(
          entry.teacherId
        );

      const subjectName =
        getSubjectName(
          entry.subjectId
        );

      const subjectCode =
        getSubjectCode(
          entry.subjectId
        );

      const sectionName =
        getSectionName(
          entry.sectionId
        );

      const classroomName =
        getClassroomName(
          entry.classroomId
        );

      const courseName =
        getCourseName(
          entry.courseId
        );

      const matchesSearch =
        !query ||
        [
          teacherName,
          subjectName,
          subjectCode,
          sectionName,
          classroomName,
          courseName,
          entry.day,
          entry.timetableId,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value)
              .toLowerCase()
              .includes(query)
          );

      const matchesDay =
        !dayFilter ||
        entry.day === dayFilter;

      const status = String(
        entry.status || "active"
      ).toLowerCase();

      const matchesStatus =
        statusFilter === "all" ||
        status === statusFilter;

      return (
        matchesSearch &&
        matchesDay &&
        matchesStatus
      );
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

  // ============================================================
  // STATISTICS
  // ============================================================

  const activeCount = timetable.filter(
    (entry) =>
      String(
        entry.status || "active"
      ).toLowerCase() === "active"
  ).length;

  const inactiveCount =
    timetable.length - activeCount;

  // ============================================================
  // FORM
  // ============================================================

  const resetForm = () => {
    setFormData({
      day: "",
      period: "",
      startTime: "",
      endTime: "",
      teacherId: "",
      subjectId: "",
      courseId: "",
      sectionId: "",
      classroomId: "",
      academicYearId: "",
      semesterId: "",
      status: "active",
    });

    setFormError("");
  };

  const openAddModal = () => {
    setEditingEntry(null);
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (entry) => {
    setEditingEntry(entry);

    setFormData({
      day: entry.day || "",
      period:
        entry.period !== undefined &&
        entry.period !== null
          ? String(entry.period)
          : "",
      startTime:
        entry.startTime || "",
      endTime: entry.endTime || "",
      teacherId:
        entry.teacherId || "",
      subjectId:
        entry.subjectId || "",
      courseId:
        entry.courseId || "",
      sectionId:
        entry.sectionId || "",
      classroomId:
        entry.classroomId || "",
      academicYearId:
        entry.academicYearId || "",
      semesterId:
        entry.semesterId || "",
      status:
        entry.status || "active",
    });

    setFormError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingEntry(null);
    resetForm();
  };

  const handleChange = (event) => {
    const {
      name,
      value,
    } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };

  // ============================================================
  // SAVE TIMETABLE
  // ============================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");

    if (
      !formData.day ||
      !formData.period ||
      !formData.startTime ||
      !formData.endTime ||
      !formData.teacherId ||
      !formData.subjectId ||
      !formData.courseId ||
      !formData.sectionId ||
      !formData.classroomId ||
      !formData.academicYearId ||
      !formData.semesterId
    ) {
      setFormError(
        "Please fill in all required fields."
      );
      return;
    }

    if (
      formData.endTime <=
      formData.startTime
    ) {
      setFormError(
        "End time must be later than start time."
      );
      return;
    }

    const payload = {
      ...formData,
      period: Number(
        formData.period
      ),
    };

    try {
      setSaving(true);

      if (editingEntry) {
        await api.put(
          `/admin/timetable/${editingEntry.timetableId}`,
          payload
        );
      } else {
        await api.post(
          "/admin/timetable",
          payload
        );
      }

      closeModal();

      await fetchTimetable(true);
    } catch (err) {
      console.error(
        "Failed to save timetable:",
        err
      );

      setFormError(
        err.response?.data?.message ||
          "Failed to save timetable."
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // TOGGLE STATUS
  // ============================================================

  const handleStatusToggle = async (
    entry
  ) => {
    const currentStatus =
      String(
        entry.status || "active"
      ).toLowerCase();

    const nextStatus =
      currentStatus === "active"
        ? "inactive"
        : "active";

    try {
      setError("");

      await api.put(
        `/admin/timetable/${entry.timetableId}/status`,
        {
          status: nextStatus,
        }
      );

      await fetchTimetable(true);
    } catch (err) {
      console.error(
        "Failed to update timetable status:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to update timetable status."
      );
    }
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="management-page">

      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="page-header">
        <div>
          <h1>Timetable</h1>

          <p>
            Manage class schedules and
            timetable entries.
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "10px",
          }}
        >
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              fetchTimetable(true)
            }
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={
                refreshing
                  ? "spin"
                  : ""
              }
            />

            {refreshing
              ? "Refreshing..."
              : "Refresh"}
          </button>

          <button
            type="button"
            className="primary-btn"
            onClick={openAddModal}
          >
            <Plus size={18} />
            Add Timetable
          </button>
        </div>
      </div>

      {/* ======================================================
          STATISTICS
      ======================================================= */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Total Timetable Entries
              </span>

              <h2>
                {timetable.length}
              </h2>
            </div>

            <div className="stat-icon">
              <CalendarDays
                size={21}
              />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Active</span>
              <h2>{activeCount}</h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Inactive</span>
              <h2>{inactiveCount}</h2>
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================
          FILTERS
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="teachers-filters">

          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search teacher, subject, course, section or classroom..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />
          </div>

          <select
            value={dayFilter}
            onChange={(event) =>
              setDayFilter(
                event.target.value
              )
            }
          >
            <option value="">
              All Days
            </option>

            <option value="Monday">
              Monday
            </option>

            <option value="Tuesday">
              Tuesday
            </option>

            <option value="Wednesday">
              Wednesday
            </option>

            <option value="Thursday">
              Thursday
            </option>

            <option value="Friday">
              Friday
            </option>

            <option value="Saturday">
              Saturday
            </option>

            <option value="Sunday">
              Sunday
            </option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value
              )
            }
          >
            <option value="all">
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

      </section>

      {/* ======================================================
          ERROR
      ======================================================= */}

      {error && (
        <div className="page-error">
          {error}
        </div>
      )}

      {/* ======================================================
          TABLE
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="panel-header">
          <div>
            <h3>Timetable Entries</h3>

            <p>
              {filteredTimetable.length} timetable
              {filteredTimetable.length !== 1
                ? " entries"
                : " entry"}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading timetable...
          </div>
        ) : filteredTimetable.length ===
          0 ? (
          <div className="empty-dashboard-state">
            <CalendarDays
              size={35}
            />

            <h4>
              No timetable entries found
            </h4>

            <p>
              Add a timetable entry to
              schedule a class.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">

            <table className="data-table">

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
                  <th>Academic Year</th>
                  <th>Semester</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredTimetable.map(
                  (entry) => {
                    const status =
                      String(
                        entry.status ||
                          "active"
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          entry.timetableId
                        }
                      >

                        <td>
                          <strong>
                            {entry.day ||
                              "—"}
                          </strong>
                        </td>

                        <td>
                          {entry.period ??
                            "—"}
                        </td>

                        <td>
                          {entry.startTime ||
                            "—"}
                          {" - "}
                          {entry.endTime ||
                            "—"}
                        </td>

                        <td>
                          <div>
                            <strong>
                              {getSubjectName(
                                entry.subjectId
                              )}
                            </strong>

                            {getSubjectCode(
                              entry.subjectId
                            ) && (
                              <small
                                style={{
                                  display:
                                    "block",
                                  opacity:
                                    0.65,
                                  marginTop:
                                    "3px",
                                }}
                              >
                                {getSubjectCode(
                                  entry.subjectId
                                )}
                              </small>
                            )}
                          </div>
                        </td>

                        <td>
                          {getTeacherName(
                            entry.teacherId
                          )}
                        </td>

                        <td>
                          {getCourseName(
                            entry.courseId
                          )}
                        </td>

                        <td>
                          {getSectionName(
                            entry.sectionId
                          )}
                        </td>

                        <td>
                          {getClassroomName(
                            entry.classroomId
                          )}
                        </td>

                        <td>
                          {getAcademicYearName(
                            entry.academicYearId
                          )}
                        </td>

                        <td>
                          {getSemesterName(
                            entry.semesterId
                          )}
                        </td>

                        <td>
                          <span
                            className={`status-badge ${
                              status ===
                              "active"
                                ? "active"
                                : "inactive"
                            }`}
                          >
                            {status ===
                            "active"
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </td>

                        <td>
                          <div className="action-buttons">

                            <button
                              type="button"
                              className="icon-btn"
                              title="Edit"
                              onClick={() =>
                                openEditModal(
                                  entry
                                )
                              }
                            >
                              <Pencil
                                size={17}
                              />
                            </button>

                            <button
                              type="button"
                              className={`status-action-btn ${
                                status ===
                                "active"
                                  ? "danger"
                                  : ""
                              }`}
                              title={
                                status ===
                                "active"
                                  ? "Deactivate"
                                  : "Activate"
                              }
                              onClick={() =>
                                handleStatusToggle(
                                  entry
                                )
                              }
                            >
                              {status ===
                              "active"
                                ? "Deactivate"
                                : "Activate"}
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  }
                )}
              </tbody>

            </table>

          </div>
        )}

      </section>

      {/* ======================================================
          ADD / EDIT MODAL
      ======================================================= */}

      {showModal && (
        <div className="modal-overlay">

          <div className="modal">

            <div className="modal-header">

              <div>
                <h2>
                  {editingEntry
                    ? "Edit Timetable"
                    : "Add Timetable"}
                </h2>

                <p>
                  Create a class timetable
                  entry.
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={20} />
              </button>

            </div>

            {formError && (
              <div className="form-error">
                {formError}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
            >

              <div className="form-grid">

                {/* Day */}

                <div className="form-group">
                  <label>
                    Day
                  </label>

                  <select
                    name="day"
                    value={
                      formData.day
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Day
                    </option>

                    <option value="Monday">
                      Monday
                    </option>

                    <option value="Tuesday">
                      Tuesday
                    </option>

                    <option value="Wednesday">
                      Wednesday
                    </option>

                    <option value="Thursday">
                      Thursday
                    </option>

                    <option value="Friday">
                      Friday
                    </option>

                    <option value="Saturday">
                      Saturday
                    </option>

                    <option value="Sunday">
                      Sunday
                    </option>
                  </select>
                </div>

                {/* Period */}

                <div className="form-group">
                  <label>
                    Period
                  </label>

                  <input
                    type="number"
                    name="period"
                    min="1"
                    placeholder="Period number"
                    value={
                      formData.period
                    }
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                {/* Start Time */}

                <div className="form-group">
                  <label>
                    Start Time
                  </label>

                  <input
                    type="time"
                    name="startTime"
                    value={
                      formData.startTime
                    }
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                {/* End Time */}

                <div className="form-group">
                  <label>
                    End Time
                  </label>

                  <input
                    type="time"
                    name="endTime"
                    value={
                      formData.endTime
                    }
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                {/* Teacher */}

                <div className="form-group">
                  <label>
                    Teacher
                  </label>

                  <select
                    name="teacherId"
                    value={
                      formData.teacherId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Teacher
                    </option>

                    {teachers.map(
                      (teacher) => (
                        <option
                          key={
                            teacher.teacherId
                          }
                          value={
                            teacher.teacherId
                          }
                        >
                          {teacher.name ||
                            teacher.fullName ||
                            teacher.userName ||
                            teacher.teacherId}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Subject */}

                <div className="form-group">
                  <label>
                    Subject
                  </label>

                  <select
                    name="subjectId"
                    value={
                      formData.subjectId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Subject
                    </option>

                    {subjects.map(
                      (subject) => (
                        <option
                          key={
                            subject.subjectId
                          }
                          value={
                            subject.subjectId
                          }
                        >
                          {subject.code
                            ? `${subject.code} - ${subject.name}`
                            : subject.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Course */}

                <div className="form-group">
                  <label>
                    Course
                  </label>

                  <select
                    name="courseId"
                    value={
                      formData.courseId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Course
                    </option>

                    {courses.map(
                      (course) => (
                        <option
                          key={
                            course.courseId
                          }
                          value={
                            course.courseId
                          }
                        >
                          {course.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Section */}

                <div className="form-group">
                  <label>
                    Section
                  </label>

                  <select
                    name="sectionId"
                    value={
                      formData.sectionId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Section
                    </option>

                    {sections.map(
                      (section) => (
                        <option
                          key={
                            section.sectionId
                          }
                          value={
                            section.sectionId
                          }
                        >
                          {section.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Classroom */}

                <div className="form-group">
                  <label>
                    Classroom
                  </label>

                  <select
                    name="classroomId"
                    value={
                      formData.classroomId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Classroom
                    </option>

                    {classrooms.map(
                      (classroom) => (
                        <option
                          key={
                            classroom.classroomId
                          }
                          value={
                            classroom.classroomId
                          }
                        >
                          {classroom.roomNumber
                            ? `${classroom.roomNumber}${
                                classroom.name
                                  ? ` - ${classroom.name}`
                                  : ""
                              }`
                            : classroom.name ||
                              classroom.classroomId}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Academic Year */}

                <div className="form-group">
                  <label>
                    Academic Year
                  </label>

                  <select
                    name="academicYearId"
                    value={
                      formData.academicYearId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Academic Year
                    </option>

                    {academicYears.map(
                      (year) => (
                        <option
                          key={
                            year.academicYearId
                          }
                          value={
                            year.academicYearId
                          }
                        >
                          {year.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Semester */}

                <div className="form-group">
                  <label>
                    Semester
                  </label>

                  <select
                    name="semesterId"
                    value={
                      formData.semesterId
                    }
                    onChange={
                      handleChange
                    }
                    required
                  >
                    <option value="">
                      Select Semester
                    </option>

                    {semesters.map(
                      (semester) => (
                        <option
                          key={
                            semester.semesterId
                          }
                          value={
                            semester.semesterId
                          }
                        >
                          {semester.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Status */}

                <div className="form-group">
                  <label>
                    Status
                  </label>

                  <select
                    name="status"
                    value={
                      formData.status
                    }
                    onChange={
                      handleChange
                    }
                  >
                    <option value="active">
                      Active
                    </option>

                    <option value="inactive">
                      Inactive
                    </option>
                  </select>
                </div>

              </div>

              {/* Actions */}

              <div className="modal-actions">

                <button
                  type="button"
                  className="secondary-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingEntry
                    ? "Update Timetable"
                    : "Add Timetable"}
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