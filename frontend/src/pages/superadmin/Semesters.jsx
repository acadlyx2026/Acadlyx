import { useEffect, useState } from "react";
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Power,
  X,
  GraduationCap,
  CalendarDays,
  RefreshCw,
  AlertCircle,
} from "lucide-react";
import api from "../../services/api";

function Semesters() {
  const [semesters, setSemesters] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  const [loading, setLoading] = useState(true);
  const [loadingAcademicYears, setLoadingAcademicYears] = useState(true);

  const [error, setError] = useState("");
  const [academicYearError, setAcademicYearError] = useState("");

  const [search, setSearch] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingSemester, setEditingSemester] = useState(null);

  const [form, setForm] = useState({
    name: "",
    number: 1,
    academicYearId: "",
    status: "active",
  });

  const [saving, setSaving] = useState(false);

  // ============================================================
  // LOAD SEMESTERS
  // ============================================================

  const loadSemesters = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/superadmin/semesters");

      if (response.data?.success) {
        setSemesters(response.data.data || []);
      } else {
        setError(response.data?.message || "Unable to load semesters.");
      }
    } catch (err) {
      console.error("LOAD SEMESTERS ERROR:", err);

      setError(err.response?.data?.message || "Failed to load semesters.");
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // LOAD ACADEMIC YEARS
  // ============================================================

  const loadAcademicYears = async () => {
    try {
      setLoadingAcademicYears(true);
      setAcademicYearError("");

      const response = await api.get("/superadmin/academic-years");

      if (response.data?.success) {
        const years = Array.isArray(response.data.data)
          ? response.data.data
          : [];

        // Only active academic years should be selectable
        const activeYears = years.filter((year) => year.status === "active");

        setAcademicYears(activeYears);

        if (activeYears.length === 0) {
          setAcademicYearError(
            "No active academic years found. Please create an academic year first.",
          );
        }
      } else {
        setAcademicYears([]);

        setAcademicYearError(
          response.data?.message || "Unable to load academic years.",
        );
      }
    } catch (err) {
      console.error("LOAD ACADEMIC YEARS ERROR:", err);

      setAcademicYears([]);

      setAcademicYearError(
        err.response?.data?.message || "Failed to load academic years.",
      );
    } finally {
      setLoadingAcademicYears(false);
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    loadSemesters();
    loadAcademicYears();
  }, []);

  // ============================================================
  // OPEN CREATE MODAL
  // ============================================================

  const openCreateModal = async () => {
    setEditingSemester(null);

    setForm({
      name: "",
      number: 1,
      academicYearId: "",
      status: "active",
    });

    setAcademicYearError("");

    await loadAcademicYears();

    setShowModal(true);
  };

  // ============================================================
  // OPEN EDIT MODAL
  // ============================================================

  const openEditModal = async (semester) => {
    setEditingSemester(semester);

    await loadAcademicYears();

    setForm({
      name: semester.name || "",
      number: semester.number || 1,
      academicYearId: semester.academicYearId || "",
      status: semester.status || "active",
    });

    setShowModal(true);
  };

  // ============================================================
  // CLOSE MODAL
  // ============================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingSemester(null);

    setForm({
      name: "",
      number: 1,
      academicYearId: "",
      status: "active",
    });
  };

  // ============================================================
  // FORM CHANGE
  // ============================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: name === "number" ? Number(value) : value,
    }));
  };

  // ============================================================
  // CREATE / UPDATE
  // ============================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.name.trim()) {
      alert("Semester name is required.");
      return;
    }

    if (!form.number || form.number <= 0) {
      alert("Semester number must be greater than zero.");
      return;
    }

    if (!form.academicYearId) {
      alert("Please select an academic year.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        name: form.name.trim(),
        number: Number(form.number),
        academicYearId: form.academicYearId,
        status: form.status,
      };

      let response;

      if (editingSemester) {
        response = await api.put(
          `/superadmin/semesters/${editingSemester.semesterId}`,
          payload,
        );
      } else {
        response = await api.post("/superadmin/semesters", payload);
      }

      if (!response.data?.success) {
        alert(response.data?.message || "Unable to save semester.");
        return;
      }

      closeModal();
      await loadSemesters();
    } catch (err) {
      console.error("SAVE SEMESTER ERROR:", err);

      alert(err.response?.data?.message || "Failed to save semester.");
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // CHANGE STATUS
  // ============================================================

  const handleStatusChange = async (semester) => {
    const newStatus = semester.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        newStatus === "active" ? "activate" : "deactivate"
      } this semester?`,
    );

    if (!confirmed) return;

    try {
      const response = await api.patch(
        `/superadmin/semesters/${semester.semesterId}/status`,
        {
          status: newStatus,
        },
      );

      if (!response.data?.success) {
        alert(response.data?.message || "Failed to update status.");
        return;
      }

      await loadSemesters();
    } catch (err) {
      console.error("STATUS UPDATE ERROR:", err);

      alert(err.response?.data?.message || "Failed to update semester status.");
    }
  };

  // ============================================================
  // DELETE
  // ============================================================

  const handleDelete = async (semester) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${semester.name}"?`,
    );

    if (!confirmed) return;

    try {
      const response = await api.delete(
        `/superadmin/semesters/${semester.semesterId}`,
      );

      if (!response.data?.success) {
        alert(response.data?.message || "Failed to delete semester.");
        return;
      }

      await loadSemesters();
    } catch (err) {
      console.error("DELETE SEMESTER ERROR:", err);

      alert(err.response?.data?.message || "Failed to delete semester.");
    }
  };

  // ============================================================
  // SEARCH
  // ============================================================

  const filteredSemesters = [...semesters]
    .filter((semester) => {
      const searchText = search.trim().toLowerCase();

      if (!searchText) return true;

      const academicYear = academicYears.find(
        (year) => year.academicYearId === semester.academicYearId,
      );

      return (
        semester.name?.toLowerCase().includes(searchText) ||
        String(semester.number).includes(searchText) ||
        academicYear?.name?.toLowerCase().includes(searchText)
      );
    })
    .sort((a, b) => {
      // Sort numerically: Semester 1, Semester 2, ... Semester 10.
      const numberA = Number(a.number) || 0;
      const numberB = Number(b.number) || 0;

      if (numberA !== numberB) return numberA - numberB;

      // If semester numbers are equal, keep academic years chronological.
      const yearA =
        academicYears.find((year) => year.academicYearId === a.academicYearId)
          ?.name || "";
      const yearB =
        academicYears.find((year) => year.academicYearId === b.academicYearId)
          ?.name || "";

      return yearA.localeCompare(yearB, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });

  // ============================================================
  // ACADEMIC YEAR NAME
  // ============================================================

  const getAcademicYearName = (id) => {
    const year = academicYears.find((item) => item.academicYearId === id);

    return year?.name || "—";
  };

  // ============================================================
  // STATISTICS
  // ============================================================

  const totalSemesters = semesters.length;

  const activeSemesters = semesters.filter(
    (semester) => semester.status === "active",
  ).length;

  const inactiveSemesters = semesters.filter(
    (semester) => semester.status === "inactive",
  ).length;

  // ============================================================
  // RENDER
  // ============================================================

  return (
    <div className="att-page">
      <div className="att-container">
        {/* PAGE HEADER */}
        <div className="att-page-header">
          <div>
            <span className="att-eyebrow">ACADEMIC MANAGEMENT</span>

            <h1 className="att-page-title">Semesters</h1>

            <p className="att-page-description">
              Manage academic semesters and their academic year mapping.
            </p>
          </div>

          <div className="att-toolbar">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={loadSemesters}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} />
              Add Semester
            </button>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* STATISTICS */}
        <div className="att-stats-grid">
          {/* TOTAL */}
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Total Semesters</span>

              <h3 className="att-stat-value">{totalSemesters}</h3>
            </div>

            <div className="att-stat-icon">
              <GraduationCap size={22} />
            </div>
          </div>

          {/* ACTIVE */}
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Active Semesters</span>

              <h3 className="att-stat-value">{activeSemesters}</h3>
            </div>

            <div className="att-stat-icon">
              <CalendarDays size={22} />
            </div>
          </div>

          {/* INACTIVE */}
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Inactive Semesters</span>

              <h3 className="att-stat-value">{inactiveSemesters}</h3>
            </div>

            <div className="att-stat-icon">
              <CalendarDays size={22} />
            </div>
          </div>

          {/* ACADEMIC YEARS */}
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Active Academic Years</span>

              <h3 className="att-stat-value">{academicYears.length}</h3>
            </div>

            <div className="att-stat-icon">
              <GraduationCap size={22} />
            </div>
          </div>
        </div>

        {/* SEARCH */}
        <div className="att-card">
          <div className="att-toolbar">
            <div className="att-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search semester or academic year..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* SEMESTER TABLE */}
        <div className="att-table-card">
          <div className="att-table-header">
            <div>
              <h2 className="att-card-title">
                <GraduationCap size={19} />
                Semester List
              </h2>

              <p className="att-card-description">
                {filteredSemesters.length} semester
                {filteredSemesters.length !== 1 ? "s" : ""} found
              </p>
            </div>
          </div>

          <div className="att-table-container">
            {loading ? (
              <div className="att-empty-state">
                <RefreshCw size={28} />
                <p>Loading semesters...</p>
              </div>
            ) : filteredSemesters.length === 0 ? (
              <div className="att-empty-state">
                <GraduationCap size={40} />

                <h3>No semesters found</h3>

                <p>Create your first semester to get started.</p>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  Add Semester
                </button>
              </div>
            ) : (
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Semester</th>
                    <th>Number</th>
                    <th>Academic Year</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSemesters.map((semester) => (
                    <tr key={semester.semesterId}>
                      <td>
                        <strong>{semester.name}</strong>
                      </td>

                      <td>Semester {semester.number}</td>

                      <td>{getAcademicYearName(semester.academicYearId)}</td>

                      <td>
                        <span
                          className={`att-badge ${
                            semester.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          }`}
                        >
                          {semester.status}
                        </span>
                      </td>

                      <td>
                        <div
                          className="att-table-actions"
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-start",
                            gap: "8px",
                            minWidth: "132px",
                            whiteSpace: "nowrap",
                          }}
                        >
                          <button
                            type="button"
                            title="Edit Semester"
                            aria-label="Edit Semester"
                            onClick={() => openEditModal(semester)}
                            disabled={saving}
                            style={{
                              width: "42px",
                              height: "42px",
                              minWidth: "42px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: 0,
                              border: "1px solid #dbe3ef",
                              borderRadius: "10px",
                              background: "#ffffff",
                              color: "#334155",
                              cursor: "pointer",
                            }}
                          >
                            <Edit size={18} color="#334155" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            title={
                              semester.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            aria-label={
                              semester.status === "active"
                                ? "Deactivate Semester"
                                : "Activate Semester"
                            }
                            onClick={() => handleStatusChange(semester)}
                            style={{
                              width: "42px",
                              height: "42px",
                              minWidth: "42px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: 0,
                              border: "1px solid #dbe3ef",
                              borderRadius: "10px",
                              background: "#ffffff",
                              color:
                                semester.status === "active"
                                  ? "#d97706"
                                  : "#059669",
                              cursor: "pointer",
                            }}
                          >
                            <Power
                              size={18}
                              color={
                                semester.status === "active"
                                  ? "#d97706"
                                  : "#059669"
                              }
                              strokeWidth={2}
                            />
                          </button>

                          <button
                            type="button"
                            title="Delete Semester"
                            aria-label="Delete Semester"
                            onClick={() => handleDelete(semester)}
                            style={{
                              width: "42px",
                              height: "42px",
                              minWidth: "42px",
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              padding: 0,
                              border: "1px solid #fecaca",
                              borderRadius: "10px",
                              background: "#fff7f7",
                              color: "#dc2626",
                              cursor: "pointer",
                            }}
                          >
                            <Trash2 size={18} color="#dc2626" strokeWidth={2} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* ============================================================
          CREATE / EDIT MODAL
      ============================================================ */}

      {showModal && (
        <div
          className="att-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) {
              closeModal();
            }
          }}
        >
          <div className="att-modal">
            {/* MODAL HEADER */}
            <div className="att-modal-header">
              <div>
                <span className="att-eyebrow">ACADEMIC MANAGEMENT</span>

                <h2>{editingSemester ? "Edit Semester" : "Add Semester"}</h2>

                <p>Configure the semester details and academic year.</p>
              </div>

              <button
                type="button"
                className="att-btn att-btn-secondary att-icon-btn"
                onClick={closeModal}
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            {/* FORM */}
            <form className="att-form" onSubmit={handleSubmit}>
              {/* SEMESTER DETAILS */}
              <div className="att-form-grid">
                {/* SEMESTER NAME */}
                <div className="att-form-group">
                  <label className="att-label">Semester Name</label>

                  <input
                    className="att-input"
                    type="text"
                    name="name"
                    placeholder="e.g. Semester 1"
                    value={form.name}
                    onChange={handleChange}
                    disabled={saving}
                    required
                  />
                </div>

                {/* SEMESTER NUMBER */}
                <div className="att-form-group">
                  <label className="att-label">Semester Number</label>

                  <input
                    className="att-input"
                    type="number"
                    name="number"
                    min="1"
                    placeholder="e.g. 1"
                    value={form.number}
                    onChange={handleChange}
                    disabled={saving}
                    required
                  />
                </div>

                {/* ACADEMIC YEAR */}
                <div className="att-form-group">
                  <label className="att-label">Academic Year</label>

                  <select
                    className="att-select"
                    name="academicYearId"
                    value={form.academicYearId}
                    onChange={handleChange}
                    disabled={saving || loadingAcademicYears}
                    required
                  >
                    <option value="">
                      {loadingAcademicYears
                        ? "Loading academic years..."
                        : "Select Academic Year"}
                    </option>

                    {academicYears.map((year) => (
                      <option
                        key={year.academicYearId}
                        value={year.academicYearId}
                      >
                        {year.name}
                      </option>
                    ))}
                  </select>

                  {/* ACADEMIC YEAR ERROR */}
                  {academicYearError && (
                    <div className="att-alert att-alert-danger">
                      <AlertCircle size={16} />
                      <span>{academicYearError}</span>
                    </div>
                  )}

                  {!loadingAcademicYears && academicYears.length === 0 && (
                    <p className="att-field-hint">
                      No active academic years available. Please create an
                      active academic year first.
                    </p>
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
                    disabled={saving}
                  >
                    <option value="active">Active</option>

                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              {/* MODAL ACTIONS */}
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
                  disabled={
                    saving || loadingAcademicYears || academicYears.length === 0
                  }
                >
                  {saving
                    ? "Saving..."
                    : editingSemester
                      ? "Update Semester"
                      : "Create Semester"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Semesters;
