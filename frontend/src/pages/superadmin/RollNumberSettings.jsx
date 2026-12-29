import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Hash,
  X,
  Search,
  GraduationCap,
  Users,
  CheckCircle,
  AlertCircle,
} from "lucide-react";

import api from "../../services/api";

function RollNumberSettings() {
  const [rules, setRules] = useState([]);
  const [courses, setCourses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingRule, setEditingRule] = useState(null);

  const [form, setForm] = useState({
    courseId: "",
    prefix: "",
    sequenceLength: 3,
    startingNumber: 1,
    status: "active",
  });

  // =========================================================
  // FETCH RULES
  // =========================================================

  const fetchRules = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/superadmin/roll-number-rules");

      const data = response.data;

      setRules(data.rules || data.data || []);
    } catch (err) {
      console.error("Failed to load roll number rules:", err);

      setError(
        err.response?.data?.message || "Failed to load roll number settings.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =========================================================
  // FETCH COURSES
  // =========================================================

  const fetchCourses = async () => {
    try {
      const response = await api.get("/superadmin/courses");

      const data = response.data;

      setCourses(data.courses || data.data || []);
    } catch (err) {
      console.error("Failed to load courses:", err);

      setError(err.response?.data?.message || "Failed to load courses.");
    }
  };

  useEffect(() => {
    fetchRules();
    fetchCourses();
  }, []);

  // =========================================================
  // COURSE NAME
  // =========================================================

  const getCourseName = (courseId) => {
    const course = courses.find(
      (item) => item.courseId === courseId || item.id === courseId,
    );

    return course?.name || course?.code || courseId || "—";
  };

  // =========================================================
  // PREVIEW
  // =========================================================

  const preview = useMemo(() => {
    const prefix = String(form.prefix || "").trim();
    const length = Number(form.sequenceLength || 0);
    const starting = Number(form.startingNumber || 0);

    if (!prefix || !length) {
      return "—";
    }

    return prefix + String(starting).padStart(length, "0");
  }, [form.prefix, form.sequenceLength, form.startingNumber]);

  // =========================================================
  // FILTER RULES
  // =========================================================

  const filteredRules = useMemo(() => {
    const query = search.trim().toLowerCase();

    return rules.filter((rule) => {
      const courseName = getCourseName(rule.courseId);

      const matchesSearch =
        !query ||
        String(courseName).toLowerCase().includes(query) ||
        String(rule.prefix || "")
          .toLowerCase()
          .includes(query);

      const matchesStatus = !statusFilter || rule.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [rules, courses, search, statusFilter]);

  // =========================================================
  // OPEN CREATE
  // =========================================================

  const openCreateModal = () => {
    setEditingRule(null);

    setForm({
      courseId: "",
      prefix: "",
      sequenceLength: 3,
      startingNumber: 1,
      status: "active",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // =========================================================
  // OPEN EDIT
  // =========================================================

  const openEditModal = (rule) => {
    setEditingRule(rule);

    setForm({
      courseId: rule.courseId || "",
      prefix: rule.prefix || "",
      sequenceLength: Number(rule.sequenceLength) || 3,
      startingNumber: Number(rule.startingNumber) || 1,
      status: rule.status || "active",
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
    setEditingRule(null);
  };

  // =========================================================
  // CHANGE FORM
  // =========================================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]:
        name === "sequenceLength" || name === "startingNumber"
          ? Number(value)
          : value,
    }));
  };

  // =========================================================
  // SAVE RULE
  // =========================================================

  const handleSave = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const prefix = String(form.prefix || "").trim();

    if (!form.courseId) {
      setError("Please select a course.");
      return;
    }

    if (!prefix) {
      setError("Prefix is required.");
      return;
    }

    if (!/^[A-Za-z0-9]+$/.test(prefix)) {
      setError("Prefix can contain only letters and numbers.");
      return;
    }

    if (
      !form.sequenceLength ||
      form.sequenceLength < 1 ||
      form.sequenceLength > 10
    ) {
      setError("Sequence length must be between 1 and 10.");
      return;
    }

    if (
      form.startingNumber === undefined ||
      form.startingNumber === null ||
      form.startingNumber < 0
    ) {
      setError("Starting number cannot be negative.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        courseId: form.courseId,
        prefix,
        sequenceLength: Number(form.sequenceLength),
        startingNumber: Number(form.startingNumber),
        status: form.status,
      };

      if (editingRule) {
        await api.put(
          `/superadmin/roll-number-rules/${editingRule.ruleId}`,
          payload,
        );

        setSuccess("Roll number format updated successfully.");
      } else {
        await api.post("/superadmin/roll-number-rules", payload);

        setSuccess("Roll number format created successfully.");
      }

      setShowModal(false);
      setEditingRule(null);

      await fetchRules(true);
    } catch (err) {
      console.error("Failed to save roll number rule:", err);

      setError(
        err.response?.data?.message || "Failed to save roll number format.",
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // TOGGLE STATUS
  // =========================================================

  const handleToggleStatus = async (rule) => {
    const nextStatus = rule.status === "active" ? "inactive" : "active";

    try {
      setError("");
      setSuccess("");

      await api.put(`/superadmin/roll-number-rules/${rule.ruleId}/status`, {
        status: nextStatus,
      });

      setSuccess(
        `Roll number format ${
          nextStatus === "active" ? "activated" : "deactivated"
        } successfully.`,
      );

      await fetchRules(true);
    } catch (err) {
      console.error("Failed to update rule status:", err);

      setError(err.response?.data?.message || "Failed to update rule status.");
    }
  };

  // =========================================================
  // DELETE
  // =========================================================

  const handleDelete = async (rule) => {
    const confirmed = window.confirm(
      `Delete roll number format for "${getCourseName(rule.courseId)}"?`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      await api.delete(`/superadmin/roll-number-rules/${rule.ruleId}`);

      setSuccess("Roll number format deleted successfully.");

      await fetchRules(true);
    } catch (err) {
      console.error("Failed to delete rule:", err);

      setError(
        err.response?.data?.message || "Failed to delete roll number format.",
      );
    }
  };

  // =========================================================
  // STATISTICS
  // =========================================================

  const totalRules = rules.length;

  const activeRules = rules.filter((rule) => rule.status === "active").length;

  const inactiveRules = rules.filter(
    (rule) => rule.status === "inactive",
  ).length;

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="att-page">
      <div className="att-container">
        {/* HEADER */}
        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">STUDENT MANAGEMENT</span>

            <h1 className="att-page-title">Roll Number Settings</h1>

            <p className="att-page-description">
              Configure automatic roll number formats for each course.
            </p>
          </div>

          <div className="att-toolbar">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={() => fetchRules(true)}
              disabled={refreshing}
            >
              <RefreshCw size={16} className={refreshing ? "spin" : ""} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} />
              Add Format
            </button>
          </div>
        </div>

        {/* ERROR */}
        {error && !showModal && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* SUCCESS */}
        {success && !showModal && (
          <div className="att-alert att-alert-success">
            <CheckCircle size={18} />
            {success}
          </div>
        )}

        {/* INFORMATION CARD */}
        <div className="att-card att-info-card">
          <div className="att-card-header">
            <div className="att-card-heading-icon">
              <Hash size={20} />
            </div>

            <div>
              <h3 className="att-card-title">
                Automatic Roll Number Generation
              </h3>

              <p className="att-card-description">
                Set a separate roll number format for each course. New students
                will receive the next available number automatically.
              </p>
            </div>
          </div>

          <div className="att-info-box">
            <strong>Example:</strong> Prefix <strong>261015</strong> with 3
            digits generates <strong>261015001</strong>,{" "}
            <strong>261015002</strong>, <strong>261015003</strong>...
          </div>
        </div>

        {/* STATISTICS */}
        <div className="att-stats-grid">
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Total Formats</span>
              <h3 className="att-stat-value">{totalRules}</h3>
            </div>
            <div className="att-stat-icon">
              <Hash size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Active Formats</span>
              <h3 className="att-stat-value">{activeRules}</h3>
            </div>
            <div className="att-stat-icon">
              <CheckCircle size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Inactive Formats</span>
              <h3 className="att-stat-value">{inactiveRules}</h3>
            </div>
            <div className="att-stat-icon">
              <Hash size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Available Courses</span>
              <h3 className="att-stat-value">{courses.length}</h3>
            </div>
            <div className="att-stat-icon">
              <GraduationCap size={22} />
            </div>
          </div>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="att-card">
          <div className="att-toolbar">
            <div className="att-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search course or prefix..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="att-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* TABLE */}
        <div className="att-table-card">
          <div className="att-table-header">
            <div>
              <h2 className="att-card-title">
                <Hash size={19} />
                Configured Formats
              </h2>

              <p className="att-card-description">
                {filteredRules.length} format
                {filteredRules.length !== 1 ? "s" : ""} configured
              </p>
            </div>
          </div>

          <div className="att-table-container">
            {loading ? (
              <div className="att-empty-state">
                <RefreshCw size={28} />
                <p>Loading roll number settings...</p>
              </div>
            ) : filteredRules.length === 0 ? (
              <div className="att-empty-state">
                <Hash size={40} />

                <h3>No roll number formats found</h3>

                <p>
                  Add a format to automatically generate student roll numbers.
                </p>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  Add Format
                </button>
              </div>
            ) : (
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Course</th>
                    <th>Prefix</th>
                    <th>Digits</th>
                    <th>Starting No.</th>
                    <th>Next Roll No.</th>
                    <th>Preview</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredRules.map((rule) => {
                    const nextSequence = Number(
                      rule.nextSequence ?? rule.startingNumber ?? 1,
                    );

                    const nextRollNumber = `${rule.prefix || ""}${String(
                      nextSequence,
                    ).padStart(Number(rule.sequenceLength || 3), "0")}`;

                    const previewNumber = `${rule.prefix || ""}${String(
                      rule.startingNumber,
                    ).padStart(Number(rule.sequenceLength || 3), "0")}`;

                    return (
                      <tr key={rule.ruleId}>
                        <td>
                          <strong>{getCourseName(rule.courseId)}</strong>
                        </td>

                        <td>
                          <span className="att-code">{rule.prefix || "—"}</span>
                        </td>

                        <td>{rule.sequenceLength}</td>

                        <td>{rule.startingNumber}</td>

                        <td>
                          <strong className="att-roll-number">
                            {nextRollNumber}
                          </strong>
                        </td>

                        <td>
                          <span className="att-code">{previewNumber}</span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className={`att-badge ${
                              rule.status === "active"
                                ? "att-badge-success"
                                : "att-badge-neutral"
                            }`}
                            onClick={() => handleToggleStatus(rule)}
                          >
                            {rule.status === "active" ? "Active" : "Inactive"}
                          </button>
                        </td>

                        <td>
                          <div className="att-table-actions">
                            <button
                              type="button"
                              className="att-btn att-btn-secondary att-icon-btn"
                              title="Edit format"
                              onClick={() => openEditModal(rule)}
                            >
                              <Pencil size={15} />
                            </button>

                            <button
                              type="button"
                              className="att-btn att-btn-danger att-icon-btn"
                              title="Delete format"
                              onClick={() => handleDelete(rule)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* CREATE / EDIT MODAL */}
      {showModal && (
        <div
          className="att-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeModal();
            }
          }}
        >
          <div className="att-modal" onClick={(e) => e.stopPropagation()}>
            {/* MODAL HEADER */}
            <div className="att-modal-header">
              <div>
                <span className="att-eyebrow">ROLL NUMBER CONFIGURATION</span>

                <h2>
                  {editingRule
                    ? "Edit Roll Number Format"
                    : "Add Roll Number Format"}
                </h2>

                <p>Configure how roll numbers are generated for a course.</p>
              </div>

              <button
                type="button"
                className="att-btn att-btn-secondary att-icon-btn"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={18} />
              </button>
            </div>

            {/* MODAL ERROR */}
            {error && (
              <div className="att-alert att-alert-danger">
                <AlertCircle size={18} />
                {error}
              </div>
            )}

            {/* FORM */}
            <form onSubmit={handleSave}>
              <div className="att-form-grid">
                {/* COURSE */}
                <div className="att-form-group">
                  <label className="att-label">Course</label>

                  <select
                    className="att-select"
                    name="courseId"
                    value={form.courseId}
                    onChange={handleChange}
                    required
                    disabled={Boolean(editingRule)}
                  >
                    <option value="">Select Course</option>

                    {courses.map((course) => (
                      <option key={course.courseId} value={course.courseId}>
                        {course.name || course.code}
                      </option>
                    ))}
                  </select>

                  {editingRule && (
                    <small className="att-field-hint">
                      Course cannot be changed after the format is created.
                    </small>
                  )}
                </div>

                {/* PREFIX */}
                <div className="att-form-group">
                  <label className="att-label">Prefix</label>

                  <input
                    className="att-input"
                    name="prefix"
                    value={form.prefix}
                    onChange={handleChange}
                    placeholder="e.g. 261015"
                    maxLength={20}
                    required
                  />

                  <small className="att-field-hint">Example: 261015</small>
                </div>

                {/* SEQUENCE DIGITS */}
                <div className="att-form-group">
                  <label className="att-label">Sequence Digits</label>

                  <input
                    className="att-input"
                    type="number"
                    name="sequenceLength"
                    value={form.sequenceLength}
                    onChange={handleChange}
                    min="1"
                    max="10"
                    required
                  />

                  <small className="att-field-hint">
                    3 digits produces 001, 002, 003...
                  </small>
                </div>

                {/* STARTING NUMBER */}
                <div className="att-form-group">
                  <label className="att-label">Starting Number</label>

                  <input
                    className="att-input"
                    type="number"
                    name="startingNumber"
                    value={form.startingNumber}
                    onChange={handleChange}
                    min="0"
                    required
                    disabled={Boolean(editingRule)}
                  />

                  {editingRule && (
                    <small className="att-field-hint">
                      Starting number cannot be changed after students have been
                      generated.
                    </small>
                  )}
                </div>

                {/* STATUS */}
                <div className="att-form-group">
                  <label className="att-label">Status</label>

                  <select
                    className="att-select"
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* PREVIEW */}
              <div className="att-roll-preview">
                <div className="att-roll-preview-icon">
                  <Hash size={20} />
                </div>

                <div>
                  <span className="att-roll-preview-label">
                    Roll Number Preview
                  </span>

                  <strong className="att-roll-preview-value">{preview}</strong>
                </div>
              </div>

              {/* ACTIONS */}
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
                  {saving
                    ? "Saving..."
                    : editingRule
                      ? "Update Format"
                      : "Create Format"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default RollNumberSettings;
