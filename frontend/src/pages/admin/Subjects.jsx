import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Search,
  RefreshCw,
  X,
  AlertCircle,
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle,
} from "lucide-react";
import api from "../../services/api";
import defaultSubjects from "../../data/defaultSubjects";

const emptyForm = {
  code: "",
  name: "",
  departmentId: "",
  semesterId: "",
  academicYearId: "",
  credits: 4,
  type: "theory",
  status: "active",
};

function Subjects() {
  const [subjects, setSubjects] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [semesters, setSemesters] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState(emptyForm);

  const [showDefaultSubjects, setShowDefaultSubjects] = useState(false);
  const [defaultBranch, setDefaultBranch] = useState("CSE");
  const [defaultSemester, setDefaultSemester] = useState("1");
  const [selectedDefaultSubjects, setSelectedDefaultSubjects] = useState([]);
  const [defaultDepartmentId, setDefaultDepartmentId] = useState("");
  const [defaultAcademicYearId, setDefaultAcademicYearId] = useState("");
  const [defaultSemesterId, setDefaultSemesterId] = useState("");
  const [addingDefaultSubjects, setAddingDefaultSubjects] = useState(false);

  // Bulk import states
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkDepartmentId, setBulkDepartmentId] = useState("");
  const [bulkAcademicYearId, setBulkAcademicYearId] = useState("");
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkPreview, setBulkPreview] = useState(null);
  const [bulkPreviewLoading, setBulkPreviewLoading] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [bulkSuccess, setBulkSuccess] = useState("");

  useEffect(() => {
    loadPageData();
  }, []);

  // ============================================================
  // LOAD PAGE DATA
  // ============================================================

  const loadPageData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        subjectsResponse,
        departmentsResponse,
        semestersResponse,
        academicYearsResponse,
      ] = await Promise.all([
        api.get("/superadmin/subjects"),
        api.get("/superadmin/departments"),
        api.get("/superadmin/semesters"),
        api.get("/superadmin/academic-years"),
      ]);

      const subjectData = subjectsResponse.data;
      const departmentData = departmentsResponse.data;
      const semesterData = semestersResponse.data;
      const academicYearData = academicYearsResponse.data;

      if (!subjectData.success)
        throw new Error(subjectData.message || "Failed to load subjects.");

      if (!departmentData.success)
        throw new Error(
          departmentData.message || "Failed to load departments.",
        );

      if (!semesterData.success)
        throw new Error(semesterData.message || "Failed to load semesters.");

      if (!academicYearData.success)
        throw new Error(
          academicYearData.message || "Failed to load academic years.",
        );

      setSubjects(Array.isArray(subjectData.data) ? subjectData.data : []);
      setDepartments(
        Array.isArray(departmentData.data) ? departmentData.data : [],
      );
      setSemesters(Array.isArray(semesterData.data) ? semesterData.data : []);
      setAcademicYears(
        Array.isArray(academicYearData.data) ? academicYearData.data : [],
      );
    } catch (err) {
      console.error("Subjects loading error:", err.response?.data || err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load subjects and academic data.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================================================
  // FILTERED SEMESTERS
  // ============================================================

  const availableSemesters = useMemo(() => {
    if (!form.academicYearId) return semesters;

    return semesters.filter(
      (semester) =>
        String(semester.academicYearId) === String(form.academicYearId),
    );
  }, [semesters, form.academicYearId]);

  // ============================================================
  // FILTER SUBJECTS
  // ============================================================

  const filteredSubjects = useMemo(() => {
    const query = search.trim().toLowerCase();

    return subjects.filter((subject) => {
      const department = departments.find(
        (item) => item.departmentId === subject.departmentId,
      );

      const departmentName = subject.departmentName || department?.name || "";

      const matchesSearch =
        !query ||
        String(subject.code || "")
          .toLowerCase()
          .includes(query) ||
        String(subject.name || "")
          .toLowerCase()
          .includes(query) ||
        String(departmentName).toLowerCase().includes(query);

      const matchesStatus =
        !statusFilter ||
        String(subject.status || "").toLowerCase() === statusFilter;

      const matchesType =
        !typeFilter || String(subject.type || "").toLowerCase() === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [subjects, departments, search, statusFilter, typeFilter]);

  // ============================================================
  // BULK IMPORT SUBJECTS
  // ============================================================
  const clearBulkPreview = () => {
    setBulkPreview(null);
    setBulkError("");
    setBulkSuccess("");
  };

  const openBulkModal = () => {
    setBulkDepartmentId("");
    setBulkAcademicYearId("");
    setBulkFile(null);
    setBulkPreview(null);
    setBulkError("");
    setBulkSuccess("");
    setShowBulkModal(true);
  };

  const closeBulkModal = () => {
    if (bulkPreviewLoading || bulkImporting) return;
    setShowBulkModal(false);
    setBulkFile(null);
    setBulkPreview(null);
    setBulkDepartmentId("");
    setBulkAcademicYearId("");
    setBulkError("");
  };

  const downloadBulkTemplate = async () => {
    try {
      setBulkError("");
      const response = await api.get("/superadmin/subjects/import/template", {
        responseType: "blob",
      });
      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "Acadlyx_Subjects_Import_Template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setBulkError(
        err.response?.data?.message || "Unable to download the Excel template.",
      );
    }
  };

  const handleBulkPreview = async () => {
    clearBulkPreview();
    if (!bulkDepartmentId)
      return setBulkError("Select a department/branch first.");
    if (!bulkAcademicYearId)
      return setBulkError("Select an academic year first.");
    if (!bulkFile) return setBulkError("Choose an Excel or CSV file first.");
    if (!/\.(xlsx|csv)$/i.test(bulkFile.name))
      return setBulkError("Only .xlsx or .csv files are accepted.");

    try {
      setBulkPreviewLoading(true);
      const formData = new FormData();
      formData.append("file", bulkFile);
      formData.append("departmentId", bulkDepartmentId);
      formData.append("academicYearId", bulkAcademicYearId);
      const response = await api.post(
        "/superadmin/subjects/import/preview",
        formData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );
      if (!response.data.success) {
        setBulkError(response.data.message || "Preview failed.");
        return;
      }
      setBulkPreview(
        response.data.data || response.data.preview || response.data,
      );
    } catch (err) {
      console.error("Bulk preview error:", err.response?.data || err);
      setBulkError(
        err.response?.data?.message ||
          err.message ||
          "Unable to preview this file.",
      );
    } finally {
      setBulkPreviewLoading(false);
    }
  };

  const handleBulkImport = async () => {
    if (!bulkDepartmentId)
      return setBulkError("Select a department/branch first.");
    if (!bulkAcademicYearId)
      return setBulkError("Select an academic year first.");
    if (!bulkFile) return setBulkError("Choose an Excel or CSV file first.");
    if (!/\.(xlsx|csv)$/i.test(bulkFile.name))
      return setBulkError("Only .xlsx or .csv files are accepted.");

    try {
      setBulkImporting(true);
      setBulkError("");

      // Validate the selected file silently before importing.
      const previewFormData = new FormData();
      previewFormData.append("file", bulkFile);
      previewFormData.append("departmentId", bulkDepartmentId);
      previewFormData.append("academicYearId", bulkAcademicYearId);
      const previewResponse = await api.post(
        "/superadmin/subjects/import/preview",
        previewFormData,
        {
          headers: { "Content-Type": "multipart/form-data" },
        },
      );
      if (!previewResponse.data.success) {
        setBulkError(previewResponse.data.message || "File validation failed.");
        return;
      }
      const previewData =
        previewResponse.data.data ||
        previewResponse.data.preview ||
        previewResponse.data;
      setBulkPreview(previewData);
      const validCount = Number(previewData.valid || 0);
      if (validCount < 1) {
        setBulkPreview(previewData);
        setBulkError(
          "There are no valid rows to import. Please check the file.",
        );
        return;
      }
      if (
        !window.confirm(
          `Import ${validCount} valid subject(s)? Invalid and duplicate rows will be skipped.`,
        )
      )
        return;

      const formData = new FormData();
      formData.append("file", bulkFile);
      formData.append("departmentId", bulkDepartmentId);
      formData.append("academicYearId", bulkAcademicYearId);
      const response = await api.post("/superadmin/subjects/import", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (!response.data.success) {
        setBulkError(response.data.message || "Import failed.");
        return;
      }
      const result = response.data.data || response.data;
      const imported = result.imported ?? result.importedCount ?? 0;
      const skipped = result.skipped ?? result.skippedCount ?? 0;
      const failed = result.failed ?? result.failedCount ?? 0;
      setBulkSuccess(
        `Import finished: ${imported} imported, ${skipped} skipped, ${failed} failed.`,
      );
      await loadPageData();
      setBulkPreview(null);
      setBulkFile(null);
    } catch (err) {
      console.error("Bulk import error:", err.response?.data || err);
      setBulkError(
        err.response?.data?.message ||
          err.message ||
          "Unable to import subjects.",
      );
    } finally {
      setBulkImporting(false);
    }
  };

  const downloadBulkErrorReport = () => {
    const rows = Array.isArray(bulkPreview?.rows) ? bulkPreview.rows : [];
    const errors = rows.filter((row) => row.status !== "valid");
    if (!errors.length) return;
    const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const data = [
      [
        "Row",
        "Code",
        "Name",
        "Semester",
        "Credits",
        "Type",
        "Status",
        "Errors",
      ],
      ...errors.map((row) => [
        row.row ?? row.rowNumber ?? "",
        row.code ?? row.subjectCode ?? "",
        row.name ?? row.subjectName ?? "",
        row.semester ?? row.semesterNumber ?? "",
        row.credits ?? "",
        row.type ?? "",
        row.status ?? "invalid",
        Array.isArray(row.errors)
          ? row.errors.join("; ")
          : (row.errors ?? row.message ?? ""),
      ]),
    ];
    const csv = data.map((row) => row.map(quote).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Acadlyx_Subject_Import_Errors.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  // ============================================================
  // CREATE MODAL
  // ============================================================

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...emptyForm });
    setError("");
    setSuccess("");
    setShowModal(true);
  };

  // ============================================================
  // EDIT MODAL
  // ============================================================

  const openEditModal = (subject) => {
    setEditingId(subject.subjectId);

    setForm({
      code: subject.code || "",
      name: subject.name || "",
      departmentId: subject.departmentId || "",
      semesterId: subject.semesterId || "",
      academicYearId: subject.academicYearId || "",
      credits: subject.credits ?? 4,
      type: subject.type || "theory",
      status: subject.status || "active",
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
    setForm({ ...emptyForm });
    setError("");
  };

  // ============================================================
  // FORM CHANGE
  // ============================================================

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    if (name === "academicYearId") {
      setForm((previous) => ({
        ...previous,
        academicYearId: value,
        semesterId: "",
      }));
    }
  };

  // ============================================================
  // CREATE / UPDATE SUBJECT
  // ============================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!form.code.trim()) {
      setError("Subject code is required.");
      return;
    }

    if (!form.name.trim()) {
      setError("Subject name is required.");
      return;
    }

    if (!form.departmentId) {
      setError("Department is required.");
      return;
    }

    if (!form.academicYearId) {
      setError("Academic year is required.");
      return;
    }

    if (!form.semesterId) {
      setError("Semester is required.");
      return;
    }

    if (
      !Number.isFinite(Number(form.credits)) ||
      Number(form.credits) <= 0 ||
      Number(form.credits) > 20
    ) {
      setError("Credits must be a number between 1 and 20.");
      return;
    }

    try {
      setSaving(true);

      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        departmentId: form.departmentId,
        academicYearId: form.academicYearId,
        semesterId: form.semesterId,
        credits: Number(form.credits),
        type: form.type,
        status: form.status,
      };

      let response;

      if (editingId) {
        response = await api.put(`/superadmin/subjects/${editingId}`, payload);
      } else {
        response = await api.post("/superadmin/subjects", payload);
      }

      const data = response.data;

      if (!data.success) {
        setError(data.message || "Failed to save subject.");
        return;
      }

      setSuccess(
        editingId
          ? "Subject updated successfully."
          : "Subject created successfully.",
      );

      setShowModal(false);
      setEditingId(null);
      setForm({ ...emptyForm });

      await loadPageData();
    } catch (err) {
      console.error("Save subject error:", err.response?.data || err);

      setError(err.response?.data?.message || "Unable to save subject.");
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // STATUS TOGGLE
  // ============================================================

  const handleStatusToggle = async (subject) => {
    const newStatus = subject.status === "active" ? "inactive" : "active";

    try {
      setError("");
      setSuccess("");

      const response = await api.patch(
        `/superadmin/subjects/${subject.subjectId}/status`,
        { status: newStatus },
      );

      const data = response.data;

      if (!data.success) {
        setError(data.message || "Failed to update subject status.");
        return;
      }

      setSuccess(`Subject ${newStatus} successfully.`);
      await loadPageData();
    } catch (err) {
      console.error("Subject status error:", err.response?.data || err);

      setError(
        err.response?.data?.message || "Unable to update subject status.",
      );
    }
  };

  // ============================================================
  // DELETE
  // ============================================================

  const handleDelete = async (subjectId) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this subject?",
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await api.delete(`/superadmin/subjects/${subjectId}`);

      const data = response.data;

      if (!data.success) {
        setError(data.message || "Failed to delete subject.");
        return;
      }

      setSuccess("Subject deleted successfully.");
      await loadPageData();
    } catch (err) {
      console.error("Delete subject error:", err.response?.data || err);

      setError(err.response?.data?.message || "Unable to delete subject.");
    }
  };

  // ============================================================
  // DISPLAY HELPERS
  // ============================================================

  const getDepartmentName = (subject) => {
    if (subject.departmentName) return subject.departmentName;

    const department = departments.find(
      (item) => item.departmentId === subject.departmentId,
    );

    return department?.name || subject.departmentId || "—";
  };

  const getSemesterName = (subject) => {
    if (subject.semesterName) return subject.semesterName;

    const semester = semesters.find(
      (item) => item.semesterId === subject.semesterId,
    );

    return (
      semester?.name || semester?.semesterNumber || subject.semesterId || "—"
    );
  };

  const getAcademicYearName = (subject) => {
    if (subject.academicYearName) return subject.academicYearName;

    const year = academicYears.find(
      (item) => item.academicYearId === subject.academicYearId,
    );

    return year?.name || year?.year || subject.academicYearId || "—";
  };

  // ============================================================
  // STATISTICS
  // ============================================================

  const activeSubjects = subjects.filter(
    (subject) => subject.status === "active",
  ).length;

  const theorySubjects = subjects.filter(
    (subject) => subject.type === "theory",
  ).length;

  const practicalSubjects = subjects.filter(
    (subject) => subject.type === "practical",
  ).length;

  const handleAddDefaultSubjects = async () => {
    const available = defaultSubjects?.[defaultBranch]?.[defaultSemester] || [];
    const selected = available.filter((item) =>
      selectedDefaultSubjects.includes(item.code),
    );
    if (!defaultDepartmentId || !defaultAcademicYearId || !defaultSemesterId) {
      setError("Select department, academic year, and semester.");
      return;
    }
    if (!selected.length) {
      setError("Select at least one subject.");
      return;
    }
    const existing = subjects.filter(
      (item) =>
        item.departmentId === defaultDepartmentId &&
        item.academicYearId === defaultAcademicYearId &&
        item.semesterId === defaultSemesterId,
    );
    const existingCodes = new Set(
      existing.map((item) => String(item.code || "").toUpperCase()),
    );
    const toCreate = selected.filter(
      (item) => !existingCodes.has(String(item.code || "").toUpperCase()),
    );
    const duplicateCount = selected.length - toCreate.length;
    if (!toCreate.length) {
      setSuccess(
        "All selected subjects already exist for this department, year, and semester.",
      );
      setShowDefaultSubjects(false);
      return;
    }
    try {
      setAddingDefaultSubjects(true);
      setError("");
      let created = 0;
      let failed = 0;
      for (const item of toCreate) {
        try {
          const response = await api.post("/superadmin/subjects", {
            code: String(item.code).trim().toUpperCase(),
            name: item.name,
            departmentId: defaultDepartmentId,
            academicYearId: defaultAcademicYearId,
            semesterId: defaultSemesterId,
            credits: Number(item.credits || 4),
            type: item.type === "practical" ? "practical" : "theory",
            status: "active",
          });
          if (response.data?.success) created++;
          else failed++;
        } catch (err) {
          failed++;
        }
      }
      setSuccess(
        `Default subjects added: ${created} created, ${duplicateCount} already existed, ${failed} failed.`,
      );
      setShowDefaultSubjects(false);
      setSelectedDefaultSubjects([]);
      await loadPageData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to add default subjects.",
      );
    } finally {
      setAddingDefaultSubjects(false);
    }
  };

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
            <h1 className="att-page-title">Subjects</h1>
            <p className="att-page-description">
              Manage subjects, credits, departments, semesters, and academic
              assignments.
            </p>
          </div>

          <div className="att-toolbar">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={loadPageData}
              disabled={loading}
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={openBulkModal}
            >
              <Upload size={16} />
              Bulk Import
            </button>

            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={() => {
                setSelectedDefaultSubjects([]);
                setDefaultBranch(
                  Object.keys(defaultSubjects || {})[0] || "CSE",
                );
                setDefaultSemester(
                  Object.keys(
                    defaultSubjects?.[Object.keys(defaultSubjects || {})[0]] ||
                      {},
                  )[0] || "1",
                );
                setDefaultDepartmentId("");
                setDefaultAcademicYearId("");
                setDefaultSemesterId("");
                setError("");
                setSuccess("");
                setShowDefaultSubjects(true);
              }}
            >
              <BookOpen size={16} />
              Default Subjects
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={16} />
              Add Subject
            </button>
          </div>
        </div>

        {/* ERROR */}
        {error && !showModal && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* SUCCESS */}
        {success && !showModal && (
          <div className="att-alert att-alert-success">{success}</div>
        )}

        {/* STATISTICS */}
        <div className="att-stats-grid">
          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Total Subjects</span>
              <h3 className="att-stat-value">{subjects.length}</h3>
            </div>
            <div className="att-stat-icon">
              <BookOpen size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Active Subjects</span>
              <h3 className="att-stat-value">{activeSubjects}</h3>
            </div>
            <div className="att-stat-icon">
              <BookOpen size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Theory Subjects</span>
              <h3 className="att-stat-value">{theorySubjects}</h3>
            </div>
            <div className="att-stat-icon">
              <BookOpen size={22} />
            </div>
          </div>

          <div className="att-stat-card">
            <div>
              <span className="att-stat-label">Practical Subjects</span>
              <h3 className="att-stat-value">{practicalSubjects}</h3>
            </div>
            <div className="att-stat-icon">
              <BookOpen size={22} />
            </div>
          </div>
        </div>

        {/* FILTERS */}
        <div className="att-card att-card-padding">
          <div className="att-toolbar">
            <div className="att-search">
              <Search size={18} />

              <input
                type="text"
                placeholder="Search subject, code or department..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="att-select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="">All Types</option>
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
            </select>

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

        {/* SUBJECT TABLE */}
        <div className="att-table-card">
          <div className="att-table-header">
            <div>
              <h2 className="att-card-title">
                <BookOpen size={19} />
                Subject List
              </h2>

              <p className="att-card-description">
                {filteredSubjects.length} subject
                {filteredSubjects.length !== 1 ? "s" : ""} found
              </p>
            </div>
          </div>

          <div className="att-table-container">
            {loading ? (
              <div className="att-empty-state">
                <RefreshCw size={28} />
                <p>Loading subjects...</p>
              </div>
            ) : filteredSubjects.length === 0 ? (
              <div className="att-empty-state">
                <BookOpen size={40} />
                <h3>No subjects found</h3>
                <p>Add a subject or adjust your search and filters.</p>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  Add Subject
                </button>
              </div>
            ) : (
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Subject Name</th>
                    <th>Department</th>
                    <th>Semester</th>
                    <th>Academic Year</th>
                    <th>Credits</th>
                    <th>Type</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredSubjects.map((subject) => (
                    <tr key={subject.subjectId}>
                      <td>
                        <strong>{subject.code}</strong>
                      </td>

                      <td>{subject.name}</td>

                      <td>{getDepartmentName(subject)}</td>

                      <td>{getSemesterName(subject)}</td>

                      <td>{getAcademicYearName(subject)}</td>

                      <td>{subject.credits ?? "—"}</td>

                      <td>
                        <span className="att-badge att-badge-neutral">
                          {subject.type
                            ? subject.type.charAt(0).toUpperCase() +
                              subject.type.slice(1)
                            : "—"}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className={`att-badge ${
                            subject.status === "active"
                              ? "att-badge-success"
                              : "att-badge-neutral"
                          }`}
                          onClick={() => handleStatusToggle(subject)}
                          title="Click to change status"
                        >
                          {subject.status === "active" ? "Active" : "Inactive"}
                        </button>
                      </td>

                      <td>
                        <div className="att-toolbar">
                          <button
                            type="button"
                            className="att-btn att-btn-secondary"
                            title="Edit Subject"
                            onClick={() => openEditModal(subject)}
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            className="att-btn att-btn-danger"
                            title="Delete Subject"
                            onClick={() => handleDelete(subject.subjectId)}
                          >
                            <Trash2 size={15} />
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

        {/* BULK IMPORT MODAL */}
        {showBulkModal && (
          <div className="att-modal-overlay" onClick={closeBulkModal}>
            <div className="att-modal" onClick={(e) => e.stopPropagation()}>
              <div className="att-modal-header">
                <div>
                  <span className="att-eyebrow">SUBJECT MANAGEMENT</span>
                  <h2>Bulk Import Subjects</h2>
                  <p>Upload an Excel file to add multiple subjects at once.</p>
                </div>

                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={closeBulkModal}
                  disabled={bulkPreviewLoading || bulkImporting}
                >
                  <X size={18} />
                </button>
              </div>

              {bulkError && (
                <div className="att-alert att-alert-danger">
                  <AlertCircle size={18} />
                  <span>{bulkError}</span>
                </div>
              )}

              {bulkSuccess && (
                <div className="att-alert att-alert-success">
                  <CheckCircle size={18} />
                  <span>{bulkSuccess}</span>
                </div>
              )}

              <div className="att-form-grid">
                <div className="att-form-group">
                  <label className="att-label">Department / Branch</label>

                  <select
                    className="att-select"
                    value={bulkDepartmentId}
                    onChange={(e) => {
                      setBulkDepartmentId(e.target.value);
                      setBulkFile(null);
                      clearBulkPreview();
                    }}
                    disabled={bulkPreviewLoading || bulkImporting}
                  >
                    <option value="">Select Department</option>

                    {departments
                      .filter((d) => d.status === "active" || !d.status)
                      .map((d) => (
                        <option key={d.departmentId} value={d.departmentId}>
                          {d.code ? `${d.code} - ${d.name}` : d.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="att-form-group">
                  <label className="att-label">Academic Year</label>

                  <select
                    className="att-select"
                    value={bulkAcademicYearId}
                    onChange={(e) => {
                      setBulkAcademicYearId(e.target.value);
                      setBulkFile(null);
                      clearBulkPreview();
                    }}
                    disabled={bulkPreviewLoading || bulkImporting}
                  >
                    <option value="">Select Academic Year</option>

                    {academicYears
                      .filter((y) => y.status === "active" || !y.status)
                      .map((y) => (
                        <option key={y.academicYearId} value={y.academicYearId}>
                          {y.name ||
                            y.year ||
                            y.academicYear ||
                            y.academicYearId}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="att-form-group" style={{ marginTop: 16 }}>
                <label className="att-label">Excel / CSV File</label>

                <input
                  id="subjectExcelUpload"
                  type="file"
                  accept=".xlsx,.csv"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    setBulkFile(e.target.files?.[0] || null);
                    clearBulkPreview();
                  }}
                  disabled={bulkPreviewLoading || bulkImporting}
                />

                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={() =>
                    document.getElementById("subjectExcelUpload")?.click()
                  }
                  disabled={bulkPreviewLoading || bulkImporting}
                >
                  <Upload size={16} />
                  Choose Excel File
                </button>

                {bulkFile && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: 14,
                      border: "1px solid #e5e7eb",
                      borderRadius: 10,
                      background: "#f9fafb",
                    }}
                  >
                    <div
                      style={{ display: "flex", alignItems: "center", gap: 10 }}
                    >
                      <FileSpreadsheet size={24} />

                      <div>
                        <strong>{bulkFile.name}</strong>
                        <div
                          className="att-field-hint"
                          style={{ marginTop: 4 }}
                        >
                          {(bulkFile.size / 1024).toFixed(2)} KB
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <p className="att-field-hint">
                  Template columns: Subject Code, Subject Name, Semester,
                  Credits, Type. Allowed types: theory or practical.
                </p>
              </div>

              <div
                className="att-toolbar"
                style={{ marginTop: 14, justifyContent: "space-between" }}
              >
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={downloadBulkTemplate}
                  disabled={bulkPreviewLoading || bulkImporting}
                >
                  <Download size={16} />
                  Download Template
                </button>

                <div className="att-toolbar">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={handleBulkPreview}
                    disabled={bulkPreviewLoading || bulkImporting}
                  >
                    <Search size={16} />
                    {bulkPreviewLoading ? "Checking..." : "Preview"}
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-primary"
                    onClick={handleBulkImport}
                    disabled={bulkPreviewLoading || bulkImporting || !bulkFile}
                  >
                    <FileSpreadsheet size={16} />
                    {bulkImporting ? "Importing..." : "Import"}
                  </button>
                </div>
              </div>

              {bulkPreview && (
                <div style={{ marginTop: 20 }}>
                  <div className="att-stats-grid">
                    <div className="att-stat-card">
                      <div>
                        <span className="att-stat-label">Total</span>
                        <h3 className="att-stat-value">
                          {bulkPreview.total ?? bulkPreview.rows?.length ?? 0}
                        </h3>
                      </div>
                    </div>

                    <div className="att-stat-card">
                      <div>
                        <span className="att-stat-label">Valid</span>
                        <h3 className="att-stat-value">
                          {bulkPreview.valid ?? 0}
                        </h3>
                      </div>
                    </div>

                    <div className="att-stat-card">
                      <div>
                        <span className="att-stat-label">Duplicates</span>
                        <h3 className="att-stat-value">
                          {bulkPreview.duplicates ?? 0}
                        </h3>
                      </div>
                    </div>

                    <div className="att-stat-card">
                      <div>
                        <span className="att-stat-label">Invalid</span>
                        <h3 className="att-stat-value">
                          {bulkPreview.invalid ?? 0}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="att-table-card" style={{ marginTop: 14 }}>
                    <div
                      className="att-table-container"
                      style={{ maxHeight: 300, overflow: "auto" }}
                    >
                      <table className="att-table">
                        <thead>
                          <tr>
                            <th>Row</th>
                            <th>Code</th>
                            <th>Name</th>
                            <th>Semester</th>
                            <th>Credits</th>
                            <th>Type</th>
                            <th>Status</th>
                            <th>Details</th>
                          </tr>
                        </thead>

                        <tbody>
                          {(bulkPreview.rows || []).map((row, index) => (
                            <tr
                              key={`${row.row ?? row.rowNumber ?? index}-${index}`}
                            >
                              <td>{row.row ?? row.rowNumber ?? index + 2}</td>
                              <td>{row.code ?? row.subjectCode ?? "—"}</td>
                              <td>{row.name ?? row.subjectName ?? "—"}</td>
                              <td>
                                {row.semester ?? row.semesterNumber ?? "—"}
                              </td>
                              <td>{row.credits ?? "—"}</td>
                              <td>{row.type ?? "—"}</td>

                              <td>
                                <span
                                  className={`att-badge ${
                                    row.status === "valid"
                                      ? "att-badge-success"
                                      : "att-badge-neutral"
                                  }`}
                                >
                                  {row.status || "—"}
                                </span>
                              </td>

                              <td>
                                {Array.isArray(row.errors)
                                  ? row.errors.join("; ")
                                  : (row.errors ?? row.message ?? "—")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div
                    className="att-toolbar"
                    style={{ marginTop: 14, justifyContent: "flex-start" }}
                  >
                    <button
                      type="button"
                      className="att-btn att-btn-secondary"
                      onClick={downloadBulkErrorReport}
                      disabled={
                        !bulkPreview.rows?.some((row) => row.status !== "valid")
                      }
                    >
                      <Download size={16} />
                      Error Report
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* CREATE / EDIT MODAL */}
        {showModal && (
          <div className="att-modal-overlay" onClick={closeModal}>
            <div className="att-modal" onClick={(e) => e.stopPropagation()}>
              {/* MODAL HEADER */}
              <div className="att-modal-header">
                <div>
                  <span className="att-eyebrow">SUBJECT MANAGEMENT</span>

                  <h2>{editingId ? "Edit Subject" : "Add Subject"}</h2>

                  <p>Enter subject details and academic mapping information.</p>
                </div>

                <button
                  type="button"
                  className="att-btn att-btn-secondary"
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
                  <span>{error}</span>
                </div>
              )}

              {/* FORM */}
              <form onSubmit={handleSubmit}>
                <div className="att-form-grid">
                  {/* SUBJECT CODE */}
                  <div className="att-form-group">
                    <label className="att-label">Subject Code</label>

                    <input
                      className="att-input"
                      type="text"
                      name="code"
                      placeholder="e.g. CS101"
                      value={form.code}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* SUBJECT NAME */}
                  <div className="att-form-group">
                    <label className="att-label">Subject Name</label>

                    <input
                      className="att-input"
                      type="text"
                      name="name"
                      placeholder="e.g. Programming Fundamentals"
                      value={form.name}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* DEPARTMENT */}
                  <div className="att-form-group">
                    <label className="att-label">Department</label>

                    <select
                      className="att-select"
                      name="departmentId"
                      value={form.departmentId}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    >
                      <option value="">
                        {departments.length === 0
                          ? "No departments available"
                          : "Select Department"}
                      </option>

                      {departments
                        .filter(
                          (department) =>
                            department.status === "active" ||
                            !department.status,
                        )
                        .map((department) => (
                          <option
                            key={department.departmentId}
                            value={department.departmentId}
                          >
                            {department.code
                              ? `${department.code} - ${department.name}`
                              : department.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* ACADEMIC YEAR */}
                  <div className="att-form-group">
                    <label className="att-label">Academic Year</label>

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
                          (year) => year.status === "active" || !year.status,
                        )
                        .map((year) => (
                          <option
                            key={year.academicYearId}
                            value={year.academicYearId}
                          >
                            {year.name ||
                              year.year ||
                              year.academicYear ||
                              year.academicYearId}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* SEMESTER */}
                  <div className="att-form-group">
                    <label className="att-label">Semester</label>

                    <select
                      className="att-select"
                      name="semesterId"
                      value={form.semesterId}
                      onChange={handleChange}
                      disabled={saving || !form.academicYearId}
                      required
                    >
                      <option value="">
                        {!form.academicYearId
                          ? "Select Academic Year First"
                          : availableSemesters.length === 0
                            ? "No semesters available"
                            : "Select Semester"}
                      </option>

                      {availableSemesters
                        .filter(
                          (semester) =>
                            semester.status === "active" || !semester.status,
                        )
                        .map((semester) => (
                          <option
                            key={semester.semesterId}
                            value={semester.semesterId}
                          >
                            {semester.name ||
                              semester.semesterNumber ||
                              semester.semester ||
                              semester.semesterId}
                          </option>
                        ))}
                    </select>

                    {form.academicYearId && availableSemesters.length === 0 && (
                      <p className="att-field-hint">
                        No active semesters found for this academic year.
                      </p>
                    )}
                  </div>

                  {/* CREDITS */}
                  <div className="att-form-group">
                    <label className="att-label">Credits</label>

                    <input
                      className="att-input"
                      type="number"
                      name="credits"
                      min="1"
                      max="20"
                      value={form.credits}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* SUBJECT TYPE */}
                  <div className="att-form-group">
                    <label className="att-label">Subject Type</label>

                    <select
                      className="att-select"
                      name="type"
                      value={form.type}
                      onChange={handleChange}
                      disabled={saving}
                    >
                      <option value="theory">Theory</option>
                      <option value="practical">Practical</option>
                    </select>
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
                      saving ||
                      departments.length === 0 ||
                      academicYears.length === 0 ||
                      semesters.length === 0
                    }
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Update Subject"
                        : "Create Subject"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* DEFAULT SUBJECTS MODAL */}
        {showDefaultSubjects && (
          <div
            className="att-modal-overlay"
            onClick={() => {
              if (!addingDefaultSubjects) setShowDefaultSubjects(false);
            }}
          >
            <div
              className="att-modal"
              style={{ maxWidth: 850, width: "95%" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="att-modal-header">
                <div>
                  <h2>Add Default Subjects</h2>
                  <p>
                    Select department, academic year, semester, and subjects.
                  </p>
                </div>

                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={() => setShowDefaultSubjects(false)}
                  disabled={addingDefaultSubjects}
                >
                  <X size={18} />
                </button>
              </div>

              {/* SUBJECT LIBRARY / BRANCH */}
              <div className="att-form-group">
                <label className="att-label">Subject Library / Branch</label>

                <select
                  className="att-select"
                  value={defaultBranch}
                  onChange={(e) => {
                    setDefaultBranch(e.target.value);
                    setSelectedDefaultSubjects([]);
                  }}
                >
                  {Object.keys(defaultSubjects || {}).map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              </div>

              {/* DEPARTMENT */}
              <div className="att-form-group">
                <label className="att-label">Department</label>

                <select
                  className="att-select"
                  value={defaultDepartmentId}
                  onChange={(e) => setDefaultDepartmentId(e.target.value)}
                >
                  <option value="">Select Department</option>

                  {departments.map((department) => (
                    <option
                      key={department.departmentId}
                      value={department.departmentId}
                    >
                      {department.name ||
                        department.departmentName ||
                        department.departmentId}
                    </option>
                  ))}
                </select>
              </div>

              {/* ACADEMIC YEAR */}
              <div className="att-form-group">
                <label className="att-label">Academic Year</label>

                <select
                  className="att-select"
                  value={defaultAcademicYearId}
                  onChange={(e) => {
                    setDefaultAcademicYearId(e.target.value);
                    setDefaultSemesterId("");
                  }}
                >
                  <option value="">Select Academic Year</option>

                  {academicYears
                    .filter((year) => year.status === "active" || !year.status)
                    .map((year) => (
                      <option
                        key={year.academicYearId}
                        value={year.academicYearId}
                      >
                        {year.name ||
                          year.year ||
                          year.academicYear ||
                          year.academicYearId}
                      </option>
                    ))}
                </select>
              </div>

              {/* SEMESTER */}
              <div className="att-form-group">
                <label className="att-label">Semester</label>

                <select
                  className="att-select"
                  value={defaultSemesterId}
                  onChange={(e) => setDefaultSemesterId(e.target.value)}
                >
                  <option value="">Select Semester</option>

                  {semesters
                    .filter(
                      (semester) =>
                        !defaultAcademicYearId ||
                        String(semester.academicYearId) ===
                          String(defaultAcademicYearId),
                    )
                    .map((semester) => (
                      <option
                        key={semester.semesterId}
                        value={semester.semesterId}
                      >
                        {semester.name ||
                          semester.semesterNumber ||
                          semester.semester ||
                          semester.semesterId}
                      </option>
                    ))}
                </select>
              </div>

              {/* LIBRARY SEMESTER */}
              <div className="att-form-group">
                <label className="att-label">Library Semester</label>

                <select
                  className="att-select"
                  value={defaultSemester}
                  onChange={(e) => {
                    setDefaultSemester(e.target.value);
                    setSelectedDefaultSubjects([]);
                  }}
                >
                  {Object.keys(defaultSubjects?.[defaultBranch] || {}).map(
                    (semester) => (
                      <option key={semester} value={semester}>
                        Semester {semester}
                      </option>
                    ),
                  )}
                </select>
              </div>

              {/* AVAILABLE SUBJECTS */}
              <div
                style={{
                  marginTop: 16,
                  maxHeight: 350,
                  overflowY: "auto",
                }}
              >
                <h3>Available Subjects</h3>

                {(
                  defaultSubjects?.[defaultBranch]?.[defaultSemester] || []
                ).map((subject) => {
                  const selected = selectedDefaultSubjects.includes(
                    subject.code,
                  );

                  return (
                    <label
                      key={subject.code}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        marginTop: 8,
                        border: "1px solid #e5e7eb",
                        borderRadius: 10,
                        cursor: "pointer",
                        background: selected ? "#f5f0f2" : "#fff",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        style={{
                          width: 18,
                          minWidth: 18,
                          height: 18,
                          flexShrink: 0,
                        }}
                        onChange={() =>
                          setSelectedDefaultSubjects((previous) =>
                            selected
                              ? previous.filter((code) => code !== subject.code)
                              : [...previous, subject.code],
                          )
                        }
                      />

                      <div style={{ flex: 1 }}>
                        <strong>{subject.name}</strong>

                        <div style={{ fontSize: 13, color: "#64748b" }}>
                          {subject.code} · {subject.credits} Credits ·{" "}
                          {subject.type}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* MODAL FOOTER */}
              <div className="att-modal-footer">
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={() => setShowDefaultSubjects(false)}
                  disabled={addingDefaultSubjects}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  disabled={
                    selectedDefaultSubjects.length === 0 ||
                    addingDefaultSubjects ||
                    !defaultDepartmentId ||
                    !defaultAcademicYearId ||
                    !defaultSemesterId
                  }
                  onClick={handleAddDefaultSubjects}
                >
                  {addingDefaultSubjects
                    ? "Adding..."
                    : `Add ${selectedDefaultSubjects.length} Subjects`}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Subjects;
