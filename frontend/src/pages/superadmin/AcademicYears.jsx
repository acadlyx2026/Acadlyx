import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Search,
  Plus,
  Edit,
  Trash2,
  Power,
  X,
} from "lucide-react";

import api from "../../services/api";


function AcademicYears() {
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingYear, setEditingYear] = useState(null);

  const [formData, setFormData] = useState({
    name: "",
    code: "",
    startDate: "",
    endDate: "",
    status: "active",
  });

  const [error, setError] = useState("");

  // =====================================================
  // LOAD ACADEMIC YEARS
  // =====================================================

  useEffect(() => {
    loadAcademicYears();
  }, []);

  const loadAcademicYears = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get(
        "/superadmin/academic-years"
      );

      if (response.data?.success) {
        setAcademicYears(
          response.data.academicYears ||
            response.data.data ||
            []
        );
      } else {
        setError(
          response.data?.message ||
            "Failed to load academic years."
        );
      }
    } catch (err) {
      console.error(
        "Failed to load academic years:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load academic years."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // FILTER ACADEMIC YEARS
  // =====================================================

  const filteredYears = useMemo(() => {
    const searchText = search.toLowerCase().trim();

    return academicYears.filter((year) => {
      const matchesSearch =
        !searchText ||
        year.name?.toLowerCase().includes(searchText) ||
        year.code?.toLowerCase().includes(searchText);

      const matchesStatus =
        status === "all" || year.status === status;

      return matchesSearch && matchesStatus;
    });
  }, [academicYears, search, status]);

  // =====================================================
  // OPEN ADD MODAL
  // =====================================================

  const handleAdd = () => {
    setEditingYear(null);

    setFormData({
      name: "",
      code: "",
      startDate: "",
      endDate: "",
      status: "active",
    });

    setError("");
    setShowModal(true);
  };

  // =====================================================
  // OPEN EDIT MODAL
  // =====================================================

  const handleEdit = (year) => {
    setEditingYear(year);

    setFormData({
      name: year.name || "",
      code: year.code || "",
      startDate: year.startDate || "",
      endDate: year.endDate || "",
      status: year.status || "active",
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
    setEditingYear(null);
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
  // SAVE ACADEMIC YEAR
  // =====================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      setError("Academic year name is required.");
      return;
    }

    if (!formData.code.trim()) {
      setError("Academic year code is required.");
      return;
    }

    if (
      formData.startDate &&
      formData.endDate &&
      formData.startDate >= formData.endDate
    ) {
      setError("End date must be after start date.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        name: formData.name.trim(),
        code: formData.code.trim(),
        startDate: formData.startDate,
        endDate: formData.endDate,
        status: formData.status,
      };

      let response;

      if (editingYear) {
        response = await api.put(
          `/superadmin/academic-years/${editingYear.academicYearId}`,
          payload
        );
      } else {
        response = await api.post(
          "/superadmin/academic-years",
          payload
        );
      }

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Unable to save academic year."
        );
      }

      setShowModal(false);
      setEditingYear(null);

      await loadAcademicYears();
    } catch (err) {
      console.error("Save academic year error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
            "Unable to save academic year."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // TOGGLE STATUS
  // =====================================================

  const handleToggleStatus = async (year) => {
    const newStatus =
      year.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        newStatus === "active" ? "activate" : "deactivate"
      } ${year.name}?`
    );

    if (!confirmed) return;

    try {
      await api.patch(
        `/superadmin/academic-years/${year.academicYearId}/status`,
        {
          status: newStatus,
        }
      );

      await loadAcademicYears();
    } catch (err) {
      console.error("Status update error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to update academic year status."
      );
    }
  };

  // =====================================================
  // DELETE
  // =====================================================

  const handleDelete = async (year) => {
    const confirmed = window.confirm(
      `Delete academic year "${year.name}"?\n\nThis action cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await api.delete(
        `/superadmin/academic-years/${year.academicYearId}`
      );

      await loadAcademicYears();
    } catch (err) {
      console.error("Delete academic year error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to delete academic year."
      );
    }
  };

  // =====================================================
  // STATISTICS
  // =====================================================

  const activeCount = academicYears.filter(
    (year) => year.status === "active"
  ).length;

  const inactiveCount = academicYears.filter(
    (year) => year.status !== "active"
  ).length;

  // =====================================================
  // UI
  // =====================================================

  return (
    <div className="att-page">
      <div className="att-container">

        {/* ==============================================
            PAGE HEADER
        ============================================== */}

        <div className="att-page-header">
          <div className="att-page-heading">
            <span className="att-eyebrow">
              Academic Management
            </span>

            <h1 className="att-page-title">
              Academic Years
            </h1>

            <p className="att-page-description">
              Create and manage academic years for the
              attendance system.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-primary"
            onClick={handleAdd}
          >
            <Plus size={18} />
            Add Academic Year
          </button>
        </div>

        {/* ==============================================
            ERROR MESSAGE
        ============================================== */}

        {error && !showModal && (
          <div className="att-alert att-alert-danger">
            {error}
          </div>
        )}

        {/* ==============================================
            STATISTICS
        ============================================== */}

        <div className="att-stats-grid">

          {/* TOTAL */}

          <div className="att-stat-card">
            <div className="att-stat-label">
              Total Academic Years
            </div>

            <div className="att-stat-value">
              {academicYears.length}
            </div>

            <div className="att-stat-icon">
              <CalendarDays size={21} />
            </div>
          </div>

          {/* ACTIVE */}

          <div className="att-stat-card">
            <div className="att-stat-label">
              Active Academic Years
            </div>

            <div className="att-stat-value">
              {activeCount}
            </div>

            <div className="att-stat-icon">
              <Power size={21} />
            </div>
          </div>

          {/* INACTIVE */}

          <div className="att-stat-card">
            <div className="att-stat-label">
              Inactive Academic Years
            </div>

            <div className="att-stat-value">
              {inactiveCount}
            </div>

            <div className="att-stat-icon">
              <Power size={21} />
            </div>
          </div>

        </div>

        {/* ==============================================
            FILTERS
        ============================================== */}

        <div className="att-toolbar">

          <div className="att-search">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search academic year or code..."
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

        {/* ==============================================
            ACADEMIC YEAR TABLE
        ============================================== */}

        <div className="att-card att-table-card">

          <div className="att-table-header">
            <div>
              <h3 className="att-card-title">
                Academic Year Records
              </h3>

              <p className="att-card-description">
                Manage academic year configuration.
              </p>
            </div>

            <span className="att-badge att-badge-primary">
              {filteredYears.length} Records
            </span>
          </div>

          <div className="att-table-container">
            <table className="att-table">

              <thead>
                <tr>
                  <th>Academic Year</th>
                  <th>Start Date</th>
                  <th>End Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {/* LOADING */}

                {loading ? (
                  <tr>
                    <td colSpan="5">
                      <div className="att-empty-state">
                        <p>Loading academic years...</p>
                      </div>
                    </td>
                  </tr>
                ) : filteredYears.length === 0 ? (

                  /* EMPTY STATE */

                  <tr>
                    <td colSpan="5">
                      <div className="att-empty-state">
                        <CalendarDays size={35} />

                        <h3>No academic years found</h3>

                        <p>
                          {search || status !== "all"
                            ? "Try changing your search or filter."
                            : "Add an academic year to get started."}
                        </p>

                        {!search && status === "all" && (
                          <button
                            type="button"
                            className="att-btn att-btn-primary"
                            onClick={handleAdd}
                          >
                            <Plus size={16} />
                            Add Academic Year
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                ) : (

                  /* DATA */

                  filteredYears.map((year) => (
                    <tr
                      key={
                        year.academicYearId ||
                        year.id ||
                        year.code
                      }
                    >
                      <td>
                        <strong>
                          {year.name || "—"}
                        </strong>
                      </td>

                      <td>
                        {year.startDate || "—"}
                      </td>

                      <td>
                        {year.endDate || "—"}
                      </td>

                      {/* STATUS */}

                      <td>
                        <span
                          className={`att-badge ${
                            year.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          }`}
                        >
                          {year.status || "inactive"}
                        </span>
                      </td>

                      {/* ACTIONS */}

                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                          }}
                        >
                          {/* EDIT */}

                          <button
                            type="button"
                            className="att-btn att-btn-secondary"
                            title="Edit academic year"
                            onClick={() => handleEdit(year)}
                            style={{
                              padding: "8px",
                              minWidth: "auto",
                            }}
                          >
                            <Edit size={16} />
                          </button>

                          {/* ACTIVATE / DEACTIVATE */}

                          <button
                            type="button"
                            className="att-btn att-btn-secondary"
                            title={
                              year.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            onClick={() =>
                              handleToggleStatus(year)
                            }
                            style={{
                              padding: "8px",
                              minWidth: "auto",
                            }}
                          >
                            <Power size={16} />
                          </button>

                          {/* DELETE */}

                          <button
                            type="button"
                            className="att-btn att-btn-danger"
                            title="Delete academic year"
                            onClick={() => handleDelete(year)}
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

        {/* ==============================================
            ADD / EDIT MODAL
        ============================================== */}

        {showModal && (
          <div className="modal-overlay">
            <div className="modal-card">

              {/* MODAL HEADER */}

              <div className="modal-header">
                <div>
                  <h2>
                    {editingYear
                      ? "Edit Academic Year"
                      : "Add Academic Year"}
                  </h2>

                  <p>
                    {editingYear
                      ? "Update academic year information."
                      : "Create a new academic year."}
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

                {/* ACADEMIC YEAR */}

                <div className="form-group">
                  <label>Academic Year</label>

                  <input
                    type="text"
                    name="name"
                    placeholder="Example: 2026-2027"
                    value={formData.name}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* CODE */}

                <div className="form-group">
                  <label>Code</label>

                  <input
                    type="text"
                    name="code"
                    placeholder="Example: AY2026"
                    value={formData.code}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                {/* DATES */}

                <div className="form-row">

                  <div className="form-group">
                    <label>Start Date</label>

                    <input
                      type="date"
                      name="startDate"
                      value={formData.startDate}
                      onChange={handleChange}
                      disabled={saving}
                    />
                  </div>

                  <div className="form-group">
                    <label>End Date</label>

                    <input
                      type="date"
                      name="endDate"
                      value={formData.endDate}
                      onChange={handleChange}
                      disabled={saving}
                    />
                  </div>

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

                {/* MODAL ACTIONS */}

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
                      : editingYear
                      ? "Update Academic Year"
                      : "Create Academic Year"}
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

export default AcademicYears;