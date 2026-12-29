import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  RefreshCw,
  X,
  UserRoundCog,
} from "lucide-react";

import api from "../../services/api";

function TeacherAssignments() {
  const [assignments, setAssignments] = useState([]);

  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState(null);

  const [formData, setFormData] = useState({
    teacherId: "",
    subjectId: "",
    courseId: "",
    sectionId: "",
    academicYearId: "",
    semesterId: "",
    status: "active",
  });

  // ============================================================
  // FETCH ASSIGNMENTS
  // ============================================================

  const fetchAssignments = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get(
        "/admin/assignments"
      );

      const data = response.data;

      setAssignments(
        data.assignments ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load assignments:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load teacher assignments."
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
    fetchAssignments();
    fetchTeachers();
    fetchSubjects();
    fetchCourses();
    fetchSections();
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

    if (!subject) return "—";

    return subject.name || "—";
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
  // FILTER ASSIGNMENTS
  // ============================================================

  const filteredAssignments = useMemo(() => {
    const query =
      search.trim().toLowerCase();

    return assignments.filter(
      (assignment) => {
        const teacherName =
          getTeacherName(
            assignment.teacherId
          );

        const subjectName =
          getSubjectName(
            assignment.subjectId
          );

        const subjectCode =
          getSubjectCode(
            assignment.subjectId
          );

        const courseName =
          getCourseName(
            assignment.courseId
          );

        const sectionName =
          getSectionName(
            assignment.sectionId
          );

        const matchesSearch =
          !query ||
          [
            teacherName,
            subjectName,
            subjectCode,
            courseName,
            sectionName,
            assignment.assignmentId,
          ]
            .filter(Boolean)
            .some((value) =>
              String(value)
                .toLowerCase()
                .includes(query)
            );

        const status = String(
          assignment.status || "active"
        ).toLowerCase();

        const matchesStatus =
          statusFilter === "all" ||
          status === statusFilter;

        return (
          matchesSearch &&
          matchesStatus
        );
      }
    );
  }, [
    assignments,
    teachers,
    subjects,
    courses,
    sections,
    academicYears,
    semesters,
    search,
    statusFilter,
  ]);

  // ============================================================
  // STATISTICS
  // ============================================================

  const activeCount =
    assignments.filter(
      (assignment) =>
        String(
          assignment.status || "active"
        ).toLowerCase() === "active"
    ).length;

  const inactiveCount =
    assignments.length - activeCount;

  // ============================================================
  // FORM
  // ============================================================

  const resetForm = () => {
    setFormData({
      teacherId: "",
      subjectId: "",
      courseId: "",
      sectionId: "",
      academicYearId: "",
      semesterId: "",
      status: "active",
    });

    setFormError("");
  };

  const openAddModal = () => {
    setEditingAssignment(null);
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (
    assignment
  ) => {
    setEditingAssignment(assignment);

    setFormData({
      teacherId:
        assignment.teacherId || "",
      subjectId:
        assignment.subjectId || "",
      courseId:
        assignment.courseId || "",
      sectionId:
        assignment.sectionId || "",
      academicYearId:
        assignment.academicYearId || "",
      semesterId:
        assignment.semesterId || "",
      status:
        assignment.status || "active",
    });

    setFormError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingAssignment(null);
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
  // SAVE ASSIGNMENT
  // ============================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    setFormError("");

    if (
      !formData.teacherId ||
      !formData.subjectId ||
      !formData.courseId ||
      !formData.sectionId ||
      !formData.academicYearId ||
      !formData.semesterId
    ) {
      setFormError(
        "Please select all required fields."
      );
      return;
    }

    try {
      setSaving(true);

      if (editingAssignment) {
        await api.put(
          `/admin/assignments/${editingAssignment.assignmentId}`,
          formData
        );
      } else {
        await api.post(
          "/admin/assignments",
          formData
        );
      }

      closeModal();

      await fetchAssignments(true);
    } catch (err) {
      console.error(
        "Failed to save assignment:",
        err
      );

      setFormError(
        err.response?.data?.message ||
          "Failed to save teacher assignment."
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // TOGGLE STATUS
  // ============================================================

  const handleStatusToggle = async (
    assignment
  ) => {
    const currentStatus =
      String(
        assignment.status || "active"
      ).toLowerCase();

    const nextStatus =
      currentStatus === "active"
        ? "inactive"
        : "active";

    try {
      setError("");

      await api.put(
        `/admin/assignments/${assignment.assignmentId}/status`,
        {
          status: nextStatus,
        }
      );

      await fetchAssignments(true);
    } catch (err) {
      console.error(
        "Failed to update assignment status:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to update assignment status."
      );
    }
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="management-page">

      {/* HEADER */}

      <div className="page-header">
        <div>
          <h1>Teacher Assignments</h1>

          <p>
            Assign teachers to subjects and
            sections.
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
              fetchAssignments(true)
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
            Add Assignment
          </button>
        </div>
      </div>

      {/* STATISTICS */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Total Assignments
              </span>

              <h2>
                {assignments.length}
              </h2>
            </div>

            <div className="stat-icon">
              <UserRoundCog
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

      {/* FILTERS */}

      <section className="dashboard-panel">

        <div className="teachers-filters">

          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search teacher, subject, course or section..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />
          </div>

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

      {/* ERROR */}

      {error && (
        <div className="page-error">
          {error}
        </div>
      )}

      {/* TABLE */}

      <section className="dashboard-panel">

        <div className="panel-header">
          <div>
            <h3>Assignment List</h3>

            <p>
              {filteredAssignments.length}{" "}
              assignment
              {filteredAssignments.length !==
              1
                ? "s"
                : ""}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading teacher assignments...
          </div>
        ) : filteredAssignments.length ===
          0 ? (
          <div className="empty-dashboard-state">

            <UserRoundCog size={35} />

            <h4>
              No teacher assignments found
            </h4>

            <p>
              Create an assignment to connect
              a teacher with a subject and
              section.
            </p>

          </div>
        ) : (
          <div className="table-wrapper">

            <table className="data-table">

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

                {filteredAssignments.map(
                  (assignment) => {
                    const status =
                      String(
                        assignment.status ||
                          "active"
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          assignment.assignmentId
                        }
                      >

                        <td>
                          <strong>
                            {getTeacherName(
                              assignment.teacherId
                            )}
                          </strong>
                        </td>

                        <td>
                          <div>
                            <strong>
                              {getSubjectName(
                                assignment.subjectId
                              )}
                            </strong>

                            {getSubjectCode(
                              assignment.subjectId
                            ) && (
                              <small
                                style={{
                                  display:
                                    "block",
                                  opacity: 0.65,
                                  marginTop:
                                    "3px",
                                }}
                              >
                                {getSubjectCode(
                                  assignment.subjectId
                                )}
                              </small>
                            )}
                          </div>
                        </td>

                        <td>
                          {getCourseName(
                            assignment.courseId
                          )}
                        </td>

                        <td>
                          {getSectionName(
                            assignment.sectionId
                          )}
                        </td>

                        <td>
                          {getAcademicYearName(
                            assignment.academicYearId
                          )}
                        </td>

                        <td>
                          {getSemesterName(
                            assignment.semesterId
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
                                  assignment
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
                                  assignment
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

      {/* ADD / EDIT MODAL */}

      {showModal && (
        <div className="modal-overlay">

          <div className="modal">

            <div className="modal-header">

              <div>
                <h2>
                  {editingAssignment
                    ? "Edit Assignment"
                    : "Add Teacher Assignment"}
                </h2>

                <p>
                  Assign a teacher to a subject
                  and section.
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

                {/* TEACHER */}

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

                {/* SUBJECT */}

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

                {/* COURSE */}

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
                          {course.name ||
                            course.code}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* SECTION */}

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
                          {section.name ||
                            section.code}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* ACADEMIC YEAR */}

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
                          {year.name ||
                            year.year}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* SEMESTER */}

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
                          {semester.name ||
                            `Semester ${
                              semester.number ||
                              ""
                            }`}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* STATUS */}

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

              {/* MODAL ACTIONS */}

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
                    : editingAssignment
                    ? "Update Assignment"
                    : "Add Assignment"}
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

    </div>
  );
}

export default TeacherAssignments;