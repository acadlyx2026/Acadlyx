import { useEffect, useMemo, useState } from "react";

import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2,
  Layers,
} from "lucide-react";

import api from "../../services/api";

// ============================================================
// EMPTY FORM
// ============================================================

const emptyForm = {
  name: "",
  code: "",
  description: "",
  status: "active",
};

// ============================================================
// DEPARTMENTS COMPONENT
// ============================================================

function Departments() {
  const [departments, setDepartments] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({ ...emptyForm });

  // =========================================================
  // LOAD DEPARTMENTS
  // =========================================================

  const loadDepartments = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/superadmin/departments");

      const data = response.data;

      if (!data.success) {
        throw new Error(
          data.message || "Failed to load departments."
        );
      }

      setDepartments(
        Array.isArray(data.data) ? data.data : []
      );

    } catch (err) {
      console.error("Departments loading error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to load departments."
      );

    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  // =========================================================
  // FILTER DEPARTMENTS
  // =========================================================

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return departments.filter((department) => {
      const matchesSearch =
        !query ||
        String(department.name || "")
          .toLowerCase()
          .includes(query) ||
        String(department.code || "")
          .toLowerCase()
          .includes(query);

      const matchesStatus =
        !statusFilter ||
        String(department.status || "").toLowerCase() ===
          statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [departments, search, statusFilter]);

  // =========================================================
  // STATISTICS
  // =========================================================

  const totalDepartments = departments.length;

  const activeCount = departments.filter(
    (department) => department.status === "active"
  ).length;

  const inactiveCount =
    totalDepartments - activeCount;

  // =========================================================
  // CREATE DEPARTMENT
  // =========================================================

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...emptyForm });

    setError("");
    setSuccess("");

    setShowModal(true);
  };

  // =========================================================
  // EDIT DEPARTMENT
  // =========================================================

  const openEditModal = (department) => {
    setEditingId(department.departmentId);

    setForm({
      name: department.name || "",
      code: department.code || "",
      description: department.description || "",
      status: department.status || "active",
    });

    setError("");
    setSuccess("");

    setShowModal(true);
  };

  // =========================================================
  // CLOSE MODAL
  // =========================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingId(null);

    setForm({ ...emptyForm });

    setError("");
  };

  // =========================================================
  // FORM CHANGE
  // =========================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // =========================================================
  // CREATE / UPDATE DEPARTMENT
  // =========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const name = form.name.trim();
    const code = form.code.trim().toUpperCase();

    if (!name) {
      setError("Department name is required.");
      return;
    }

    if (!code) {
      setError("Department code is required.");
      return;
    }

    // Duplicate validation
    const duplicate = departments.find((department) => {
      if (
        editingId &&
        department.departmentId === editingId
      ) {
        return false;
      }

      const existingName = String(
        department.name || ""
      )
        .trim()
        .toLowerCase();

      const existingCode = String(
        department.code || ""
      )
        .trim()
        .toUpperCase();

      return (
        existingName === name.toLowerCase() ||
        existingCode === code
      );
    });

    if (duplicate) {
      if (
        String(duplicate.code || "")
          .trim()
          .toUpperCase() === code
      ) {
        setError(
          `Department code "${code}" already exists.`
        );
      } else {
        setError(
          `Department "${name}" already exists.`
        );
      }

      return;
    }

    try {
      setSaving(true);

      const payload = {
        name,
        code,
        description: form.description.trim(),
      };

      let response;

      if (editingId) {
        response = await api.put(
          `/superadmin/departments/${editingId}`,
          payload
        );
      } else {
        response = await api.post(
          "/superadmin/departments",
          payload
        );
      }

      const data = response.data;

      if (!data.success) {
        throw new Error(
          data.message || "Unable to save department."
        );
      }

      setSuccess(
        editingId
          ? "Department updated successfully."
          : "Department created successfully."
      );

      setShowModal(false);
      setEditingId(null);
      setForm({ ...emptyForm });

      await loadDepartments();

    } catch (err) {
      console.error("Department save error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to save department."
      );

    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // ACTIVATE / DEACTIVATE
  // =========================================================

  const handleStatusToggle = async (department) => {
    const departmentId = department.departmentId;

    const newStatus =
      department.status === "active"
        ? "inactive"
        : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${newStatus} ${department.name}?`
    );

    if (!confirmed) return;

    try {
      setStatusUpdatingId(departmentId);

      const response = await api.put(
        `/superadmin/departments/${departmentId}/status`,
        {
          status: newStatus,
        }
      );

      if (!response.data.success) {
        throw new Error(
          response.data.message ||
          "Unable to update department status."
        );
      }

      setSuccess(
        `Department ${
          newStatus === "active"
            ? "activated"
            : "deactivated"
        } successfully.`
      );

      await loadDepartments();

    } catch (err) {
      console.error("Department status error:", err);

      setError(
        err.response?.data?.message ||
        err.message ||
        "Unable to update department status."
      );

    } finally {
      setStatusUpdatingId(null);
    }
  };

  // =========================================================
  // DELETE DEPARTMENT
  // =========================================================

  const handleDelete = async (department) => {
    const departmentId = department.departmentId;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${department.name}"?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(departmentId);

      setError("");
      setSuccess("");

      const response = await api.delete(
        `/superadmin/departments/${departmentId}`
      );

      if (!response.data.success) {
        throw new Error(
          response.data.message ||
          "Unable to delete department."
        );
      }

      setSuccess("Department deleted successfully.");

      await loadDepartments();

    } catch (err) {
      console.error("Department delete error:", err);

      const status = err.response?.status;

      let message =
        err.response?.data?.message ||
        err.message ||
        "Unable to delete department.";

      if (status === 401) {
        message =
          "You are not authorized to delete this department.";
      } else if (status === 403) {
        message =
          "You do not have permission to delete this department.";
      } else if (status === 404) {
        message = "Department not found.";
      } else if (status === 409) {
        message =
          "This department is being used and cannot be deleted.";
      } else if (status === 405) {
        message =
          "Department deletion is not supported by the server.";
      }

      setError(message);

    } finally {
      setDeletingId(null);
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="att-page">
      <div className="att-container">

        {/* ===================================================
            HEADER
        =================================================== */}

        <div className="att-page-header departments-header">

          <div>
            <div className="att-eyebrow">
              ACADEMIC STRUCTURE
            </div>

            <h1 className="att-page-title">
              Departments
            </h1>

            <p className="att-page-description">
              Organize academic departments and manage
              departmental information.
            </p>
          </div>

          <div className="att-header-actions">

            <button
              className="att-btn att-btn-secondary"
              onClick={loadDepartments}
              disabled={loading}
              type="button"
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
              type="button"
            >
              <Plus size={17} />
              Add Department
            </button>

          </div>
        </div>

        {/* ===================================================
            STATISTICS
        =================================================== */}

        <div className="att-stats-grid departments-stats-grid">

          <div className="att-stat-card">
            <div className="att-stat-label">
              Total Departments
            </div>

            <div className="att-stat-value">
              {totalDepartments}
            </div>

            <div className="att-stat-icon">
              <Building2 size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">
              Active Departments
            </div>

            <div className="att-stat-value">
              {activeCount}
            </div>

            <div className="att-stat-icon">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">
              Inactive Departments
            </div>

            <div className="att-stat-value">
              {inactiveCount}
            </div>

            <div className="att-stat-icon">
              <Layers size={20} />
            </div>
          </div>

        </div>

        {/* ===================================================
            SUCCESS / ERROR MESSAGES
        =================================================== */}

        {success && (
          <div className="att-alert att-alert-success">
            <CheckCircle2 size={18} />
            {success}
          </div>
        )}

        {error && !showModal && (
          <div className="att-alert att-alert-error">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* ===================================================
            DEPARTMENT TABLE
        =================================================== */}

        <div className="att-table-card">

          {/* TOOLBAR */}

          <div className="att-table-header departments-toolbar">

            <div>
              <h2 className="att-card-title">
                Department Directory
              </h2>

              <p className="att-card-description">
                Manage department names, codes and status.
              </p>
            </div>

            <div className="departments-toolbar-controls">

              {/* SEARCH */}

              <div className="departments-search-wrapper">

                <Search size={17} />

                <input
                  type="text"
                  placeholder="Search departments..."
                  value={search}
                  onChange={(e) =>
                    setSearch(e.target.value)
                  }
                  className="att-search"
                />

                {search && (
                  <button
                    onClick={() => setSearch("")}
                    className="departments-clear-search"
                    type="button"
                  >
                    <X size={15} />
                  </button>
                )}

              </div>

              {/* STATUS FILTER */}

              <select
                className="att-select departments-status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value)
                }
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>

            </div>
          </div>

          {/* TABLE */}

          <div className="att-table-container">

            <table className="att-table departments-table">

              <thead>
                <tr>
                  <th>Department</th>
                  <th>Code</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {/* LOADING */}

                {loading ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="departments-empty"
                    >
                      <RefreshCw
                        size={20}
                        className="animate-spin"
                      />

                      Loading departments...
                    </td>
                  </tr>

                ) : filteredDepartments.length === 0 ? (

                  /* EMPTY STATE */

                  <tr>
                    <td
                      colSpan={4}
                      className="departments-empty"
                    >
                      <Building2 size={30} />

                      <strong>
                        No departments found
                      </strong>

                      <span>
                        {search || statusFilter
                          ? "Try adjusting your filters."
                          : "Create your first department."}
                      </span>
                    </td>
                  </tr>

                ) : (

                  /* DEPARTMENT ROWS */

                  filteredDepartments.map((department) => (

                    <tr key={department.departmentId}>

                      {/* DEPARTMENT NAME */}

                      <td>
                        <div className="departments-name-cell">

                          <div className="departments-icon">
                            <Building2 size={18} />
                          </div>

                          <div>
                            <strong>
                              {department.name}
                            </strong>

                            <span>
                              Academic Department
                            </span>
                          </div>

                        </div>
                      </td>

                      {/* DEPARTMENT CODE */}

                      <td>
                        <span className="departments-code">
                          {department.code}
                        </span>
                      </td>

                      {/* STATUS */}

                      <td>
                        <span
                          className={`att-badge ${
                            department.status === "active"
                              ? "att-badge-success"
                              : "att-badge-inactive"
                          }`}
                        >
                          {department.status || "inactive"}
                        </span>
                      </td>

                      {/* ACTIONS */}

                      <td>
                        <div className="departments-action-buttons">

                          {/* EDIT */}

                          <button
                            className="departments-icon-button"
                            title="Edit Department"
                            onClick={() =>
                              openEditModal(department)
                            }
                            type="button"
                          >
                            <Pencil size={16} />
                          </button>

                          {/* ACTIVATE / DEACTIVATE */}

                          <button
                            className="departments-icon-button"
                            title={
                              department.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            disabled={
                              statusUpdatingId ===
                              department.departmentId
                            }
                            onClick={() =>
                              handleStatusToggle(department)
                            }
                            type="button"
                          >
                            {statusUpdatingId ===
                            department.departmentId ? (
                              <RefreshCw
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <CheckCircle2 size={16} />
                            )}
                          </button>

                          {/* DELETE */}

                          <button
                            className="departments-icon-button departments-delete-button"
                            title="Delete Department"
                            disabled={
                              deletingId ===
                              department.departmentId
                            }
                            onClick={() =>
                              handleDelete(department)
                            }
                            type="button"
                          >
                            {deletingId ===
                            department.departmentId ? (
                              <RefreshCw
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <Trash2 size={16} />
                            )}
                          </button>

                        </div>
                      </td>

                    </tr>

                  ))
                )}

              </tbody>
            </table>

          </div>

          {/* TABLE FOOTER */}

          {!loading && (
            <div className="departments-table-footer">
              Showing {filteredDepartments.length} of{" "}
              {departments.length} departments
            </div>
          )}

        </div>

      </div>

      {/* =====================================================
          CREATE / EDIT MODAL
      ===================================================== */}

      {showModal && (

        <div
          className="students-modal-overlay"
          onClick={closeModal}
        >

          <div
            className="students-modal departments-modal"
            onClick={(e) => e.stopPropagation()}
          >

            {/* MODAL HEADER */}

            <div className="students-modal-header">

              <div className="students-modal-heading-icon">
                <Building2 size={22} />
              </div>

              <div>
                <h2 className="students-modal-heading">
                  {editingId
                    ? "Edit Department"
                    : "Create Department"}
                </h2>

                <p>
                  {editingId
                    ? "Update department information."
                    : "Add a new academic department."}
                </p>
              </div>

              <button
                className="students-modal-close"
                onClick={closeModal}
                disabled={saving}
                type="button"
              >
                <X size={20} />
              </button>

            </div>

            {/* FORM */}

            <form
              className="students-form"
              onSubmit={handleSubmit}
            >

              <div className="students-form-section">

                <h3>Department Information</h3>

                <div className="att-form-grid">

                  {/* DEPARTMENT NAME */}

                  <div className="att-form-group">

                    <label className="att-label">
                      Department Name *
                    </label>

                    <input
                      className="att-input"
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="e.g. Computer Science"
                      required
                    />

                  </div>

                  {/* DEPARTMENT CODE */}

                  <div className="att-form-group">

                    <label className="att-label">
                      Department Code *
                    </label>

                    <input
                      className="att-input"
                      name="code"
                      value={form.code}
                      onChange={handleChange}
                      placeholder="e.g. CSE"
                      required
                    />

                  </div>

                  {/* DESCRIPTION - FORM ONLY */}

                  <div className="att-form-group departments-description-field">

                    <label className="att-label">
                      Description
                    </label>

                    <textarea
                      className="att-input departments-textarea"
                      name="description"
                      value={form.description}
                      onChange={handleChange}
                      placeholder="Enter department description..."
                      rows={4}
                    />

                  </div>

                </div>
              </div>

              {/* MODAL ERROR */}

              {error && (
                <div className="att-alert att-alert-error">
                  <AlertCircle size={18} />
                  {error}
                </div>
              )}

              {/* MODAL FOOTER */}

              <div className="students-modal-footer">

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
                  ) : editingId ? (
                    "Update Department"
                  ) : (
                    "Create Department"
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

export default Departments;