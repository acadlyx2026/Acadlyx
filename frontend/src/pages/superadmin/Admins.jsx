import { useEffect, useMemo, useState } from "react";
import {
  Users,
  Search,
  Plus,
  Edit,
  Trash2,
  Power,
  X,
} from "lucide-react";

import api from "../../services/api";

function Admins() {
  const [admins, setAdmins] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState(null);

  const [error, setError] = useState("");

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    departmentId: "",
    status: "active",
  });

  // =====================================================
  // LOAD DATA
  // =====================================================

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [adminResponse, departmentResponse] =
        await Promise.all([
          api.get("/superadmin/admins"),
          api.get("/superadmin/departments"),
        ]);

      if (adminResponse.data?.success) {
        setAdmins(
          adminResponse.data.admins ||
            adminResponse.data.data ||
            []
        );
      } else {
        throw new Error(
          adminResponse.data?.message ||
            "Failed to load admins."
        );
      }

      if (departmentResponse.data?.success) {
        setDepartments(
          departmentResponse.data.departments ||
            departmentResponse.data.data ||
            []
        );
      } else {
        throw new Error(
          departmentResponse.data?.message ||
            "Failed to load departments."
        );
      }
    } catch (err) {
      console.error("Load data error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load admin data."
      );
    } finally {
      setLoading(false);
    }
  };

  const loadAdmins = async () => {
    try {
      const response = await api.get("/superadmin/admins");

      if (response.data?.success) {
        setAdmins(
          response.data.admins ||
            response.data.data ||
            []
        );
      }
    } catch (err) {
      console.error("Failed to reload admins:", err);
      setError(
        err.response?.data?.message ||
          "Failed to refresh admins."
      );
    }
  };

  // =====================================================
  // DEPARTMENT NAME
  // =====================================================

  const getDepartmentName = (departmentId) => {
    if (!departmentId) return "Not Assigned";

    const department = departments.find(
      (item) =>
        item.departmentId === departmentId
    );

    return department?.name || "Unknown Department";
  };

  // =====================================================
  // FILTER ADMINS
  // =====================================================

  const filteredAdmins = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return admins.filter((admin) => {
      const departmentName =
        departments.find(
          (item) =>
            item.departmentId === admin.departmentId
        )?.name || "";

      const matchesSearch =
        !searchText ||
        admin.name?.toLowerCase().includes(searchText) ||
        admin.email?.toLowerCase().includes(searchText) ||
        admin.phone?.toLowerCase().includes(searchText) ||
        admin.userId?.toLowerCase().includes(searchText) ||
        departmentName.toLowerCase().includes(searchText);

      const matchesStatus =
        status === "all" || admin.status === status;

      return matchesSearch && matchesStatus;
    });
  }, [admins, departments, search, status]);

  // =====================================================
  // OPEN ADD MODAL
  // =====================================================

  const handleAdd = () => {
    setEditingAdmin(null);

    setFormData({
      name: "",
      email: "",
      phone: "",
      password: "",
      departmentId: "",
      status: "active",
    });

    setError("");
    setShowModal(true);
  };

  // =====================================================
  // OPEN EDIT MODAL
  // =====================================================

  const handleEdit = (admin) => {
    setEditingAdmin(admin);

    setFormData({
      name: admin.name || "",
      email: admin.email || "",
      phone: admin.phone || "",
      password: "",
      departmentId: admin.departmentId || "",
      status: admin.status || "active",
    });

    setError("");
    setShowModal(true);
  };

  // =====================================================
  // CLOSE MODAL
  // =====================================================

  const handleClose = () => {
    if (saving) return;

    setShowModal(false);
    setEditingAdmin(null);
    setError("");
  };

  // =====================================================
  // FORM CHANGE
  // =====================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // =====================================================
  // CREATE / UPDATE ADMIN
  // =====================================================

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!formData.name.trim()) {
      setError("Admin name is required.");
      return;
    }

    if (!formData.email.trim()) {
      setError("Email is required.");
      return;
    }

    if (!formData.departmentId) {
      setError("Please select a department.");
      return;
    }

    if (!editingAdmin && !formData.password) {
      setError("Password is required.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        departmentId: formData.departmentId,
        status: formData.status,
      };

      if (formData.password) {
        payload.password = formData.password;
      }

      let response;

      if (editingAdmin) {
        response = await api.put(
          `/superadmin/admins/${editingAdmin.userId}`,
          payload
        );
      } else {
        response = await api.post(
          "/superadmin/admins",
          payload
        );
      }

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Unable to save admin."
        );
      }

      setShowModal(false);
      setEditingAdmin(null);

      await loadAdmins();
    } catch (err) {
      console.error("Save admin error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save admin."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // TOGGLE ADMIN STATUS
  // =====================================================

  const handleToggleStatus = async (admin) => {
    const newStatus =
      admin.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        newStatus === "active" ? "activate" : "deactivate"
      } ${admin.name}?`
    );

    if (!confirmed) return;

    try {
      setError("");

      await api.patch(
        `/superadmin/admins/${admin.userId}/status`,
        {
          status: newStatus,
        }
      );

      await loadAdmins();
    } catch (err) {
      console.error("Admin status update error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to update admin status."
      );
    }
  };

  // =====================================================
  // DELETE ADMIN
  // =====================================================

  const handleDelete = async (admin) => {
    const confirmed = window.confirm(
      `Delete admin "${admin.name}"?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      setError("");

      await api.delete(
        `/superadmin/admins/${admin.userId}`
      );

      await loadAdmins();
    } catch (err) {
      console.error("Delete admin error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to delete admin."
      );
    }
  };

  // =====================================================
  // STATISTICS
  // =====================================================

  const activeCount = admins.filter(
    (admin) => admin.status === "active"
  ).length;

  const inactiveCount = admins.filter(
    (admin) => admin.status !== "active"
  ).length;

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="att-page">
      <div className="att-container">

        {/* PAGE HEADER */}

        <div className="att-page-header">
          <div className="att-page-heading">
            <span className="att-eyebrow">
              System Administration
            </span>

            <h1 className="att-page-title">
              Admins
            </h1>

            <p className="att-page-description">
              Manage administrator accounts, departments
              and access to the attendance system.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-primary"
            onClick={handleAdd}
            disabled={departments.length === 0}
          >
            <Plus size={18} />
            Add Admin
          </button>
        </div>

        {/* ERROR MESSAGE */}

        {error && !showModal && (
          <div className="att-alert att-alert-danger">
            {error}
          </div>
        )}

        {/* STATISTICS */}

        <div className="att-stats-grid">

          <div className="att-stat-card">
            <div className="att-stat-label">
              Total Admins
            </div>

            <div className="att-stat-value">
              {admins.length}
            </div>

            <div className="att-stat-icon">
              <Users size={21} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">
              Active Admins
            </div>

            <div className="att-stat-value">
              {activeCount}
            </div>

            <div className="att-stat-icon">
              <Power size={21} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">
              Inactive Admins
            </div>

            <div className="att-stat-value">
              {inactiveCount}
            </div>

            <div className="att-stat-icon">
              <Power size={21} />
            </div>
          </div>

        </div>

        {/* FILTERS */}

        <div className="att-toolbar">
          <div className="att-search">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search name, email, department or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="att-toolbar-actions">
            <select
              className="att-select"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* ADMIN TABLE */}

        <div className="att-card att-table-card">
          <div className="att-table-header">
            <div>
              <h3 className="att-card-title">
                Administrator Records
              </h3>

              <p className="att-card-description">
                Manage administrator accounts and their
                assigned departments.
              </p>
            </div>

            <span className="att-badge att-badge-primary">
              {filteredAdmins.length} Records
            </span>
          </div>

          <div className="att-table-container">
            <table className="att-table">

              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Department</th>
                  <th>User ID</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7">
                      <div className="att-empty-state">
                        <p>Loading admins...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredAdmins.length === 0 ? (
                  <tr>
                    <td colSpan="7">
                      <div className="att-empty-state">
                        <Users size={35} />

                        <h3>No admins found</h3>

                        <p>
                          {search || status !== "all"
                            ? "Try changing your search or filter."
                            : "Administrator accounts will appear here when available."}
                        </p>

                        {!search && status === "all" && (
                          <button
                            type="button"
                            className="att-btn att-btn-primary"
                            onClick={handleAdd}
                          >
                            <Plus size={16} />
                            Add Admin
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredAdmins.map((admin) => (
                    <tr key={admin.userId || admin.email}>
                      <td>
                        <strong>
                          {admin.name || "—"}
                        </strong>
                      </td>

                      <td>
                        {admin.email || "—"}
                      </td>

                      <td>
                        {admin.phone || "—"}
                      </td>

                      <td>
                        <span className="att-badge att-badge-primary">
                          {getDepartmentName(admin.departmentId)}
                        </span>
                      </td>

                      <td>
                        {admin.userId || "—"}
                      </td>

                      <td>
                        <span
                          className={`att-badge ${
                            admin.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          }`}
                        >
                          {admin.status || "inactive"}
                        </span>
                      </td>

                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            type="button"
                            className="att-btn att-btn-secondary"
                            title="Edit admin"
                            onClick={() => handleEdit(admin)}
                            style={{
                              padding: "8px",
                              minWidth: "auto",
                            }}
                          >
                            <Edit size={16} />
                          </button>

                          <button
                            type="button"
                            className="att-btn att-btn-secondary"
                            title={
                              admin.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            onClick={() =>
                              handleToggleStatus(admin)
                            }
                            style={{
                              padding: "8px",
                              minWidth: "auto",
                            }}
                          >
                            <Power size={16} />
                          </button>

                          <button
                            type="button"
                            className="att-btn att-btn-danger"
                            title="Delete admin"
                            onClick={() => handleDelete(admin)}
                            style={{
                              padding: "8px",
                              minWidth: "auto",
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ADD / EDIT MODAL */}

        {showModal && (
          <div className="modal-overlay">
            <div className="modal-card">

              {/* MODAL HEADER */}

              <div className="modal-header">
                <div>
                  <h2>
                    {editingAdmin
                      ? "Edit Admin"
                      : "Add Admin"}
                  </h2>

                  <p>
                    {editingAdmin
                      ? "Update administrator information and department."
                      : "Create a new administrator account and assign a department."}
                  </p>
                </div>

                <button
                  type="button"
                  className="modal-close"
                  onClick={handleClose}
                  disabled={saving}
                >
                  <X size={20} />
                </button>
              </div>

              {/* MODAL ERROR */}

              {error && (
                <div className="att-alert att-alert-danger">
                  {error}
                </div>
              )}

              {/* FORM */}

              <form
                className="modal-form"
                onSubmit={handleSubmit}
              >

                {/* NAME */}

                <div className="form-group">
                  <label>Full Name</label>

                  <input
                    type="text"
                    name="name"
                    placeholder="Enter admin name"
                    value={formData.name}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* EMAIL */}

                <div className="form-group">
                  <label>Email</label>

                  <input
                    type="email"
                    name="email"
                    placeholder="admin@example.com"
                    value={formData.email}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* PHONE */}

                <div className="form-group">
                  <label>Phone</label>

                  <input
                    type="tel"
                    name="phone"
                    placeholder="Enter phone number"
                    value={formData.phone}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* DEPARTMENT */}

                <div className="form-group">
                  <label>Assign Department</label>

                  <select
                    name="departmentId"
                    value={formData.departmentId}
                    onChange={handleChange}
                    disabled={saving}
                    required
                  >
                    <option value="">
                      Select Department
                    </option>

                    {departments
                      .filter(
                        (department) =>
                          department.status === "active"
                      )
                      .map((department) => (
                        <option
                          key={department.departmentId}
                          value={department.departmentId}
                        >
                          {department.name}
                          {department.code
                            ? ` (${department.code})`
                            : ""}
                        </option>
                      ))}
                  </select>
                </div>

                {/* PASSWORD */}

                <div className="form-group">
                  <label>
                    {editingAdmin
                      ? "New Password (optional)"
                      : "Password"}
                  </label>

                  <input
                    type="password"
                    name="password"
                    placeholder={
                      editingAdmin
                        ? "Leave blank to keep current password"
                        : "Enter password"
                    }
                    value={formData.password}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* STATUS */}

                <div className="form-group">
                  <label>Status</label>

                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    disabled={saving}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                {/* ACTIONS */}

                <div className="modal-actions">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={handleClose}
                    disabled={saving}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="att-btn att-btn-primary"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingAdmin
                      ? "Update Admin"
                      : "Create Admin"}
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

export default Admins;