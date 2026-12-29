import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  RefreshCw,
  UserRound,
  X,
} from "lucide-react";

import api from "../../services/api";

function Students() {
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    departmentId: "",
    courseId: "",
    sectionId: "",
    academicYearId: "",
    semesterId: "",
  });

  // =========================================================
  // FETCH STUDENTS
  // =========================================================

  const fetchStudents = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/students");
      const data = response.data;

      setStudents(
        data.students ||
          data.data ||
          []
      );
    } catch (err) {
      console.error("Failed to load students:", err);

      setError(
        err.response?.data?.message ||
          "Failed to load students."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =========================================================
  // FETCH MASTER DATA
  // =========================================================

  const fetchMasterData = async () => {
    try {
      const [
        departmentsResponse,
        coursesResponse,
        sectionsResponse,
        academicYearsResponse,
        semestersResponse,
      ] = await Promise.all([
        api.get("/admin/departments"),
        api.get("/admin/courses"),
        api.get("/admin/sections"),
        api.get("/admin/academic-years"),
        api.get("/admin/semesters"),
      ]);

      setDepartments(
        departmentsResponse.data.departments ||
          departmentsResponse.data.data ||
          []
      );

      setCourses(
        coursesResponse.data.courses ||
          coursesResponse.data.data ||
          []
      );

      setSections(
        sectionsResponse.data.sections ||
          sectionsResponse.data.data ||
          []
      );

      setAcademicYears(
        academicYearsResponse.data.academicYears ||
          academicYearsResponse.data.data ||
          []
      );

      setSemesters(
        semestersResponse.data.semesters ||
          semestersResponse.data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load student master data:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load master data."
      );
    }
  };

  useEffect(() => {
    fetchStudents();
    fetchMasterData();
  }, []);

  // =========================================================
  // FILTER STUDENTS
  // =========================================================

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return students.filter((student) => {
      const matchesSearch =
        !query ||
        [
          student.name,
          student.email,
          student.phone,
          student.studentId,
          student.admissionNumber,
          student.rollNumber,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value)
              .toLowerCase()
              .includes(query)
          );

      const matchesStatus =
        statusFilter === "all" ||
        String(
          student.status || "active"
        ).toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [students, search, statusFilter]);

  // =========================================================
  // OPEN CREATE MODAL
  // =========================================================

  const openCreateModal = () => {
    setEditingStudent(null);

    setForm({
      name: "",
      email: "",
      phone: "",
      departmentId: "",
      courseId: "",
      sectionId: "",
      academicYearId: "",
      semesterId: "",
    });

    setError("");
    setShowModal(true);
  };

  // =========================================================
  // OPEN EDIT MODAL
  // =========================================================

  const openEditModal = (student) => {
    setEditingStudent(student);

    setForm({
      name: student.name || "",
      email: student.email || "",
      phone: student.phone || "",
      departmentId: student.departmentId || "",
      courseId: student.courseId || "",
      sectionId: student.sectionId || "",
      academicYearId:
        student.academicYearId || "",
      semesterId: student.semesterId || "",
    });

    setError("");
    setShowModal(true);
  };

  // =========================================================
  // CLOSE MODAL
  // =========================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingStudent(null);
  };

  // =========================================================
  // FORM CHANGE
  // =========================================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // =========================================================
  // SAVE STUDENT
  // =========================================================

  const handleSave = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Student name is required.");
      return;
    }

    if (!form.email.trim()) {
      setError("Email is required.");
      return;
    }

    if (!form.departmentId) {
      setError("Please select a department.");
      return;
    }

    if (!form.courseId) {
      setError("Please select a course.");
      return;
    }

    if (!form.sectionId) {
      setError("Please select a section.");
      return;
    }

    if (!form.academicYearId) {
      setError("Please select an academic year.");
      return;
    }

    if (!form.semesterId) {
      setError("Please select a semester.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        departmentId: form.departmentId,
        courseId: form.courseId,
        sectionId: form.sectionId,
        academicYearId: form.academicYearId,
        semesterId: form.semesterId,
      };

      if (editingStudent) {
        await api.put(
          `/admin/students/${editingStudent.studentId}`,
          payload
        );
      } else {
        const response = await api.post(
          "/admin/students",
          payload
        );

        if (response.data?.emailSent === false) {
          setError(
            "Student created successfully, but the login credentials email could not be sent."
          );
        }
      }

      setShowModal(false);
      setEditingStudent(null);

      await fetchStudents(true);
    } catch (err) {
      console.error(
        "Failed to save student:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to save student."
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // TOGGLE STATUS
  // =========================================================

  const handleToggleStatus = async (student) => {
    const currentStatus =
      String(
        student.status || "active"
      ).toLowerCase();

    const nextStatus =
      currentStatus === "active"
        ? "inactive"
        : "active";

    try {
      setError("");

      await api.patch(
        `/admin/students/${student.studentId}/status`,
        {
          status: nextStatus,
        }
      );

      await fetchStudents(true);
    } catch (err) {
      console.error(
        "Failed to update student status:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to update student status."
      );
    }
  };

  // =========================================================
  // GET MASTER DATA NAME
  // =========================================================

  const getName = (
    items,
    id,
    nameField = "name"
  ) => {
    const item = items.find(
      (entry) =>
        entry.departmentId === id ||
        entry.courseId === id ||
        entry.sectionId === id ||
        entry.academicYearId === id ||
        entry.semesterId === id ||
        entry.id === id
    );

    return item?.[nameField] || "—";
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <div>
      {/* HEADER */}

      <div className="page-header">
        <div>
          <h1>Students</h1>

          <p>
            Manage students created in the Smart
            Attendance Portal.
          </p>
        </div>

        <div className="table-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() => fetchStudents(true)}
            disabled={refreshing}
          >
            <RefreshCw
              size={17}
              className={
                refreshing ? "spin" : ""
              }
            />

            {refreshing
              ? "Refreshing..."
              : "Refresh"}
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={openCreateModal}
          >
            <Plus size={17} />
            Add Student
          </button>
        </div>
      </div>

      {/* STATISTICS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Total Students</span>
              <h2>{students.length}</h2>
            </div>

            <div className="stat-icon">
              <UserRound size={21} />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Active</span>

              <h2>
                {
                  students.filter(
                    (student) =>
                      String(
                        student.status ||
                          "active"
                      ).toLowerCase() ===
                      "active"
                  ).length
                }
              </h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Inactive</span>

              <h2>
                {
                  students.filter(
                    (student) =>
                      String(
                        student.status ||
                          "active"
                      ).toLowerCase() ===
                      "inactive"
                  ).length
                }
              </h2>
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
              placeholder="Search by name, admission number, roll number, email..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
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

      {/* STUDENTS TABLE */}

      <section className="dashboard-panel">
        <div className="panel-header">
          <div>
            <h3>Student List</h3>

            <p>
              {filteredStudents.length} student
              {filteredStudents.length !== 1
                ? "s"
                : ""}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading students...
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="empty-dashboard-state">
            <UserRound size={35} />

            <h4>No students found</h4>

            <p>
              Students created by Admin will
              appear here.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Admission No.</th>
                  <th>Roll No.</th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Course</th>
                  <th>Section</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredStudents.map(
                  (student) => {
                    const status =
                      String(
                        student.status ||
                          "active"
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          student.studentId
                        }
                      >
                        <td>
                          {student.admissionNumber ||
                            "—"}
                        </td>

                        <td>
                          {student.rollNumber ||
                            "—"}
                        </td>

                        <td>
                          <strong>
                            {student.name ||
                              "—"}
                          </strong>
                        </td>

                        <td>
                          {student.email ||
                            "—"}
                        </td>

                        <td>
                          {getName(
                            departments,
                            student.departmentId
                          )}
                        </td>

                        <td>
                          {getName(
                            courses,
                            student.courseId
                          )}
                        </td>

                        <td>
                          {getName(
                            sections,
                            student.sectionId
                          )}
                        </td>

                        <td>
                          <button
                            type="button"
                            className={`status-badge ${
                              status === "active"
                                ? "active"
                                : "inactive"
                            }`}
                            onClick={() =>
                              handleToggleStatus(
                                student
                              )
                            }
                          >
                            {status === "active"
                              ? "Active"
                              : "Inactive"}
                          </button>
                        </td>

                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit student"
                              onClick={() =>
                                openEditModal(
                                  student
                                )
                              }
                            >
                              <Pencil
                                size={16}
                              />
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

      {/* MODAL */}

      {showModal && (
        <div
          className="modal-overlay"
          onMouseDown={(event) => {
            if (
              event.target ===
              event.currentTarget
            ) {
              closeModal();
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <h3>
                  {editingStudent
                    ? "Edit Student"
                    : "Add Student"}
                </h3>

                <p>
                  {editingStudent
                    ? "Update student information."
                    : "Create a new student account."}
                </p>
              </div>

              <button
                type="button"
                className="modal-close"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={19} />
              </button>
            </div>

            <form
              className="modal-form"
              onSubmit={handleSave}
            >
              {/* NAME + EMAIL */}

              <div className="form-row">
                <div className="form-group">
                  <label>
                    Student Name
                  </label>

                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Student name"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email</label>

                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="student@example.com"
                    required
                  />
                </div>
              </div>

              {/* PHONE + DEPARTMENT */}

              <div className="form-row">
                <div className="form-group">
                  <label>Phone</label>

                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Phone number"
                  />
                </div>

                <div className="form-group">
                  <label>
                    Department
                  </label>

                  <select
                    name="departmentId"
                    value={
                      form.departmentId
                    }
                    onChange={handleChange}
                    required
                  >
                    <option value="">
                      Select Department
                    </option>

                    {departments.map(
                      (department) => (
                        <option
                          key={
                            department.departmentId
                          }
                          value={
                            department.departmentId
                          }
                        >
                          {department.name}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              {/* COURSE + SECTION */}

              <div className="form-row">
                <div className="form-group">
                  <label>Course</label>

                  <select
                    name="courseId"
                    value={form.courseId}
                    onChange={handleChange}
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

                <div className="form-group">
                  <label>Section</label>

                  <select
                    name="sectionId"
                    value={
                      form.sectionId
                    }
                    onChange={handleChange}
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
              </div>

              {/* ACADEMIC YEAR + SEMESTER */}

              <div className="form-row">
                <div className="form-group">
                  <label>
                    Academic Year
                  </label>

                  <select
                    name="academicYearId"
                    value={
                      form.academicYearId
                    }
                    onChange={handleChange}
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

                <div className="form-group">
                  <label>Semester</label>

                  <select
                    name="semesterId"
                    value={
                      form.semesterId
                    }
                    onChange={handleChange}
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
              </div>

              {/* AUTOMATIC CREDENTIAL MESSAGE */}

              {!editingStudent && (
                <div className="info-message">
                  Admission number, roll number and
                  temporary password will be generated
                  automatically. Login credentials will
                  be sent to the student's email.
                </div>
              )}

              {/* ACTIONS */}

              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingStudent
                    ? "Update Student"
                    : "Create Student"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Students;