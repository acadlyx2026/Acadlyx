import React, { useEffect, useMemo, useState } from "react";

import {
  Search,
  Plus,
  Edit,
  Trash2,
  X,
  RefreshCw,
  UserCheck,
  UserX,
  Eye,
  Users,
  Mail,
  Phone,
  GraduationCap,
  Building2,
  IdCard,
  KeyRound,
} from "lucide-react";

import { toast } from "sonner";
import api from "../../services/api";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  departmentId: "",
};

export default function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);

  const [editingTeacher, setEditingTeacher] = useState(null);
  const [viewingTeacher, setViewingTeacher] = useState(null);

  const [form, setForm] = useState({ ...emptyForm });

  // =========================================================
  // LOAD DATA
  // =========================================================

  const loadPageData = async () => {
    try {
      setLoading(true);

      const [teachersResponse, departmentsResponse] = await Promise.all([
        api.get("/superadmin/teachers"),
        api.get("/superadmin/departments"),
      ]);

      const teacherData = teachersResponse?.data;
      const departmentData = departmentsResponse?.data;

      if (!teacherData?.success) {
        throw new Error(teacherData?.message || "Failed to load teachers");
      }

      setTeachers(teacherData?.data || teacherData?.teachers || []);

      setDepartments(departmentData?.data || departmentData?.departments || []);
    } catch (error) {
      console.error("Load teachers error:", error);

      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to load teacher data",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPageData();
  }, []);

  // =========================================================
  // HELPERS
  // =========================================================

  const getTeacherId = (teacher) => {
    return teacher?.teacherId || teacher?.id || "";
  };

  const getTeacherStatus = (teacher) => {
    return String(teacher?.status || "active").toLowerCase();
  };

  const getDepartmentName = (departmentId) => {
    if (!departmentId) return "Not assigned";

    const department = departments.find(
      (item) => item.departmentId === departmentId || item.id === departmentId,
    );

    return department?.name || department?.departmentName || departmentId;
  };

  const getErrorMessage = (error) => {
    const backendData = error?.response?.data;

    return (
      backendData?.message ||
      backendData?.error ||
      error?.message ||
      "Something went wrong"
    );
  };

  // =========================================================
  // FILTER
  // =========================================================

  const filteredTeachers = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return teachers;

    return teachers.filter((teacher) => {
      const searchable = [
        teacher?.teacherId,
        teacher?.employeeId,
        teacher?.name,
        teacher?.email,
        teacher?.phone,
        getDepartmentName(teacher?.departmentId),
        teacher?.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(value);
    });
  }, [teachers, search, departments]);

  // =========================================================
  // STATISTICS
  // =========================================================

  const totalTeachers = teachers.length;

  const activeTeachers = teachers.filter(
    (teacher) => getTeacherStatus(teacher) === "active",
  ).length;

  const inactiveTeachers = totalTeachers - activeTeachers;

  // =========================================================
  // CREATE
  // =========================================================

  const openCreateModal = () => {
    setEditingTeacher(null);
    setForm({ ...emptyForm });
    setShowModal(true);
  };

  // =========================================================
  // EDIT
  // =========================================================

  const openEditModal = (teacher) => {
    setEditingTeacher(teacher);

    setForm({
      name: teacher?.name || "",
      email: teacher?.email || "",
      phone: teacher?.phone || "",
      departmentId: teacher?.departmentId || "",
    });

    setShowModal(true);
  };

  // =========================================================
  // VIEW
  // =========================================================

  const openViewModal = (teacher) => {
    setViewingTeacher(teacher);
    setShowViewModal(true);
  };

  // =========================================================
  // CLOSE MODALS
  // =========================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingTeacher(null);
    setForm({ ...emptyForm });
  };

  const closeViewModal = () => {
    setShowViewModal(false);
    setViewingTeacher(null);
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
  // CREATE / UPDATE
  // =========================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      toast.error("Teacher name is required");
      return;
    }

    if (!form.email.trim()) {
      toast.error("Email is required");
      return;
    }

    if (!form.departmentId) {
      toast.error("Department is required");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        departmentId: form.departmentId,
        designation: "Faculty",
      };

      let response;

      // ==========================================
      // UPDATE EXISTING TEACHER
      // ==========================================

      if (editingTeacher) {
        const teacherId = getTeacherId(editingTeacher);

        if (!teacherId) {
          throw new Error("Teacher ID not found");
        }

        response = await api.put(`/superadmin/teachers/${teacherId}`, payload);
      } else {
        // ==========================================
        // CREATE NEW TEACHER
        // ==========================================

        response = await api.post("/superadmin/teachers", payload);
      }

      // ==========================================
      // RESPONSE VALIDATION
      // ==========================================

      if (!response?.data?.success) {
        throw new Error(response?.data?.message || "Unable to save teacher");
      }

      // ==========================================
      // SUCCESS MESSAGE
      // ==========================================

      if (editingTeacher) {
        toast.success("Teacher updated successfully");
      } else {
        const createdTeacher =
          response?.data?.teacher || response?.data?.data || {};

        const employeeId =
          createdTeacher?.employeeId || response?.data?.employeeId;

        const temporaryPassword = response?.data?.temporaryPassword;

        if (temporaryPassword) {
          // Show autogenerated login credentials
          toast.success(
            `Teacher created successfully!\n\n` +
              `Name: ${createdTeacher?.name || form.name}\n` +
              `Email: ${createdTeacher?.email || form.email}\n` +
              `Employee ID: ${employeeId || "Not assigned"}\n` +
              `Temporary Password: ${temporaryPassword}`,
            {
              duration: 12000,
            },
          );
        } else {
          toast.success(
            employeeId
              ? `Teacher created successfully. Employee ID: ${employeeId}`
              : "Teacher created successfully.",
            {
              duration: 6000,
            },
          );
        }
      }

      // ==========================================
      // RESET FORM
      // ==========================================

      setShowModal(false);
      setEditingTeacher(null);
      setForm({ ...emptyForm });

      // ==========================================
      // REFRESH TEACHER LIST
      // ==========================================

      await loadPageData();
    } catch (error) {
      console.error("Save teacher error:", error);
      console.error("HTTP Status:", error?.response?.status);
      console.error("Backend response:", error?.response?.data);

      toast.error(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // ACTIVATE / DEACTIVATE
  // =========================================================

  const handleStatusToggle = async (teacher) => {
    const teacherId = getTeacherId(teacher);

    if (!teacherId) {
      toast.error("Teacher ID not found");
      return;
    }

    const currentStatus = getTeacherStatus(teacher);

    const newStatus = currentStatus === "active" ? "inactive" : "active";

    const action = newStatus === "active" ? "activate" : "deactivate";

    const confirmed = window.confirm(
      newStatus === "active"
        ? `Are you sure you want to activate ${teacher.name}?`
        : `Are you sure you want to deactivate ${teacher.name}?\n\nTheir academic records will be preserved.`,
    );

    if (!confirmed) return;

    try {
      // Backend route uses PUT
      const response = await api.put(
        `/superadmin/teachers/${teacherId}/status`,
        {
          status: newStatus,
        },
      );

      if (!response?.data?.success) {
        throw new Error(
          response?.data?.message || `Unable to ${action} teacher`,
        );
      }

      toast.success(
        response?.data?.message || `Teacher ${action}d successfully`,
      );

      await loadPageData();
    } catch (error) {
      console.error(`${action} teacher error:`, error);

      toast.error(getErrorMessage(error));
    }
  };

  // =========================================================
  // RESET TEACHER PASSWORD
  // =========================================================

  const handleResetPassword = async (teacher) => {
    const userId = teacher?.userId;

    if (!userId) {
      toast.error("Teacher account ID not found. Cannot reset password.");
      return;
    }

    const confirmed = window.confirm(
      `Send a password reset link to ${teacher.name}?\n\n` +
        `Email: ${teacher.email}\n\n` +
        `The teacher will receive an email with instructions to create a new password.`,
    );

    if (!confirmed) return;

    try {
      const response = await api.post(
        `/superadmin/credentials/users/${userId}/reset-password`,
      );

      if (!response?.data?.success) {
        throw new Error(
          response?.data?.message || "Unable to send password reset email.",
        );
      }

      toast.success(
        response?.data?.message ||
          `Password reset link sent to ${teacher.email}`,
      );
    } catch (error) {
      console.error("Teacher password reset error:", error);

      toast.error(
        getErrorMessage(error) || "Failed to send password reset email.",
      );
    }
  };

  // =========================================================
  // DELETE
  // =========================================================

  const handleDelete = async (teacher) => {
    const teacherId = getTeacherId(teacher);

    if (!teacherId) {
      toast.error("Teacher ID not found");
      return;
    }

    const confirmed = window.confirm(
      `PERMANENT DELETE\n\nAre you sure you want to permanently delete ${teacher.name}?\n\nThis action cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      const response = await api.delete(`/superadmin/teachers/${teacherId}`);

      if (!response?.data?.success) {
        throw new Error(response?.data?.message || "Failed to delete teacher");
      }

      toast.success(response?.data?.message || "Teacher deleted successfully");

      await loadPageData();
    } catch (error) {
      console.error("Delete teacher error:", error);

      const status = error?.response?.status;

      if (status === 409) {
        toast.error(
          error?.response?.data?.message ||
            "Teacher has associated academic records and cannot be deleted. Deactivate them instead.",
        );
      } else {
        toast.error(getErrorMessage(error));
      }
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="att-page">
      <div className="att-container">
        {/* HEADER */}
        <div className="att-page-header teachers-header">
          <div>
            <div className="att-eyebrow">FACULTY MANAGEMENT</div>

            <h1 className="att-page-title">Teachers</h1>

            <p className="att-page-description">
              Manage faculty members, departments, contact information and
              teaching staff.
            </p>
          </div>

          <div className="att-header-actions">
            <button
              className="att-btn att-btn-secondary"
              onClick={loadPageData}
              disabled={loading}
              type="button"
            >
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>

            <button
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
              type="button"
            >
              <Plus size={17} />
              Add Teacher
            </button>
          </div>
        </div>

        {/* STATISTICS */}
        <div className="att-stats-grid teachers-stats-grid">
          <div className="att-stat-card">
            <div className="att-stat-label">Total Teachers</div>

            <div className="att-stat-value">{totalTeachers}</div>

            <div className="att-stat-icon">
              <Users size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Active Teachers</div>

            <div className="att-stat-value">{activeTeachers}</div>

            <div className="att-stat-icon">
              <UserCheck size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Inactive Teachers</div>

            <div className="att-stat-value">{inactiveTeachers}</div>

            <div className="att-stat-icon">
              <UserX size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Departments</div>

            <div className="att-stat-value">{departments.length}</div>

            <div className="att-stat-icon">
              <Building2 size={20} />
            </div>
          </div>
        </div>

        {/* TABLE CARD */}
        <div className="att-table-card">
          {/* TOOLBAR */}
          <div className="att-table-header teachers-toolbar">
            <div>
              <h2 className="att-card-title">Faculty Directory</h2>

              <p className="att-card-description">
                View and manage all registered teachers.
              </p>
            </div>

            <div className="teachers-search-wrapper">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search teachers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="att-search"
              />

              {search && (
                <button
                  className="teachers-clear-search"
                  onClick={() => setSearch("")}
                  type="button"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          {/* TABLE */}
          <div className="att-table-container">
            <table className="att-table teachers-table">
              <thead>
                <tr>
                  <th>Teacher</th>
                  <th>Employee ID</th>
                  <th>Contact</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="6" className="teachers-empty">
                      <RefreshCw size={20} className="animate-spin" />
                      <span>Loading teachers...</span>
                    </td>
                  </tr>
                ) : filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="teachers-empty">
                      <Users size={30} />
                      <strong>No teachers found</strong>

                      <span>
                        {search
                          ? "Try changing your search."
                          : "Add your first teacher to get started."}
                      </span>
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((teacher) => {
                    const teacherId = getTeacherId(teacher);
                    const status = getTeacherStatus(teacher);

                    return (
                      <tr key={teacherId}>
                        <td>
                          <div className="teachers-profile-cell">
                            <div className="teachers-avatar">
                              {teacher.name?.charAt(0)?.toUpperCase() || "T"}
                            </div>

                            <div className="teachers-profile-info">
                              <strong>{teacher.name}</strong>

                              <span>{teacher.teacherId || teacherId}</span>
                            </div>
                          </div>
                        </td>

                        <td>{teacher.employeeId || "—"}</td>

                        <td>
                          <div className="teachers-contact-cell">
                            <span>
                              <Mail size={14} />
                              {teacher.email || "—"}
                            </span>

                            <span>
                              <Phone size={14} />
                              {teacher.phone || "—"}
                            </span>
                          </div>
                        </td>

                        <td>{getDepartmentName(teacher.departmentId)}</td>

                        <td>
                          <span
                            className={`att-badge ${
                              status === "active"
                                ? "att-badge-success"
                                : "att-badge-inactive"
                            }`}
                          >
                            {status}
                          </span>
                        </td>

                        <td>
                          <div className="teachers-action-buttons">
                            {/* VIEW */}
                            <button
                              className="teachers-icon-button"
                              title="View"
                              onClick={() => openViewModal(teacher)}
                              type="button"
                            >
                              <Eye size={16} />
                            </button>

                            {/* EDIT */}
                            <button
                              className="teachers-icon-button"
                              title="Edit"
                              onClick={() => openEditModal(teacher)}
                              type="button"
                            >
                              <Edit size={16} />
                            </button>

                            {/* RESET PASSWORD */}
                            <button
                              className="teachers-icon-button"
                              title="Reset Password"
                              onClick={() => handleResetPassword(teacher)}
                              type="button"
                            >
                              <KeyRound size={16} />
                            </button>

                            {/* STATUS */}
                            <button
                              className="teachers-icon-button"
                              title={
                                status === "active" ? "Deactivate" : "Activate"
                              }
                              onClick={() => handleStatusToggle(teacher)}
                              type="button"
                            >
                              {status === "active" ? (
                                <UserX size={16} />
                              ) : (
                                <UserCheck size={16} />
                              )}
                            </button>

                            {/* DELETE */}
                            <button
                              className="teachers-icon-button teachers-delete-button"
                              title="Delete"
                              onClick={() => handleDelete(teacher)}
                              type="button"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {!loading && (
            <div className="teachers-table-footer">
              Showing {filteredTeachers.length} of {teachers.length} teachers
            </div>
          )}
        </div>
      </div>

      {/* =====================================================
          CREATE / EDIT MODAL
      ===================================================== */}

      {showModal && (
        <div className="students-modal-overlay" onClick={closeModal}>
          <div
            className="students-modal teachers-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* HEADER */}
            <div className="students-modal-header">
              <div className="students-modal-heading-icon">
                <GraduationCap size={22} />
              </div>

              <div>
                <h2 className="students-modal-heading">
                  {editingTeacher ? "Edit Teacher" : "Add New Teacher"}
                </h2>

                <p>
                  {editingTeacher
                    ? "Update teacher information."
                    : "Enter the details of the new faculty member."}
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
            <form className="students-form" onSubmit={handleSubmit}>
              <div className="students-form-section">
                <h3>Personal Information</h3>

                <div className="att-form-grid">
                  {/* NAME */}
                  <div className="att-form-group">
                    <label className="att-label">Full Name *</label>

                    <input
                      className="att-input"
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="Enter teacher name"
                      required
                    />
                  </div>

                  {/* EMAIL */}
                  <div className="att-form-group">
                    <label className="att-label">Email Address *</label>

                    <input
                      className="att-input"
                      type="email"
                      name="email"
                      value={form.email}
                      onChange={handleChange}
                      placeholder="teacher@example.com"
                      required
                    />
                  </div>

                  {/* PHONE */}
                  <div className="att-form-group">
                    <label className="att-label">Phone Number</label>

                    <input
                      className="att-input"
                      name="phone"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="Enter phone number"
                    />
                  </div>

                  {/* DEPARTMENT */}
                  <div className="att-form-group">
                    <label className="att-label">Department *</label>

                    <select
                      className="att-select"
                      name="departmentId"
                      value={form.departmentId}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select Department</option>

                      {departments.map((department) => {
                        const departmentId =
                          department.departmentId || department.id;

                        return (
                          <option key={departmentId} value={departmentId}>
                            {department.name || department.departmentName}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              </div>

              {/* INFO */}
              {!editingTeacher && (
                <div className="students-info-box">
                  <GraduationCap size={18} />

                  <span>
                    Teacher ID, Employee ID, account and temporary password will
                    be generated automatically. Login credentials will be sent
                    to the teacher's email.
                  </span>
                </div>
              )}

              {/* FOOTER */}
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
                      <RefreshCw size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : editingTeacher ? (
                    "Update Teacher"
                  ) : (
                    "Create Teacher"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================
          VIEW TEACHER MODAL
      ===================================================== */}

      {showViewModal && viewingTeacher && (
        <div className="students-modal-overlay" onClick={closeViewModal}>
          <div
            className="students-modal teachers-view-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* HEADER */}
            <div className="students-modal-header">
              <div className="students-modal-heading-icon">
                <Eye size={22} />
              </div>

              <div>
                <h2 className="students-modal-heading">Teacher Details</h2>

                <p>Faculty profile information</p>
              </div>

              <button
                className="students-modal-close"
                onClick={closeViewModal}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            {/* PROFILE */}
            <div className="teachers-view-content">
              <div className="teachers-view-profile">
                <div className="teachers-view-avatar">
                  {viewingTeacher.name?.charAt(0)?.toUpperCase() || "T"}
                </div>

                <h3>{viewingTeacher.name}</h3>

                <p>Faculty Member</p>

                <span
                  className={`att-badge ${
                    getTeacherStatus(viewingTeacher) === "active"
                      ? "att-badge-success"
                      : "att-badge-inactive"
                  }`}
                >
                  {getTeacherStatus(viewingTeacher)}
                </span>
              </div>

              <div className="teachers-detail-grid">
                <div className="teachers-detail-item">
                  <span>Teacher ID</span>

                  <strong>
                    {viewingTeacher.teacherId || getTeacherId(viewingTeacher)}
                  </strong>
                </div>

                <div className="teachers-detail-item">
                  <span>Employee ID</span>

                  <strong>{viewingTeacher.employeeId || "—"}</strong>
                </div>

                <div className="teachers-detail-item">
                  <span>Email</span>

                  <strong>{viewingTeacher.email || "—"}</strong>
                </div>

                <div className="teachers-detail-item">
                  <span>Phone</span>

                  <strong>{viewingTeacher.phone || "—"}</strong>
                </div>

                <div className="teachers-detail-item">
                  <span>Department</span>

                  <strong>
                    {getDepartmentName(viewingTeacher.departmentId)}
                  </strong>
                </div>

                <div className="teachers-detail-item">
                  <span>Status</span>

                  <strong>{getTeacherStatus(viewingTeacher)}</strong>
                </div>
              </div>
            </div>

            {/* FOOTER */}
            <div className="students-modal-footer">
              <button
                className="att-btn att-btn-secondary"
                onClick={closeViewModal}
                type="button"
              >
                Close
              </button>

              <button
                className="att-btn att-btn-primary"
                onClick={() => {
                  const teacher = viewingTeacher;

                  closeViewModal();
                  openEditModal(teacher);
                }}
                type="button"
              >
                <Edit size={16} />
                Edit Teacher
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
