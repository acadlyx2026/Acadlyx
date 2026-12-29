import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Building2,
  X,
} from "lucide-react";

import api from "../../services/api";

function Departments() {
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingDepartment, setEditingDepartment] =
    useState(null);

  const [form, setForm] = useState({
    name: "",
    code: "",
    description: "",
  });

  const fetchDepartments = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get(
        "/admin/departments"
      );

      const data = response.data;

      setDepartments(
        data.departments ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load departments:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load departments."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, []);

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();

    return departments.filter((department) => {
      const matchesSearch =
        !query ||
        [
          department.name,
          department.code,
          department.description,
          department.departmentId,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value)
              .toLowerCase()
              .includes(query)
          );

      const status = String(
        department.status || "active"
      ).toLowerCase();

      const matchesStatus =
        statusFilter === "all" ||
        status === statusFilter;

      return (
        matchesSearch &&
        matchesStatus
      );
    });
  }, [
    departments,
    search,
    statusFilter,
  ]);

  const openCreateModal = () => {
    setEditingDepartment(null);

    setForm({
      name: "",
      code: "",
      description: "",
    });

    setError("");
    setShowModal(true);
  };

  const openEditModal = (department) => {
    setEditingDepartment(department);

    setForm({
      name: department.name || "",
      code: department.code || "",
      description:
        department.description || "",
    });

    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingDepartment(null);
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSave = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError(
        "Department name is required."
      );
      return;
    }

    if (!form.code.trim()) {
      setError(
        "Department code is required."
      );
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        name: form.name.trim(),
        code: form.code.trim(),
        description:
          form.description.trim(),
      };

      if (editingDepartment) {
        await api.put(
          `/admin/departments/${editingDepartment.departmentId}`,
          payload
        );
      } else {
        await api.post(
          "/admin/departments",
          payload
        );
      }

      setShowModal(false);
      setEditingDepartment(null);

      await fetchDepartments(true);
    } catch (err) {
      console.error(
        "Failed to save department:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to save department."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (
    department
  ) => {
    const currentStatus = String(
      department.status || "active"
    ).toLowerCase();

    const nextStatus =
      currentStatus === "active"
        ? "inactive"
        : "active";

    try {
      setError("");

      await api.patch(
        `/admin/departments/${department.departmentId}/status`,
        {
          status: nextStatus,
        }
      );

      await fetchDepartments(true);
    } catch (err) {
      console.error(
        "Failed to update department status:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to update department status."
      );
    }
  };

  const handleDelete = async (
    department
  ) => {
    const confirmed = window.confirm(
      `Delete department "${department.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError("");

      await api.delete(
        `/admin/departments/${department.departmentId}`
      );

      await fetchDepartments(true);
    } catch (err) {
      console.error(
        "Failed to delete department:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to delete department."
      );
    }
  };

  const activeCount = departments.filter(
    (department) =>
      String(
        department.status || "active"
      ).toLowerCase() === "active"
  ).length;

  const inactiveCount =
    departments.length - activeCount;

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div>
          <h1>Departments</h1>

          <p>
            View and manage departments configured
            by the Super Admin.
          </p>
        </div>

        <div className="table-actions">
          <button
            type="button"
            className="secondary-button"
            onClick={() =>
              fetchDepartments(true)
            }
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
            Add Department
          </button>
        </div>
      </div>

      {/* Statistics */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>
                Total Departments
              </span>

              <h2>
                {departments.length}
              </h2>
            </div>

            <div className="stat-icon">
              <Building2 size={21} />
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

      {/* Filters */}
      <section className="dashboard-panel">
        <div className="teachers-filters">
          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search by department name or code..."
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

      {/* Error */}
      {error && (
        <div className="page-error">
          {error}
        </div>
      )}

      {/* Department Table */}
      <section className="dashboard-panel">
        <div className="panel-header">
          <div>
            <h3>Department List</h3>

            <p>
              {filteredDepartments.length} department
              {filteredDepartments.length !== 1
                ? "s"
                : ""}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading departments...
          </div>
        ) : filteredDepartments.length ===
          0 ? (
          <div className="empty-dashboard-state">
            <Building2 size={35} />

            <h4>No departments found</h4>

            <p>
              Departments configured in the system
              will appear here.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Department Name</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredDepartments.map(
                  (department) => {
                    const status =
                      String(
                        department.status ||
                          "active"
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          department.departmentId
                        }
                      >
                        <td>
                          <strong>
                            {department.code ||
                              "—"}
                          </strong>
                        </td>

                        <td>
                          {department.name ||
                            "—"}
                        </td>

                        <td>
                          {department.description ||
                            "—"}
                        </td>

                        <td>
                          <button
                            type="button"
                            className={`status-badge ${
                              status ===
                              "active"
                                ? "active"
                                : "inactive"
                            }`}
                            onClick={() =>
                              handleToggleStatus(
                                department
                              )
                            }
                          >
                            {status ===
                            "active"
                              ? "Active"
                              : "Inactive"}
                          </button>
                        </td>

                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="icon-button"
                              title="Edit department"
                              onClick={() =>
                                openEditModal(
                                  department
                                )
                              }
                            >
                              <Pencil
                                size={16}
                              />
                            </button>

                            <button
                              type="button"
                              className="icon-button danger"
                              title="Delete department"
                              onClick={() =>
                                handleDelete(
                                  department
                                )
                              }
                            >
                              <Trash2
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

      {/* Modal */}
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
                  {editingDepartment
                    ? "Edit Department"
                    : "Add Department"}
                </h3>

                <p>
                  {editingDepartment
                    ? "Update department information."
                    : "Create a new department."}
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
              <div className="form-row">
                <div className="form-group">
                  <label>
                    Department Name
                  </label>

                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="e.g. Computer Science and Engineering"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>
                    Department Code
                  </label>

                  <input
                    name="code"
                    value={form.code}
                    onChange={handleChange}
                    placeholder="e.g. CSE"
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Description</label>

                <textarea
                  name="description"
                  value={
                    form.description
                  }
                  onChange={handleChange}
                  placeholder="Department description"
                  rows={4}
                />
              </div>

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
                    : editingDepartment
                    ? "Update Department"
                    : "Create Department"}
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