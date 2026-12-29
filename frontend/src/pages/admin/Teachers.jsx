import { useEffect, useMemo, useState } from "react";
import {
  UserRoundCheck,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
} from "lucide-react";

import api from "../../services/api";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  departmentId: "",
  designation: "",
  status: "active",
};

function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState(emptyForm);

  // ============================================================
  // LOAD DATA
  // ============================================================

  useEffect(() => {
    loadPageData();
  }, []);

  const loadPageData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        teachersResponse,
        departmentsResponse,
      ] = await Promise.all([
        api.get("/admin/teachers"),
        api.get("/admin/departments"),
      ]);

      const teacherData =
        teachersResponse.data;

      const departmentData =
        departmentsResponse.data;

      if (!teacherData.success) {
        throw new Error(
          teacherData.message ||
            "Failed to load teachers."
        );
      }

      if (!departmentData.success) {
        throw new Error(
          departmentData.message ||
            "Failed to load departments."
        );
      }

      setTeachers(
        teacherData.teachers ||
          teacherData.data ||
          []
      );

      setDepartments(
        departmentData.departments ||
          departmentData.data ||
          []
      );
    } catch (err) {
      console.error(
        "Teachers loading error:",
        err
      );

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load teachers."
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // FILTER
  // ============================================================

  const filteredTeachers = useMemo(() => {
    const query = search
      .trim()
      .toLowerCase();

    return teachers.filter((teacher) => {
      const department =
        departments.find(
          (item) =>
            item.departmentId ===
            teacher.departmentId
        );

      const departmentName =
        teacher.departmentName ||
        department?.name ||
        "";

      const matchesSearch =
        !query ||
        String(teacher.name || "")
          .toLowerCase()
          .includes(query) ||
        String(
          teacher.employeeId || ""
        )
          .toLowerCase()
          .includes(query) ||
        String(teacher.email || "")
          .toLowerCase()
          .includes(query) ||
        String(teacher.phone || "")
          .toLowerCase()
          .includes(query) ||
        String(
          teacher.designation || ""
        )
          .toLowerCase()
          .includes(query) ||
        String(departmentName)
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        !statusFilter ||
        String(teacher.status || "")
          .toLowerCase() ===
          statusFilter;

      return (
        matchesSearch &&
        matchesStatus
      );
    });
  }, [
    teachers,
    departments,
    search,
    statusFilter,
  ]);

  // ============================================================
  // CREATE MODAL
  // ============================================================

  const openCreateModal = () => {
    setEditingId(null);

    setForm({
      ...emptyForm,
      status: "active",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ============================================================
  // EDIT MODAL
  // ============================================================

  const openEditModal = (teacher) => {
    setEditingId(
      teacher.teacherId
    );

    setForm({
      name: teacher.name || "",
      email: teacher.email || "",
      phone: teacher.phone || "",
      departmentId:
        teacher.departmentId || "",
      designation:
        teacher.designation || "",
      status:
        teacher.status || "active",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ============================================================
  // CLOSE MODAL
  // ============================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  // ============================================================
  // FORM CHANGE
  // ============================================================

  const handleChange = (e) => {
    const {
      name,
      value,
    } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // ============================================================
  // CREATE / UPDATE TEACHER
  // ============================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError(
        "Teacher name is required."
      );
      return;
    }

    if (!form.email.trim()) {
      setError(
        "Email is required."
      );
      return;
    }

    if (!form.departmentId) {
      setError(
        "Department is required."
      );
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),

        email: form.email
          .trim()
          .toLowerCase(),

        phone: form.phone.trim(),

        departmentId:
          form.departmentId,

        designation:
          form.designation.trim(),
      };

      let response;

      // --------------------------------------------------------
      // CREATE
      // --------------------------------------------------------

      if (!editingId) {
        response = await api.post(
          "/admin/teachers",
          payload
        );
      }

      // --------------------------------------------------------
      // UPDATE
      // --------------------------------------------------------

      else {
        response = await api.put(
          `/admin/teachers/${editingId}`,
          payload
        );
      }

      const data = response.data;

      if (!data.success) {
        setError(
          data.message ||
            "Failed to save teacher."
        );
        return;
      }

      setSuccess(
        editingId
          ? "Teacher updated successfully."
          : "Teacher created successfully."
      );

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadPageData();
    } catch (err) {
      console.error(
        "Save teacher error:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Unable to save teacher."
      );
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // STATUS TOGGLE
  // ============================================================

  const handleStatusToggle = async (
    teacher
  ) => {
    const newStatus =
      teacher.status === "active"
        ? "inactive"
        : "active";

    try {
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/admin/teachers/${teacher.teacherId}/status`,
        {
          status: newStatus,
        }
      );

      const data = response.data;

      if (!data.success) {
        setError(
          data.message ||
            "Failed to update teacher status."
        );
        return;
      }

      setSuccess(
        `Teacher ${
          newStatus === "active"
            ? "activated"
            : "deactivated"
        } successfully.`
      );

      await loadPageData();
    } catch (err) {
      console.error(
        "Teacher status error:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Unable to update teacher status."
      );
    }
  };

  // ============================================================
  // DELETE TEACHER
  // ============================================================

  const handleDelete = async (
    teacherId
  ) => {
    const confirmed =
      window.confirm(
        "Are you sure you want to delete this teacher? This will also delete the teacher's login account."
      );

    if (!confirmed) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const response =
        await api.delete(
          `/admin/teachers/${teacherId}`
        );

      const data = response.data;

      if (!data.success) {
        setError(
          data.message ||
            "Failed to delete teacher."
        );
        return;
      }

      setSuccess(
        "Teacher deleted successfully."
      );

      await loadPageData();
    } catch (err) {
      console.error(
        "Delete teacher error:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Unable to delete teacher."
      );
    }
  };

  // ============================================================
  // DEPARTMENT NAME
  // ============================================================

  const getDepartmentName = (
    teacher
  ) => {
    if (teacher.departmentName) {
      return teacher.departmentName;
    }

    const department =
      departments.find(
        (item) =>
          item.departmentId ===
          teacher.departmentId
      );

    return (
      department?.name ||
      teacher.departmentId ||
      "—"
    );
  };

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="dashboard-page">

      {/* ======================================================
          PAGE HEADER
      ====================================================== */}

      <div className="page-header">
        <div>
          <h1>Teachers</h1>

          <p>
            Manage teacher accounts,
            departments and professional
            information.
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
            onClick={loadPageData}
            disabled={loading}
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={openCreateModal}
          >
            <Plus size={17} />
            Add Teacher
          </button>
        </div>
      </div>

      {/* ======================================================
          ERROR
      ====================================================== */}

      {error && !showModal && (
        <div className="page-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* ======================================================
          SUCCESS
      ====================================================== */}

      {success && !showModal && (
        <div
          className="page-success"
          style={{
            marginBottom: "20px",
          }}
        >
          {success}
        </div>
      )}

      {/* ======================================================
          STATISTICS
      ====================================================== */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Total Teachers
              </span>

              <strong>
                {teachers.length}
              </strong>
            </div>

            <div className="stat-icon">
              <UserRoundCheck
                size={22}
              />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Active Teachers
              </span>

              <strong>
                {
                  teachers.filter(
                    (teacher) =>
                      teacher.status ===
                      "active"
                  ).length
                }
              </strong>
            </div>

            <div className="stat-icon">
              <UserRoundCheck
                size={22}
              />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Inactive Teachers
              </span>

              <strong>
                {
                  teachers.filter(
                    (teacher) =>
                      teacher.status !==
                      "active"
                  ).length
                }
              </strong>
            </div>

            <div className="stat-icon">
              <UserRoundCheck
                size={22}
              />
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================
          FILTERS
      ====================================================== */}

      <div
        className="dashboard-panel"
        style={{
          marginTop: "24px",
        }}
      >
        <div className="teachers-filters">

          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search name, employee ID, email, department..."
              value={search}
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value
              )
            }
          >
            <option value="">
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
      </div>

      {/* ======================================================
          TEACHER TABLE
      ====================================================== */}

      <div
        className="dashboard-panel"
        style={{
          marginTop: "24px",
        }}
      >
        <div className="panel-header">
          <div>
            <h2>
              <UserRoundCheck
                size={20}
              />
              Teacher List
            </h2>

            <p>
              {filteredTeachers.length}{" "}
              teacher
              {filteredTeachers.length !==
              1
                ? "s"
                : ""}
            </p>
          </div>
        </div>

        <div className="table-wrapper">

          {loading ? (
            <div className="table-loading">
              Loading teachers...
            </div>
          ) : filteredTeachers.length ===
            0 ? (
            <div className="empty-dashboard-state">
              <UserRoundCheck
                size={40}
              />

              <h3>
                No teachers found
              </h3>

              <p>
                Add a teacher to get
                started.
              </p>
            </div>
          ) : (
            <table className="data-table">

              <thead>
                <tr>
                  <th>
                    Teacher
                  </th>

                  <th>
                    Employee ID
                  </th>

                  <th>
                    Email
                  </th>

                  <th>
                    Phone
                  </th>

                  <th>
                    Department
                  </th>

                  <th>
                    Designation
                  </th>

                  <th>
                    Status
                  </th>

                  <th>
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>

                {filteredTeachers.map(
                  (teacher) => (
                    <tr
                      key={
                        teacher.teacherId
                      }
                    >

                      <td>
                        <strong>
                          {teacher.name ||
                            "—"}
                        </strong>
                      </td>

                      <td>
                        {teacher.employeeId ||
                          "—"}
                      </td>

                      <td>
                        {teacher.email ||
                          "—"}
                      </td>

                      <td>
                        {teacher.phone ||
                          "—"}
                      </td>

                      <td>
                        {getDepartmentName(
                          teacher
                        )}
                      </td>

                      <td>
                        {teacher.designation ||
                          "—"}
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`status-badge ${
                            teacher.status ===
                            "active"
                              ? "active"
                              : "inactive"
                          }`}
                          onClick={() =>
                            handleStatusToggle(
                              teacher
                            )
                          }
                          title="Click to change status"
                        >
                          {teacher.status ===
                          "active"
                            ? "Active"
                            : "Inactive"}
                        </button>
                      </td>

                      <td>
                        <div className="table-actions">

                          {/* EDIT */}

                          <button
                            type="button"
                            className="icon-button"
                            title="Edit Teacher"
                            onClick={() =>
                              openEditModal(
                                teacher
                              )
                            }
                          >
                            <Pencil
                              size={17}
                            />
                          </button>

                          {/* DELETE */}

                          <button
                            type="button"
                            className="icon-button danger teacher-delete-button"
                            title="Delete Teacher"
                            aria-label="Delete Teacher"
                            onClick={() =>
                              handleDelete(
                                teacher.teacherId
                              )
                            }
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "6px",
                              minWidth: "36px",
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={17} />
                            <span>Delete</span>
                          </button>

                        </div>
                      </td>

                    </tr>
                  )
                )}

              </tbody>

            </table>
          )}

        </div>
      </div>

      {/* ======================================================
          CREATE / EDIT MODAL
      ====================================================== */}

      {showModal && (
        <div
          className="modal-overlay"
          onClick={closeModal}
        >
          <div
            className="modal-card"
            onClick={(e) =>
              e.stopPropagation()
            }
          >

            <div className="modal-header">

              <div>
                <h2>
                  {editingId
                    ? "Edit Teacher"
                    : "Add Teacher"}
                </h2>

                <p>
                  {editingId
                    ? "Update teacher account and professional details."
                    : "Create a new teacher account."}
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

            {error && (
              <div className="page-error">
                <AlertCircle
                  size={18}
                />

                <span>{error}</span>
              </div>
            )}

            <form
              className="modal-form"
              onSubmit={handleSubmit}
            >

              {/* NAME + EMAIL */}

              <div className="form-row">

                <div className="form-group">
                  <label>
                    Teacher Name
                  </label>

                  <input
                    type="text"
                    name="name"
                    placeholder="Enter teacher name"
                    value={form.name}
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

                <div className="form-group">
                  <label>
                    Email
                  </label>

                  <input
                    type="email"
                    name="email"
                    placeholder="teacher@example.com"
                    value={form.email}
                    onChange={
                      handleChange
                    }
                    required
                  />
                </div>

              </div>

              {/* PHONE + DEPARTMENT */}

              <div className="form-row">

                <div className="form-group">
                  <label>
                    Phone
                  </label>

                  <input
                    type="tel"
                    name="phone"
                    placeholder="Enter phone number"
                    value={form.phone}
                    onChange={
                      handleChange
                    }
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
                    onChange={
                      handleChange
                    }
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
                          {department.code
                            ? `${department.code} - ${department.name}`
                            : department.name}
                        </option>
                      )
                    )}
                  </select>
                </div>

              </div>

              {/* DESIGNATION */}

              <div className="form-group">
                <label>
                  Designation
                </label>

                <input
                  type="text"
                  name="designation"
                  placeholder="e.g. Assistant Professor"
                  value={
                    form.designation
                  }
                  onChange={
                    handleChange
                  }
                />
              </div>

              {/* STATUS */}

              {editingId && (
                <div className="form-group">
                  <label>
                    Status
                  </label>

                  <select
                    name="status"
                    value={form.status}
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
              )}

              {/* AUTO-GENERATED ACCOUNT INFO */}

              {!editingId && (
                <div
                  style={{
                    padding: "12px 14px",
                    borderRadius: "10px",
                    background:
                      "rgba(59, 130, 246, 0.08)",
                    fontSize: "13px",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>
                    Account information
                  </strong>

                  <div
                    style={{
                      marginTop: "5px",
                      opacity: 0.75,
                    }}
                  >
                    Employee ID and temporary
                    login password will be
                    generated automatically
                    when the teacher is created.
                  </div>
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
                    : editingId
                    ? "Update Teacher"
                    : "Create Teacher"}
                </button>

              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}

export default Teachers;