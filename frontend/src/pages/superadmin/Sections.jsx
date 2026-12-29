import { useEffect, useMemo, useState } from "react";
import {
  Layers,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  CalendarDays,
  Users,
} from "lucide-react";
import api from "../../services/api";

const emptyForm = {
  name: "",
  academicYearId: "",
  capacity: 60,
};

function Sections() {
  const [sections, setSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({ ...emptyForm });

  // =========================================================
  // LOAD INITIAL DATA
  // =========================================================

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      setError("");

      const results = await Promise.all([
        api.get("/superadmin/sections"),
        api.get("/superadmin/academic-years"),
      ]);

      const [
        sectionsResponse,
        academicYearsResponse,
      ] = results;

      setSections(
        sectionsResponse.data.success &&
          Array.isArray(sectionsResponse.data.data)
          ? sectionsResponse.data.data
          : []
      );

      setAcademicYears(
        academicYearsResponse.data.success &&
          Array.isArray(academicYearsResponse.data.data)
          ? academicYearsResponse.data.data
          : []
      );

    } catch (err) {
      console.error("Sections loading error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load sections and academic data."
      );
    } finally {
      setLoading(false);
    }
  };

  // =========================================================
  // DISPLAY HELPERS
  // =========================================================

  const getAcademicYearName = (section) => {
    if (section.academicYearName) {
      return section.academicYearName;
    }

    const year = academicYears.find(
      (item) =>
        String(item.academicYearId) ===
        String(section.academicYearId)
    );

    return (
      year?.name ||
      year?.year ||
      (year
        ? `${year.startYear || ""}-${year.endYear || ""}`
        : "—")
    );
  };



  // =========================================================
  // COMMON SECTIONS
  // A section is shared across all semesters (1-8), so legacy
  // records that differ only by semester are displayed once.
  // =========================================================

  const commonSections = useMemo(() => {
    const seen = new Set();

    return sections.filter((section) => {
      const key = [
        String(section.academicYearId || "no-year").trim(),
        String(section.name || "").trim().toLowerCase(),
      ].join("::");

      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [sections]);

  // =========================================================
  // FILTER
  // =========================================================

  const filteredSections = useMemo(() => {
    const text = search.trim().toLowerCase();

    return commonSections.filter((section) => {
      const matchesSearch =
        !text ||
        String(section.name || "").toLowerCase().includes(text) ||
        getAcademicYearName(section).toLowerCase().includes(text);

      const matchesStatus =
        !statusFilter ||
        String(section.status || "active").toLowerCase() ===
          statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [commonSections, search, statusFilter, academicYears]);

  // =========================================================
  // STATISTICS
  // =========================================================

  const totalSections = commonSections.length;

  const activeSections = commonSections.filter(
    (section) => section.status === "active"
  ).length;

  const inactiveSections = commonSections.filter(
    (section) => section.status !== "active"
  ).length;

  const totalCapacity = commonSections.reduce(
    (total, section) =>
      total + Number(section.capacity || 0),
    0
  );

  // =========================================================
  // CREATE / EDIT
  // =========================================================

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  const openEditModal = (section) => {
    setEditingId(section.sectionId);

    setForm({
      name: section.name || "",
      academicYearId: section.academicYearId || "",
      capacity: section.capacity ?? 60,
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  };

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

    setForm((previous) => {
      const updated = {
        ...previous,
        [name]: value,
      };


      return updated;
    });
  };

  // =========================================================
  // SAVE
  // =========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Section name is required.");
      return;
    }

    if (!form.academicYearId) {
      setError("Academic year is required.");
      return;
    }


    if (Number(form.capacity) <= 0) {
      setError("Capacity must be greater than zero.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),
        academicYearId: form.academicYearId,
        capacity: Number(form.capacity),
      };

      const response = editingId
        ? await api.put(
            `/superadmin/sections/${editingId}`,
            payload
          )
        : await api.post("/superadmin/sections", payload);

      if (!response.data.success) {
        setError(
          response.data.message || "Failed to save section."
        );
        return;
      }

      setShowModal(false);
      setEditingId(null);
      setForm({ ...emptyForm });

      setSuccess(
        editingId
          ? "Section updated successfully."
          : "Section created successfully."
      );

      await fetchInitialData();
    } catch (err) {
      console.error("Save section error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to save section."
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // STATUS
  // =========================================================

  const handleStatusToggle = async (section) => {
    const newStatus =
      section.status === "active" ? "inactive" : "active";

    try {
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/superadmin/sections/${section.sectionId}/status`,
        { status: newStatus }
      );

      if (!response.data.success) {
        setError(
          response.data.message ||
            "Failed to update section status."
        );
        return;
      }

      setSuccess(`Section ${newStatus} successfully.`);
      await fetchInitialData();
    } catch (err) {
      console.error("Section status error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to update section status."
      );
    }
  };

  // =========================================================
  // DELETE
  // =========================================================

  const handleDelete = async (sectionId) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this section?"
      )
    ) {
      return;
    }

    try {
      setError("");
      setSuccess("");

      const response = await api.delete(
        `/superadmin/sections/${sectionId}`
      );

      if (!response.data.success) {
        setError(
          response.data.message ||
            "Failed to delete section."
        );
        return;
      }

      setSuccess("Section deleted successfully.");
      await fetchInitialData();
    } catch (err) {
      console.error("Delete section error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to delete section."
      );
    }
  };

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="att-page">
      <div className="att-container">

        {/* HEADER */}
        <div className="att-page-header sections-header">
          <div>
            <span className="att-eyebrow">
              ACADEMIC MANAGEMENT
            </span>

            <h1 className="att-page-title">
              Sections
            </h1>

            <p className="att-page-description">
              Manage common class sections shared by all semesters (Semester 1 to Semester 8) and departments.
            </p>
          </div>

          <div className="att-header-actions">
            <button
              className="att-btn att-btn-secondary"
              type="button"
              onClick={fetchInitialData}
              disabled={loading}
            >
              <RefreshCw
                size={17}
                className={loading ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              className="att-btn att-btn-primary"
              type="button"
              onClick={openCreateModal}
            >
              <Plus size={17} />
              Add Section
            </button>
          </div>
        </div>

        {/* STATS */}
        <div className="att-stats-grid sections-stats-grid">
          <div className="att-stat-card">
            <div className="att-stat-label">Total Sections</div>
            <div className="att-stat-value">{totalSections}</div>
            <div className="att-stat-icon">
              <Layers size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Active Sections</div>
            <div className="att-stat-value">{activeSections}</div>
            <div className="att-stat-icon">
              <GraduationCap size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Inactive Sections</div>
            <div className="att-stat-value">{inactiveSections}</div>
            <div className="att-stat-icon">
              <Layers size={20} />
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-label">Total Capacity</div>
            <div className="att-stat-value">{totalCapacity}</div>
            <div className="att-stat-icon">
              <Users size={20} />
            </div>
          </div>
        </div>

        {/* ALERTS */}
        {error && !showModal && (
          <div className="att-alert att-alert-error sections-alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && !showModal && (
          <div className="att-alert att-alert-success sections-alert">
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* SECTION DIRECTORY */}
        <div className="att-table-card sections-table-card">

          <div className="att-table-header sections-toolbar">
            <div>
              <h2 className="att-card-title">
                Section Directory
              </h2>

              <p className="att-card-description">
                {filteredSections.length} sections found
              </p>
            </div>

            <div className="sections-toolbar-controls">
              <div className="sections-search-wrapper">
                <Search size={17} />

                <input
                  className="att-search"
                  type="text"
                  placeholder="Search section or academic year..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />

                {search && (
                  <button
                    className="sections-clear-search"
                    type="button"
                    onClick={() => setSearch("")}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              <select
                className="att-select sections-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* WHITE TABLE */}
          <div className="att-table-container">
            <table className="att-table sections-table">
              <thead>
                <tr>
                  <th>SECTION</th>
                  <th>ACADEMIC YEAR</th>
                  <th>CAPACITY</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="5" className="sections-empty-state">
                      <RefreshCw className="animate-spin" size={20} />
                      <span>Loading sections...</span>
                    </td>
                  </tr>
                ) : filteredSections.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="sections-empty-state">
                      <Layers size={32} />
                      <strong>No sections found</strong>
                      <span>
                        {search || statusFilter
                          ? "Try changing your search or filters."
                          : "Create your first section to get started."}
                      </span>
                    </td>
                  </tr>
                ) : (
                  filteredSections.map((section) => (
                    <tr key={section.sectionId}>
                      <td>
                        <div className="sections-name-cell">
                          <div className="sections-icon">
                            <Layers size={18} />
                          </div>

                          <div className="sections-name-info">
                            <strong>{section.name}</strong>
                            <span>Class Section</span>
                          </div>
                        </div>
                      </td>

                      <td>{getAcademicYearName(section)}</td>

                      <td>
                        <span className="sections-capacity">
                          <Users size={14} />
                          {section.capacity ?? "—"}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`att-badge sections-status-badge ${
                            section.status === "active"
                              ? "att-badge-success"
                              : "att-badge-inactive"
                          }`}
                          onClick={() => handleStatusToggle(section)}
                        >
                          {section.status === "active"
                            ? "Active"
                            : "Inactive"}
                        </button>
                      </td>

                      <td>
                        <div className="sections-action-buttons">
                          <button
                            type="button"
                            className="sections-icon-button"
                            title="Edit Section"
                            onClick={() => openEditModal(section)}
                          >
                            <Pencil size={16} />
                          </button>

                          <button
                            type="button"
                            className="sections-icon-button sections-delete-button"
                            title="Delete Section"
                            onClick={() => handleDelete(section.sectionId)}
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

          {!loading && (
            <div className="sections-table-footer">
              Showing {filteredSections.length} of {commonSections.length} sections
            </div>
          )}
        </div>
      </div>

      {/* =====================================================
          ADD / EDIT MODAL
      ===================================================== */}

      {showModal && (
        <div
          className="students-modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              closeModal();
            }
          }}
        >
          <div
            className="students-modal sections-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* MODAL HEADER */}
            <div className="students-modal-header">
              <div className="students-modal-heading-icon">
                <Layers size={22} />
              </div>

              <div>
                <h2 className="students-modal-heading">
                  {editingId ? "Edit Section" : "Add New Section"}
                </h2>

                <p>Create a common section that remains the same across Semesters 1 to 8.</p>
              </div>

              <button
                type="button"
                className="students-modal-close"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            <form className="students-form" onSubmit={handleSubmit}>
              <div className="students-form-section">
                <h3>Section Information</h3>

                <div className="att-form-grid">
                  {/* NAME */}
                  <div className="att-form-group">
                    <label className="att-label">Section Name *</label>
                    <input
                      className="att-input"
                      type="text"
                      name="name"
                      placeholder="e.g. Section A"
                      value={form.name}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* ACADEMIC YEAR */}
                  <div className="att-form-group">
                    <label className="att-label">Academic Year *</label>
                    <select
                      className="att-select"
                      name="academicYearId"
                      value={form.academicYearId}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    >
                      <option value="">
                        {academicYears.length === 0
                          ? "No academic years available"
                          : "Select Academic Year"}
                      </option>

                      {academicYears
                        .filter(
                          (year) =>
                            year.status === "active" ||
                            !year.status
                        )
                        .map((year) => (
                          <option
                            key={year.academicYearId}
                            value={year.academicYearId}
                          >
                            {year.name ||
                              year.year ||
                              `${year.startYear || ""}-${year.endYear || ""}`}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* CAPACITY */}
                  <div className="att-form-group">
                    <label className="att-label">
                      Student Capacity *
                    </label>
                    <input
                      className="att-input"
                      type="number"
                      name="capacity"
                      min="1"
                      value={form.capacity}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* MODAL ERROR */}
              {error && (
                <div className="att-alert att-alert-error">
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              )}

              {/* MODAL ACTIONS */}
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
                  disabled={
                    saving ||
                    academicYears.length === 0
                  }
                >
                  {saving ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : editingId ? (
                    "Update Section"
                  ) : (
                    "Create Section"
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

export default Sections;