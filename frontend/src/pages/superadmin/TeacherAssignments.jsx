import { useEffect, useMemo, useState } from "react";
import {
  UserCheck,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  Users,
  BookOpen,
  GraduationCap,
  CalendarDays,
  Layers,
} from "lucide-react";

import api from "../../services/api";

const emptyForm = {
  teacherId: "",
  subjectId: "",
  sectionId: "",
  courseId: "",
  academicYearId: "",
  semesterId: "",
};

function TeacherAssignments() {
  const [assignments, setAssignments] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [sections, setSections] = useState([]);
  const [courses, setCourses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [search, setSearch] = useState("");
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

  // ==============================
  // LOAD DATA
  // ==============================

  const loadPageData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        assignmentsResponse,
        teachersResponse,
        subjectsResponse,
        sectionsResponse,
        coursesResponse,
        academicYearsResponse,
        semestersResponse,
      ] = await Promise.all([
        api.get("/superadmin/teacher-assignments"),
        api.get("/superadmin/teachers"),
        api.get("/superadmin/subjects"),
        api.get("/superadmin/sections"),
        api.get("/superadmin/courses"),
        api.get("/superadmin/academic-years"),
        api.get("/superadmin/semesters"),
      ]);

      const responses = [
        assignmentsResponse,
        teachersResponse,
        subjectsResponse,
        sectionsResponse,
        coursesResponse,
        academicYearsResponse,
        semestersResponse,
      ];

      const failedResponse = responses.find(
        (response) => response.data?.success === false
      );

      if (failedResponse) {
        throw new Error(
          failedResponse.data?.message ||
            "Failed to load teacher assignment data."
        );
      }

      const readList = (response, legacyKey) => {
        const body = response?.data || {};
        const records = body.data ?? body[legacyKey] ?? [];

        return Array.isArray(records) ? records : [];
      };

      setAssignments(
        readList(assignmentsResponse, "assignments")
      );

      setTeachers(
        readList(teachersResponse, "teachers")
      );

      setSubjects(
        readList(subjectsResponse, "subjects")
      );

      setSections(
        readList(sectionsResponse, "sections")
      );

      setCourses(
        readList(coursesResponse, "courses")
      );

      setAcademicYears(
        readList(academicYearsResponse, "academicYears")
      );

      setSemesters(
        readList(semestersResponse, "semesters")
      );
    } catch (err) {
      console.error("Teacher assignments loading error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load teacher assignments."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==============================
  // FILTERING
  // ==============================

  const filteredAssignments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return assignments.filter((assignment) => {
      const teacher = teachers.find(
        (item) => item.teacherId === assignment.teacherId
      );

      const subject = subjects.find(
        (item) => item.subjectId === assignment.subjectId
      );

      const section = sections.find(
        (item) => item.sectionId === assignment.sectionId
      );

      const course = courses.find(
        (item) => item.courseId === assignment.courseId
      );

      const teacherName =
        assignment.teacherName || teacher?.name || "";

      const subjectName =
        assignment.subjectName || subject?.name || "";

      const subjectCode =
        assignment.subjectCode || subject?.code || "";

      const sectionName =
        assignment.sectionName || section?.name || "";

      const courseName =
        assignment.courseName ||
        course?.name ||
        course?.code ||
        "";

      const matchesSearch =
        !query ||
        teacherName.toLowerCase().includes(query) ||
        subjectName.toLowerCase().includes(query) ||
        subjectCode.toLowerCase().includes(query) ||
        sectionName.toLowerCase().includes(query) ||
        courseName.toLowerCase().includes(query);

      const matchesStatus =
        !statusFilter ||
        String(assignment.status || "").toLowerCase() ===
          statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [
    assignments,
    teachers,
    subjects,
    sections,
    courses,
    search,
    statusFilter,
  ]);

  // ==============================
  // MODAL
  // ==============================

  const openCreateModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const openEditModal = (assignment) => {
    setEditingId(assignment.assignmentId);

    setForm({
      teacherId: assignment.teacherId || "",
      subjectId: assignment.subjectId || "",
      sectionId: assignment.sectionId || "",
      courseId: assignment.courseId || "",
      academicYearId: assignment.academicYearId || "",
      semesterId: assignment.semesterId || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ==============================
  // CREATE / UPDATE
  // ==============================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const requiredFields = [
      ["teacherId", "Teacher"],
      ["subjectId", "Subject"],
      ["sectionId", "Section"],
      ["courseId", "Course"],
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
        teacherId: form.teacherId,
        subjectId: form.subjectId,
        sectionId: form.sectionId,
        courseId: form.courseId,
        academicYearId: form.academicYearId,
        semesterId: form.semesterId,
      };

      let response;

      if (editingId) {
        response = await api.put(
          `/superadmin/teacher-assignments/${editingId}`,
          payload
        );
      } else {
        response = await api.post(
          "/superadmin/teacher-assignments",
          payload
        );
      }

      const data = response.data;

      if (!data.success) {
        setError(
          data.message || "Failed to save assignment."
        );
        return;
      }

      setSuccess(
        editingId
          ? "Teacher assignment updated successfully."
          : "Teacher assignment created successfully."
      );

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadPageData();
    } catch (err) {
      console.error("Save teacher assignment error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to save teacher assignment."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==============================
  // STATUS
  // ==============================

  const handleStatusToggle = async (assignment) => {
    const newStatus =
      assignment.status === "active" ? "inactive" : "active";

    try {
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/superadmin/teacher-assignments/${assignment.assignmentId}/status`,
        {
          status: newStatus,
        }
      );

      const data = response.data;

      if (!data.success) {
        setError(
          data.message || "Failed to update assignment status."
        );
        return;
      }

      setSuccess(`Assignment ${newStatus} successfully.`);

      await loadPageData();
    } catch (err) {
      console.error("Assignment status error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to update assignment status."
      );
    }
  };

  // ==============================
  // DELETE
  // ==============================

  const handleDelete = async (assignmentId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this teacher assignment?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await api.delete(
        `/superadmin/teacher-assignments/${assignmentId}`
      );

      const data = response.data;

      if (!data.success) {
        setError(
          data.message || "Failed to delete assignment."
        );
        return;
      }

      setSuccess("Teacher assignment deleted successfully.");

      await loadPageData();
    } catch (err) {
      console.error("Delete assignment error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete assignment."
      );
    }
  };

  // ==============================
  // HELPERS
  // ==============================

  const getTeacherName = (assignment) => {
    if (assignment.teacherName) {
      return assignment.teacherName;
    }

    const teacher = teachers.find(
      (item) => item.teacherId === assignment.teacherId
    );

    return teacher?.name || assignment.teacherId || "—";
  };

  const getSubjectName = (assignment) => {
    if (assignment.subjectName) {
      return assignment.subjectName;
    }

    const subject = subjects.find(
      (item) => item.subjectId === assignment.subjectId
    );

    if (subject) {
      return subject.code
        ? `${subject.code} - ${subject.name}`
        : subject.name;
    }

    return assignment.subjectId || "—";
  };

  const getSectionName = (assignment) => {
    if (assignment.sectionName) {
      return assignment.sectionName;
    }

    const section = sections.find(
      (item) => item.sectionId === assignment.sectionId
    );

    return section?.name || assignment.sectionId || "—";
  };

  const getCourseName = (assignment) => {
    if (assignment.courseName) {
      return assignment.courseName;
    }

    const course = courses.find(
      (item) => item.courseId === assignment.courseId
    );

    return (
      course?.name ||
      course?.code ||
      assignment.courseId ||
      "—"
    );
  };

  const getAcademicYearName = (assignment) => {
    if (assignment.academicYearName) {
      return assignment.academicYearName;
    }

    const year = academicYears.find(
      (item) =>
        item.academicYearId === assignment.academicYearId
    );

    return (
      year?.name ||
      year?.year ||
      assignment.academicYearId ||
      "—"
    );
  };

  const getSemesterName = (assignment) => {
    if (assignment.semesterName) {
      return assignment.semesterName;
    }

    const semester = semesters.find(
      (item) => item.semesterId === assignment.semesterId
    );

    return (
      semester?.name ||
      semester?.semesterNumber ||
      assignment.semesterId ||
      "—"
    );
  };

  const activeAssignments = assignments.filter(
    (item) => item.status === "active"
  ).length;

  const inactiveAssignments = assignments.filter(
    (item) => item.status !== "active"
  ).length;

  // ==============================
  // UI
  // ==============================

  return (
    <div className="att-page">
      <div className="att-container">

        {/* PAGE HEADER */}
        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">
              ACADEMIC MANAGEMENT
            </span>

            <h1 className="att-page-title">
              Teacher Assignments
            </h1>

            <p className="att-page-description">
              Assign teachers to subjects, courses, sections,
              academic years and semesters.
            </p>
          </div>

          <div className="att-header-actions">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={loadPageData}
              disabled={loading}
            >
              <RefreshCw
                size={16}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={17} />
              Add Assignment
            </button>
          </div>
        </div>

        {/* ALERTS */}
        {error && !showModal && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && !showModal && (
          <div className="att-alert att-alert-success">
            <UserCheck size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* STATISTICS */}
        <div className="att-stats-grid">
          <div className="att-stat-card">
            <div className="att-stat-top">
              <div>
                <span className="att-stat-label">
                  Total Assignments
                </span>

                <h2 className="att-stat-value">
                  {assignments.length}
                </h2>
              </div>

              <div className="att-stat-icon">
                <UserCheck size={21} />
              </div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-top">
              <div>
                <span className="att-stat-label">
                  Active Assignments
                </span>

                <h2 className="att-stat-value">
                  {activeAssignments}
                </h2>
              </div>

              <div className="att-stat-icon att-stat-icon-green">
                <Users size={21} />
              </div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-top">
              <div>
                <span className="att-stat-label">
                  Inactive Assignments
                </span>

                <h2 className="att-stat-value">
                  {inactiveAssignments}
                </h2>
              </div>

              <div className="att-stat-icon att-stat-icon-orange">
                <Layers size={21} />
              </div>
            </div>
          </div>
        </div>

        {/* FILTERS */}
        <div className="att-card att-assignment-filter-card">
          <div className="att-assignment-filters">
            <div className="att-search-wrapper">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search teacher, subject, course or section..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              {search && (
                <button
                  type="button"
                  className="att-search-clear"
                  onClick={() => setSearch("")}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <select
              className="att-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* TABLE */}
        <div className="att-table-card">
          <div className="att-table-header">
            <div>
              <h3 className="att-card-title">
                <UserCheck size={19} />
                Assignment List
              </h3>

              <p className="att-card-description">
                {filteredAssignments.length} assignment
                {filteredAssignments.length !== 1 ? "s" : ""} found
              </p>
            </div>
          </div>

          <div className="att-table-container">
            {loading ? (
              <div className="att-table-loading">
                <RefreshCw size={22} className="animate-spin" />
                <span>Loading teacher assignments...</span>
              </div>
            ) : filteredAssignments.length === 0 ? (
              <div className="att-empty-state">
                <div className="att-empty-icon">
                  <UserCheck size={30} />
                </div>

                <h3>No teacher assignments found</h3>

                <p>
                  {search || statusFilter
                    ? "Try changing your search or filter."
                    : "Create your first assignment to connect teachers with their classes."}
                </p>

                {!search && !statusFilter && (
                  <button
                    className="att-btn att-btn-primary"
                    onClick={openCreateModal}
                  >
                    <Plus size={16} />
                    Create Assignment
                  </button>
                )}
              </div>
            ) : (
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Teacher</th>
                    <th>Subject</th>
                    <th>Course</th>
                    <th>Section</th>
                    <th>Academic Year</th>
                    <th>Semester</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredAssignments.map((assignment) => (
                    <tr key={assignment.assignmentId}>
                      <td>
                        <div className="att-assignment-teacher">
                          <div className="att-assignment-avatar">
                            <UserCheck size={17} />
                          </div>

                          <strong>
                            {getTeacherName(assignment)}
                          </strong>
                        </div>
                      </td>

                      <td>
                        <div className="att-assignment-subject">
                          <BookOpen size={15} />
                          <span>
                            {getSubjectName(assignment)}
                          </span>
                        </div>
                      </td>

                      <td>{getCourseName(assignment)}</td>

                      <td>
                        <span className="att-assignment-section">
                          {getSectionName(assignment)}
                        </span>
                      </td>

                      <td>
                        {getAcademicYearName(assignment)}
                      </td>

                      <td>
                        {getSemesterName(assignment)}
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`att-badge ${
                            assignment.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          } att-status-toggle`}
                          onClick={() => handleStatusToggle(assignment)}
                          title="Click to change status"
                        >
                          <span className="att-status-dot" />

                          {assignment.status === "active"
                            ? "Active"
                            : "Inactive"}
                        </button>
                      </td>

                      <td>
                        <div className="att-table-actions">
                          <button
                            type="button"
                            className="att-icon-btn"
                            title="Edit assignment"
                            onClick={() => openEditModal(assignment)}
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            className="att-icon-btn att-icon-btn-danger"
                            title="Delete assignment"
                            onClick={() =>
                              handleDelete(assignment.assignmentId)
                            }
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

        {/* CREATE / EDIT MODAL */}
        {showModal && (
          <div
            className="att-modal-overlay"
            onClick={closeModal}
          >
            <div
              className="att-modal att-assignment-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="att-modal-header">
                <div className="att-modal-heading">
                  <div className="att-modal-icon">
                    <UserCheck size={21} />
                  </div>

                  <div>
                    <h2>
                      {editingId
                        ? "Edit Teacher Assignment"
                        : "Create Teacher Assignment"}
                    </h2>

                    <p>
                      Assign a teacher to a subject and class.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="att-modal-close"
                  onClick={closeModal}
                  disabled={saving}
                >
                  <X size={20} />
                </button>
              </div>

              {error && (
                <div className="att-alert att-alert-danger">
                  <AlertCircle size={17} />
                  <span>{error}</span>
                </div>
              )}

              <form
                className="att-form"
                onSubmit={handleSubmit}
              >
                <div className="att-form-section">
                  <h3>
                    <Users size={17} />
                    Assignment Details
                  </h3>

                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">
                        Teacher <span>*</span>
                      </label>

                      <select
                        className="att-input"
                        name="teacherId"
                        value={form.teacherId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Teacher
                        </option>

                        {teachers.map((teacher) => (
                          <option
                            key={teacher.teacherId}
                            value={teacher.teacherId}
                          >
                            {teacher.name ||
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
                        className="att-input"
                        name="subjectId"
                        value={form.subjectId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Subject
                        </option>

                        {subjects.map((subject) => (
                          <option
                            key={subject.subjectId}
                            value={subject.subjectId}
                          >
                            {subject.code
                              ? `${subject.code} - ${subject.name}`
                              : subject.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">
                        Course <span>*</span>
                      </label>

                      <select
                        className="att-input"
                        name="courseId"
                        value={form.courseId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Course
                        </option>

                        {courses.map((course) => (
                          <option
                            key={course.courseId}
                            value={course.courseId}
                          >
                            {course.name
                              ? course.code
                                ? `${course.code} - ${course.name}`
                                : course.name
                              : course.code || course.courseId}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">
                        Section <span>*</span>
                      </label>

                      <select
                        className="att-input"
                        name="sectionId"
                        value={form.sectionId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Section
                        </option>

                        {sections.map((section) => (
                          <option
                            key={section.sectionId}
                            value={section.sectionId}
                          >
                            {section.name
                              ? section.code
                                ? `${section.code} - ${section.name}`
                                : section.name
                              : section.code || section.sectionId}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="att-form-section">
                  <h3>
                    <CalendarDays size={17} />
                    Academic Information
                  </h3>

                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">
                        Academic Year <span>*</span>
                      </label>

                      <select
                        className="att-input"
                        name="academicYearId"
                        value={form.academicYearId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Academic Year
                        </option>

                        {academicYears.map((year) => (
                          <option
                            key={year.academicYearId}
                            value={year.academicYearId}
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
                        className="att-input"
                        name="semesterId"
                        value={form.semesterId}
                        onChange={handleChange}
                        required
                      >
                        <option value="">
                          Select Semester
                        </option>

                        {semesters.map((semester) => (
                          <option
                            key={semester.semesterId}
                            value={semester.semesterId}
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

                {/* MODAL FOOTER */}
                <div className="att-modal-actions">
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
                    className="att-btn att-btn-primary"
                    disabled={saving}
                  >
                    {saving ? (
                      <>
                        <RefreshCw
                          size={16}
                          className="animate-spin"
                        />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Plus size={16} />

                        {editingId
                          ? "Update Assignment"
                          : "Create Assignment"}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default TeacherAssignments;