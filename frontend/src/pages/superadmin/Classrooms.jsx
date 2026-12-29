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
  Users,
  CheckCircle2,
  Ban,
  LayoutGrid,
} from "lucide-react";
import api from "../../services/api";

const emptyForm = {
  name: "",
  code: "",
  roomNumber: "",
  building: "",
  floor: "",
  capacity: 60,
  type: "classroom",
  facilities: "",
};

export default function Classrooms() {
  const [classrooms, setClassrooms] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });

  useEffect(() => {
    fetchClassrooms();
  }, []);

  async function fetchClassrooms(refresh = false) {
    try {
      refresh ? setRefreshing(true) : setLoading(true);
      setError("");

      const response = await api.get("/superadmin/classrooms");
      const data = response.data || {};

      if (!data.success) {
        throw new Error(data.message || "Failed to load classrooms.");
      }

      setClassrooms(
        Array.isArray(data.data)
          ? data.data
          : Array.isArray(data.classrooms)
          ? data.classrooms
          : []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load classrooms."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const filteredClassrooms = useMemo(() => {
    const q = search.trim().toLowerCase();

    return classrooms.filter((c) => {
      const matchesSearch =
        !q ||
        [
          c.name,
          c.code,
          c.roomNumber,
          c.building,
          c.type,
          c.facilities,
          c.classroomId,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(q));

      const matchesStatus =
        !statusFilter ||
        String(c.status || "active").toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [classrooms, search, statusFilter]);

  const totalClassrooms = classrooms.length;

  const activeClassrooms = classrooms.filter(
    (c) => String(c.status || "active").toLowerCase() === "active"
  ).length;

  const inactiveClassrooms = classrooms.filter(
    (c) => String(c.status || "active").toLowerCase() === "inactive"
  ).length;

  const totalCapacity = classrooms.reduce(
    (total, classroom) => total + Number(classroom.capacity || 0),
    0
  );

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function openEdit(c) {
    setEditingId(c.classroomId);

    setForm({
      name: c.name || "",
      code: c.code || "",
      roomNumber: c.roomNumber || "",
      building: c.building || "",
      floor: c.floor ?? "",
      capacity: c.capacity ?? 60,
      type: c.type || "classroom",
      facilities: c.facilities || "",
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function handleChange(e) {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value,
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim() || !form.code.trim() || !form.roomNumber.trim()) {
      setError("Classroom name, code and room number are required.");
      return;
    }

    if (!Number.isFinite(Number(form.capacity)) || Number(form.capacity) <= 0) {
      setError("Capacity must be greater than zero.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      roomNumber: form.roomNumber.trim(),
      building: form.building.trim(),
      floor: form.floor === "" ? null : Number(form.floor),
      capacity: Number(form.capacity),
      type: form.type,
      facilities: form.facilities.trim(),
    };

    try {
      setSaving(true);

      const response = editingId
        ? await api.put(`/superadmin/classrooms/${editingId}`, payload)
        : await api.post("/superadmin/classrooms", payload);

      if (!response.data?.success) {
        setError(response.data?.message || "Failed to save classroom.");
        return;
      }

      setShowModal(false);
      setEditingId(null);
      setForm({ ...emptyForm });

      setSuccess(
        editingId
          ? "Classroom updated successfully."
          : "Classroom created successfully."
      );

      await fetchClassrooms();
    } catch (err) {
      setError(
        err.response?.data?.message || "Unable to save classroom."
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(c) {
    const status =
      String(c.status || "active").toLowerCase() === "active"
        ? "inactive"
        : "active";

    try {
      setError("");

      const response = await api.patch(
        `/superadmin/classrooms/${c.classroomId}/status`,
        { status }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to update status."
        );
      }

      setSuccess(`Classroom ${status} successfully.`);
      await fetchClassrooms();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to update status."
      );
    }
  }

  async function deleteClassroom(id) {
    if (
      !window.confirm(
        "Delete this classroom? A classroom used by a timetable may not be deletable."
      )
    ) {
      return;
    }

    try {
      setError("");

      const response = await api.delete(`/superadmin/classrooms/${id}`);

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Failed to delete classroom."
        );
      }

      setSuccess("Classroom deleted successfully.");
      await fetchClassrooms();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to delete classroom."
      );
    }
  }

  return (
    <div className="att-page classrooms-page">
      <div className="att-container">

        {/* PAGE HEADER */}
        <div className="att-page-header">
          <div>
            <div className="att-eyebrow">ACADEMIC MANAGEMENT</div>

            <h1 className="att-page-title">Classrooms</h1>

            <p className="att-page-description">
              Manage classrooms, laboratories, lecture halls and teaching spaces.
            </p>
          </div>

          <div className="classrooms-header-actions">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={() => fetchClassrooms(true)}
              disabled={refreshing || loading}
            >
              <RefreshCw size={17} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreate}
            >
              <Plus size={17} />
              Add Classroom
            </button>
          </div>
        </div>

        {/* ALERTS */}
        {error && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && !showModal && (
          <div className="att-alert att-alert-success">
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* STATISTICS */}
        <div className="att-stats-grid classrooms-stats-grid">

          <div className="att-stat-card">
            <div className="classrooms-stat-icon classrooms-stat-total">
              <Building2 size={21} />
            </div>

            <div className="classrooms-stat-content">
              <span className="classrooms-stat-label">Total Classrooms</span>
              <h3>{totalClassrooms}</h3>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="classrooms-stat-icon classrooms-stat-active">
              <CheckCircle2 size={21} />
            </div>

            <div className="classrooms-stat-content">
              <span className="classrooms-stat-label">Active</span>
              <h3>{activeClassrooms}</h3>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="classrooms-stat-icon classrooms-stat-inactive">
              <Ban size={21} />
            </div>

            <div className="classrooms-stat-content">
              <span className="classrooms-stat-label">Inactive</span>
              <h3>{inactiveClassrooms}</h3>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="classrooms-stat-icon classrooms-stat-capacity">
              <Users size={21} />
            </div>

            <div className="classrooms-stat-content">
              <span className="classrooms-stat-label">Total Capacity</span>
              <h3>{totalCapacity}</h3>
            </div>
          </div>

        </div>

        {/* SEARCH AND FILTER */}
        <div className="att-card classrooms-filter-card">
          <div className="classrooms-filter-row">

            <div className="classrooms-search-wrapper">
              <Search size={18} />

              <input
                className="att-search classrooms-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search classrooms, codes, rooms, buildings..."
              />
            </div>

            <select
              className="att-select classrooms-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

          </div>
        </div>

        {/* CLASSROOM TABLE */}
        <div className="att-card classrooms-table-card">

          <div className="classrooms-table-header">
            <div>
              <h2 className="att-card-title">
                <LayoutGrid size={20} />
                Classroom List
              </h2>

              <p className="att-card-description">
                Showing {filteredClassrooms.length} classroom
                {filteredClassrooms.length !== 1 ? "s" : ""}
              </p>
            </div>
          </div>

          <div className="att-table-container">

            {loading ? (
              <div className="classrooms-loading">
                <RefreshCw size={22} className="classrooms-spinner" />
                <span>Loading classrooms...</span>
              </div>
            ) : filteredClassrooms.length === 0 ? (
              <div className="classrooms-empty-state">
                <div className="classrooms-empty-icon">
                  <Building2 size={34} />
                </div>

                <h3>No classrooms found</h3>

                <p>
                  Add a classroom or adjust your search and filters.
                </p>

                {!search && !statusFilter && (
                  <button
                    type="button"
                    className="att-btn att-btn-primary"
                    onClick={openCreate}
                  >
                    <Plus size={17} />
                    Add Your First Classroom
                  </button>
                )}
              </div>
            ) : (
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Classroom</th>
                    <th>Room</th>
                    <th>Building</th>
                    <th>Floor</th>
                    <th>Type</th>
                    <th>Capacity</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredClassrooms.map((c) => {
                    const active =
                      String(c.status || "active").toLowerCase() === "active";

                    return (
                      <tr key={c.classroomId}>
                        <td>
                          <div className="classrooms-name-cell">
                            <div className="classrooms-name-icon">
                              <Building2 size={17} />
                            </div>

                            <strong>{c.name || "—"}</strong>
                          </div>
                        </td>

                        <td>{c.roomNumber || "—"}</td>

                        <td>{c.building || "—"}</td>

                        <td>{c.floor ?? "—"}</td>

                        <td>
                          <span className="classrooms-type">
                            {String(c.type || "classroom")
                              .replace(/_/g, " ")
                              .replace(/\b\w/g, (char) => char.toUpperCase())}
                          </span>
                        </td>

                        <td>
                          <span className="classrooms-capacity">
                            <Users size={15} />
                            {c.capacity ?? "—"}
                          </span>
                        </td>

                        <td>
                          <button
                            type="button"
                            className={`att-badge classrooms-status-badge ${
                              active
                                ? "att-badge-success classrooms-active"
                                : "att-badge-danger classrooms-inactive"
                            }`}
                            onClick={() => toggleStatus(c)}
                            title="Click to change status"
                          >
                            {active ? "Active" : "Inactive"}
                          </button>
                        </td>

                        <td>
                          <div className="classrooms-actions">
                            <button
                              type="button"
                              className="classrooms-action-btn"
                              title="Edit Classroom"
                              onClick={() => openEdit(c)}
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              type="button"
                              className="classrooms-action-btn classrooms-delete-btn"
                              title="Delete Classroom"
                              onClick={() => deleteClassroom(c.classroomId)}
                            >
                              <Trash2 size={16} />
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

        {/* ADD / EDIT MODAL */}
        {showModal && (
          <div
            className="students-modal-overlay classrooms-modal-overlay"
            onClick={() => !saving && setShowModal(false)}
          >
            <div
              className="students-modal classrooms-modal"
              onClick={(e) => e.stopPropagation()}
            >

              {/* MODAL HEADER */}
              <div className="students-modal-header">
                <div className="students-modal-heading">
                  <div className="students-modal-heading-icon">
                    <Building2 size={21} />
                  </div>

                  <div>
                    <h2>
                      {editingId ? "Edit Classroom" : "Add Classroom"}
                    </h2>

                    <p>
                      {editingId
                        ? "Update classroom information."
                        : "Add a new classroom or teaching space."}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  className="students-modal-close"
                  onClick={() => !saving && setShowModal(false)}
                  disabled={saving}
                >
                  <X size={20} />
                </button>
              </div>

              {/* MODAL FORM */}
              <form className="students-form classrooms-form" onSubmit={handleSubmit}>

                {error && (
                  <div className="att-alert att-alert-danger">
                    <AlertCircle size={17} />
                    <span>{error}</span>
                  </div>
                )}

                <div className="students-form-section">
                  <h3>Basic Information</h3>

                  <div className="att-form-grid">

                    <div className="att-form-group">
                      <label className="att-label">
                        Classroom Name <span>*</span>
                      </label>

                      <input
                        className="att-input"
                        name="name"
                        value={form.name}
                        onChange={handleChange}
                        required
                        placeholder="e.g. Computer Lab 1"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">
                        Classroom Code <span>*</span>
                      </label>

                      <input
                        className="att-input"
                        name="code"
                        value={form.code}
                        onChange={handleChange}
                        required
                        placeholder="e.g. CL-101"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">
                        Room Number <span>*</span>
                      </label>

                      <input
                        className="att-input"
                        name="roomNumber"
                        value={form.roomNumber}
                        onChange={handleChange}
                        required
                        placeholder="e.g. 101"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Building</label>

                      <input
                        className="att-input"
                        name="building"
                        value={form.building}
                        onChange={handleChange}
                        placeholder="e.g. Main Block"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Floor</label>

                      <input
                        className="att-input"
                        type="number"
                        name="floor"
                        min="0"
                        value={form.floor}
                        onChange={handleChange}
                        placeholder="e.g. 1"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Classroom Type</label>

                      <select
                        className="att-select"
                        name="type"
                        value={form.type}
                        onChange={handleChange}
                      >
                        <option value="classroom">Classroom</option>
                        <option value="laboratory">Laboratory</option>
                        <option value="seminar_hall">Seminar Hall</option>
                        <option value="lecture_hall">Lecture Hall</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">
                        Capacity <span>*</span>
                      </label>

                      <input
                        className="att-input"
                        type="number"
                        name="capacity"
                        min="1"
                        value={form.capacity}
                        onChange={handleChange}
                        required
                        placeholder="60"
                      />
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Facilities</label>

                      <input
                        className="att-input"
                        name="facilities"
                        value={form.facilities}
                        onChange={handleChange}
                        placeholder="Projector, Computers, AC"
                      />
                    </div>

                  </div>
                </div>

                {/* MODAL FOOTER */}
                <div className="students-modal-footer">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() => !saving && setShowModal(false)}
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
                      : editingId
                      ? "Update Classroom"
                      : "Create Classroom"}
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