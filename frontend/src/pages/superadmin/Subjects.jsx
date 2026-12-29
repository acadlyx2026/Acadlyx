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

// ============================================================
// HELPERS
// ============================================================

const normalizeSubject = (subject) => {
  const rawType = String(subject.type || "theory")
    .trim()
    .toLowerCase();
  const type = ["theory", "practical"].includes(rawType) ? rawType : "theory";

  return {
    ...subject,
    name: subject.name || subject.subjectName || "",
    code: subject.code || subject.subjectCode || "",
    type,
    credits: Number(subject.credits || 0),
  };
};

const emptyForm = {
  code: "",
  name: "",
  departmentId: "",
  semesterId: "",
  academicYearId: "",
  lectureHours: 3,
  tutorialHours: 0,
  practicalHours: 0,
  credits: 3,
  type: "theory",
  status: "active",
};

const toNonNegativeNumber = (value) => {
  const number = Number(value);

  return Number.isFinite(number) && number >= 0 ? number : 0;
};

const calculateCredits = (lecture, tutorial, practical) =>
  Number(
    (
      toNonNegativeNumber(lecture) +
      toNonNegativeNumber(tutorial) +
      toNonNegativeNumber(practical) / 2
    ).toFixed(2),
  );

// ============================================================
// COMPONENT
// ============================================================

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
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [bulkDeletingSubjects, setBulkDeletingSubjects] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });

  // Database-backed Default Subject Library
  const [showDefaultSubjects, setShowDefaultSubjects] = useState(false);
  const [defaultLibrarySubjects, setDefaultLibrarySubjects] = useState([]);
  const [defaultLibraryLoading, setDefaultLibraryLoading] = useState(false);
  const [defaultSearch, setDefaultSearch] = useState("");
  const [defaultDepartmentFilter, setDefaultDepartmentFilter] = useState("");
  const [defaultSemesterFilter, setDefaultSemesterFilter] = useState("");
  const [defaultTypeFilter, setDefaultTypeFilter] = useState("");
  const [defaultCategoryFilter, setDefaultCategoryFilter] = useState("");
  const [selectedDefaultSubjects, setSelectedDefaultSubjects] = useState([]);
  const [defaultDepartmentId, setDefaultDepartmentId] = useState("");
  const [defaultAcademicYearId, setDefaultAcademicYearId] = useState("");
  const [defaultSemesterId, setDefaultSemesterId] = useState("");
  const [addingDefaultSubjects, setAddingDefaultSubjects] = useState(false);
  const [showLibraryForm, setShowLibraryForm] = useState(false);
  const [libraryEditingId, setLibraryEditingId] = useState(null);
  const [librarySaving, setLibrarySaving] = useState(false);
  const [libraryError, setLibraryError] = useState("");
  const [libraryForm, setLibraryForm] = useState({
    code: "",
    name: "",
    departmentId: "",
    semester: "1",
    lectureHours: 3,
    tutorialHours: 0,
    practicalHours: 0,
    type: "theory",
    category: "compulsory",
    status: "active",
    description: "",
  });
  const [libraryFile, setLibraryFile] = useState(null);
  const [libraryPreview, setLibraryPreview] = useState(null);
  const [libraryImportBusy, setLibraryImportBusy] = useState(false);

  // Bulk import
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
  // LOAD DATA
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

      if (!subjectData.success) {
        throw new Error(subjectData.message || "Failed to load subjects.");
      }

      if (!departmentData.success) {
        throw new Error(
          departmentData.message || "Failed to load departments.",
        );
      }

      if (!semesterData.success) {
        throw new Error(semesterData.message || "Failed to load semesters.");
      }

      if (!academicYearData.success) {
        throw new Error(
          academicYearData.message || "Failed to load academic years.",
        );
      }

      setSubjects(
        (Array.isArray(subjectData.data) ? subjectData.data : []).map(
          normalizeSubject,
        ),
      );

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
  // DEFAULT SUBJECT LIBRARY API
  // ============================================================

  const loadDefaultLibrarySubjects = async () => {
    try {
      setDefaultLibraryLoading(true);
      const response = await api.get("/superadmin/default-subjects");
      if (!response.data?.success)
        throw new Error(
          response.data?.message || "Unable to load Default Subject Library.",
        );
      setDefaultLibrarySubjects(
        Array.isArray(response.data.data) ? response.data.data : [],
      );
    } catch (err) {
      setLibraryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load Default Subject Library.",
      );
    } finally {
      setDefaultLibraryLoading(false);
    }
  };

  const filteredDefaultLibrarySubjects = useMemo(() => {
    const q = defaultSearch.trim().toLowerCase();
    return defaultLibrarySubjects.filter(
      (item) =>
        (!q ||
          `${item.code || ""} ${item.name || ""}`.toLowerCase().includes(q)) &&
        (!defaultDepartmentFilter ||
          item.departmentId === defaultDepartmentFilter) &&
        (!defaultSemesterFilter ||
          String(item.semester) === defaultSemesterFilter) &&
        (!defaultTypeFilter || item.type === defaultTypeFilter) &&
        (!defaultCategoryFilter || item.category === defaultCategoryFilter),
    );
  }, [
    defaultLibrarySubjects,
    defaultSearch,
    defaultDepartmentFilter,
    defaultSemesterFilter,
    defaultTypeFilter,
    defaultCategoryFilter,
  ]);

  const openLibraryForm = (item = null) => {
    setLibraryEditingId(item?.defaultSubjectId || null);
    setLibraryForm(
      item
        ? {
            code: item.code || "",
            name: item.name || "",
            departmentId: item.departmentId || "",
            semester: String(item.semester || 1),
            lectureHours: item.lectureHours ?? 0,
            tutorialHours: item.tutorialHours ?? 0,
            practicalHours: item.practicalHours ?? 0,
            type: item.type || "theory",
            category: item.category || "compulsory",
            status: item.status || "active",
            description: item.description || "",
          }
        : {
            code: "",
            name: "",
            departmentId: defaultDepartmentFilter || "",
            semester: defaultSemesterFilter || "1",
            lectureHours: 3,
            tutorialHours: 0,
            practicalHours: 0,
            type: "theory",
            category: "compulsory",
            status: "active",
            description: "",
          },
    );
    setLibraryError("");
    setShowLibraryForm(true);
  };

  const saveLibrarySubject = async (e) => {
    e.preventDefault();
    if (
      !libraryForm.code.trim() ||
      !libraryForm.name.trim() ||
      !libraryForm.departmentId
    ) {
      setLibraryError("Code, name and department are required.");
      return;
    }
    try {
      setLibrarySaving(true);
      setLibraryError("");
      const L = Number(libraryForm.lectureHours),
        T = Number(libraryForm.tutorialHours),
        P = Number(libraryForm.practicalHours);
      if (
        [L, T, P].some((v) => !Number.isFinite(v) || v < 0) ||
        L + T + P === 0
      )
        throw new Error(
          "Enter valid non-negative L-T-P hours and at least one hour value.",
        );
      const payload = {
        ...libraryForm,
        code: libraryForm.code.trim().toUpperCase(),
        name: libraryForm.name.trim(),
        semester: Number(libraryForm.semester),
        lectureHours: L,
        tutorialHours: T,
        practicalHours: P,
      };
      const response = libraryEditingId
        ? await api.put(
            `/superadmin/default-subjects/${libraryEditingId}`,
            payload,
          )
        : await api.post("/superadmin/default-subjects", payload);
      if (!response.data?.success)
        throw new Error(
          response.data?.message || "Unable to save library subject.",
        );
      setShowLibraryForm(false);
      await loadDefaultLibrarySubjects();
    } catch (err) {
      setLibraryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to save library subject.",
      );
    } finally {
      setLibrarySaving(false);
    }
  };

  const deleteLibrarySubject = async (item) => {
    if (
      !window.confirm(
        `Delete ${item.code} - ${item.name} from the Default Subject Library?`,
      )
    )
      return;
    try {
      const response = await api.delete(
        `/superadmin/default-subjects/${item.defaultSubjectId}`,
      );
      if (!response.data?.success)
        throw new Error(response.data?.message || "Delete failed.");
      setSelectedDefaultSubjects((prev) =>
        prev.filter((id) => id !== item.defaultSubjectId),
      );
      await loadDefaultLibrarySubjects();
    } catch (err) {
      setLibraryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to delete library subject.",
      );
    }
  };

  const downloadLibraryFile = async (url, filename) => {
    const response = await api.get(url, { responseType: "blob" });
    const objectUrl = window.URL.createObjectURL(new Blob([response.data]));
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(objectUrl);
  };

  const previewLibraryImport = async () => {
    if (!libraryFile) {
      setLibraryError("Choose an Excel or CSV file first.");
      return;
    }
    try {
      setLibraryImportBusy(true);
      setLibraryError("");
      const fd = new FormData();
      fd.append("file", libraryFile);
      const response = await api.post(
        "/superadmin/default-subjects/import/preview",
        fd,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      if (!response.data?.success)
        throw new Error(response.data?.message || "Import preview failed.");
      const summary = response.data.summary || {};
      setLibraryPreview({
        total: summary.totalRows ?? 0,
        valid: summary.valid ?? 0,
        duplicates: summary.duplicates ?? 0,
        invalid: summary.invalid ?? 0,
        skipped: summary.skipped ?? 0,
        rows: Array.isArray(response.data.data) ? response.data.data : [],
      });
    } catch (err) {
      setLibraryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to preview import.",
      );
    } finally {
      setLibraryImportBusy(false);
    }
  };

  const importLibraryFile = async () => {
    if (!libraryFile) {
      setLibraryError("Choose a file first.");
      return;
    }
    if (!libraryPreview || libraryPreview.valid < 1) {
      setLibraryError(
        "Preview the file and ensure it contains valid rows first.",
      );
      return;
    }
    if (
      !window.confirm(
        `Import ${libraryPreview.valid} valid Default Subject Library record(s)?`,
      )
    )
      return;
    try {
      setLibraryImportBusy(true);
      setLibraryError("");
      const fd = new FormData();
      fd.append("file", libraryFile);
      const response = await api.post(
        "/superadmin/default-subjects/import",
        fd,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      if (!response.data?.success)
        throw new Error(response.data?.message || "Import failed.");
      const summary = response.data.summary || {};
      setLibraryPreview(null);
      setLibraryFile(null);
      setSuccess(
        `Library import complete: ${summary.imported ?? 0} imported, ${summary.skipped ?? 0} skipped, ${summary.failed ?? 0} failed.`,
      );
      await loadDefaultLibrarySubjects();
    } catch (err) {
      setLibraryError(
        err.response?.data?.message ||
          err.message ||
          "Unable to import library records.",
      );
    } finally {
      setLibraryImportBusy(false);
    }
  };

  // ============================================================
  // SEMESTER FILTER
  // ============================================================

  const availableSemesters = useMemo(() => {
    if (!form.academicYearId) return semesters;

    return semesters.filter(
      (semester) => semester.academicYearId === form.academicYearId,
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
  // BULK IMPORT HELPERS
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

    if (!bulkDepartmentId) {
      return setBulkError("Select a department/branch first.");
    }

    if (!bulkAcademicYearId) {
      return setBulkError("Select an academic year first.");
    }

    if (!bulkFile) {
      return setBulkError("Choose an Excel or CSV file first.");
    }

    if (!/\.(xlsx|xls|csv)$/i.test(bulkFile.name)) {
      return setBulkError("Only .xlsx, .xls, or .csv files are accepted.");
    }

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
          headers: {
            "Content-Type": "multipart/form-data",
          },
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
    if (!bulkDepartmentId) {
      return setBulkError("Select a department/branch first.");
    }

    if (!bulkAcademicYearId) {
      return setBulkError("Select an academic year first.");
    }

    if (!bulkFile) {
      return setBulkError("Choose an Excel or CSV file first.");
    }

    if (!/\.(xlsx|xls|csv)$/i.test(bulkFile.name)) {
      return setBulkError("Only .xlsx, .xls, or .csv files are accepted.");
    }

    try {
      setBulkImporting(true);
      setBulkError("");

      const previewFormData = new FormData();

      previewFormData.append("file", bulkFile);
      previewFormData.append("departmentId", bulkDepartmentId);
      previewFormData.append("academicYearId", bulkAcademicYearId);

      const previewResponse = await api.post(
        "/superadmin/subjects/import/preview",
        previewFormData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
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
      ) {
        return;
      }

      const formData = new FormData();

      formData.append("file", bulkFile);
      formData.append("departmentId", bulkDepartmentId);
      formData.append("academicYearId", bulkAcademicYearId);

      const response = await api.post("/superadmin/subjects/import", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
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

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8",
    });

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
    const normalized = normalizeSubject(subject);

    setEditingId(subject.subjectId);

    setForm({
      code: subject.code || "",
      name: subject.name || "",
      departmentId: subject.departmentId || "",
      semesterId: subject.semesterId || "",
      academicYearId: subject.academicYearId || "",

      lectureHours: subject.lectureHours ?? subject.lecture ?? subject.L ?? 0,

      tutorialHours:
        subject.tutorialHours ?? subject.tutorial ?? subject.T ?? 0,

      practicalHours:
        subject.practicalHours ?? subject.practical ?? subject.P ?? 0,

      credits: subject.credits ?? 0,
      type: normalized.type,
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

      ...(name === "academicYearId" ? { semesterId: "" } : {}),
    }));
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

    if (!["theory", "practical"].includes(form.type)) {
      setError("Subject type must be Theory or Practical.");
      return;
    }

    const lectureHours = Number(form.lectureHours);
    const tutorialHours = Number(form.tutorialHours);
    const practicalHours = Number(form.practicalHours);

    if (
      [lectureHours, tutorialHours, practicalHours].some(
        (value) => !Number.isFinite(value) || value < 0,
      )
    ) {
      setError("L, T and P hours must be valid non-negative numbers.");
      return;
    }

    if (lectureHours + tutorialHours + practicalHours === 0) {
      setError("Enter at least one value for L, T or P.");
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

        lectureHours,
        tutorialHours,
        practicalHours,

        ltp: `${lectureHours}-${tutorialHours}-${practicalHours}`,

        credits: calculateCredits(lectureHours, tutorialHours, practicalHours),

        // Subject type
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

      if (!response.data.success) {
        setError(response.data.message || "Failed to update subject status.");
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
  // BULK DELETE ACTUAL SUBJECTS
  // ============================================================

  const toggleSubjectSelection = (subjectId) => {
    setSelectedSubjectIds((current) =>
      current.includes(subjectId)
        ? current.filter((id) => id !== subjectId)
        : [...current, subjectId],
    );
  };

  const toggleAllFilteredSubjects = () => {
    const visibleIds = filteredSubjects.map((subject) => subject.subjectId);
    const allVisibleSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedSubjectIds.includes(id));

    setSelectedSubjectIds((current) =>
      allVisibleSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])],
    );
  };

  const handleBulkDeleteSubjects = async () => {
    if (!selectedSubjectIds.length) return;
    const confirmed = window.confirm(
      `Delete ${selectedSubjectIds.length} selected subject(s)? Only actual SUBJECT records will be deleted. Default Subject Library records and student registration records will not be deleted. This action cannot be undone.`,
    );
    if (!confirmed) return;

    try {
      setBulkDeletingSubjects(true);
      setError("");
      setSuccess("");
      const response = await api.delete("/superadmin/subjects/bulk-delete", {
        data: { subjectIds: selectedSubjectIds },
      });
      const result = response.data || {};
      setSelectedSubjectIds([]);
      setSuccess(
        `Bulk delete completed: ${result.deleted || 0} deleted, ${result.skipped || 0} skipped, ${result.failed || 0} failed.`,
      );
      await loadPageData();
    } catch (err) {
      console.error("Bulk delete subjects error:", err.response?.data || err);
      setError(
        err.response?.data?.message || "Unable to delete selected subjects.",
      );
    } finally {
      setBulkDeletingSubjects(false);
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

      if (!response.data.success) {
        setError(response.data.message || "Failed to delete subject.");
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

  // ============================================================
  // DEFAULT SUBJECTS
  // ============================================================

  const handleAddDefaultSubjects = async () => {
    if (!defaultDepartmentId || !defaultAcademicYearId || !defaultSemesterId) {
      setLibraryError("Select department, academic year and semester.");
      return;
    }
    const selected = defaultLibrarySubjects.filter((item) =>
      selectedDefaultSubjects.includes(item.defaultSubjectId),
    );
    if (!selected.length) {
      setLibraryError("Select at least one library subject.");
      return;
    }
    const targetSemester = semesters.find(
      (item) => item.semesterId === defaultSemesterId,
    );
    const semesterNumber = Number(
      targetSemester?.semesterNumber ??
        targetSemester?.semester ??
        String(targetSemester?.name || "").match(/\d+/)?.[0],
    );
    if (!Number.isInteger(semesterNumber)) {
      setLibraryError(
        "The selected semester does not have a valid semester number.",
      );
      return;
    }
    const applicable = selected.filter(
      (item) =>
        item.departmentId === defaultDepartmentId &&
        Number(item.semester) === semesterNumber,
    );
    if (!applicable.length) {
      setLibraryError(
        `No selected library subjects match this department and Semester ${semesterNumber}.`,
      );
      return;
    }
    const existingCodes = new Set(
      subjects
        .filter(
          (item) =>
            item.departmentId === defaultDepartmentId &&
            item.academicYearId === defaultAcademicYearId &&
            item.semesterId === defaultSemesterId,
        )
        .map((item) => String(item.code || "").toUpperCase()),
    );
    const toCreate = applicable.filter(
      (item) => !existingCodes.has(String(item.code || "").toUpperCase()),
    );
    const duplicates = applicable.length - toCreate.length;
    if (!toCreate.length) {
      setLibraryError(
        `All selected subjects already exist (${duplicates} duplicates).`,
      );
      return;
    }
    try {
      setAddingDefaultSubjects(true);
      setLibraryError("");
      let created = 0,
        failed = 0;
      for (const item of toCreate) {
        const L = toNonNegativeNumber(item.lectureHours),
          T = toNonNegativeNumber(item.tutorialHours),
          P = toNonNegativeNumber(item.practicalHours);
        try {
          const response = await api.post("/superadmin/subjects", {
            code: String(item.code).trim().toUpperCase(),
            name: item.name,
            departmentId: defaultDepartmentId,
            academicYearId: defaultAcademicYearId,
            semesterId: defaultSemesterId,
            lectureHours: L,
            tutorialHours: T,
            practicalHours: P,
            ltp: `${L}-${T}-${P}`,
            credits: calculateCredits(L, T, P),
            type: item.type || "theory",
            status: "active",
          });
          if (response.data?.success) created++;
          else failed++;
        } catch (err) {
          console.error(
            "Default subject creation failed",
            item.code,
            err.response?.data || err,
          );
          failed++;
        }
      }
      setSuccess(
        `Default subjects added: ${created} created, ${duplicates} already existed, ${failed} failed.`,
      );
      setShowDefaultSubjects(false);
      setSelectedDefaultSubjects([]);
      await loadPageData();
    } catch (err) {
      setLibraryError(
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
                setDefaultDepartmentId("");
                setDefaultAcademicYearId("");
                setDefaultSemesterId("");
                setDefaultSearch("");
                setLibraryError("");
                setShowDefaultSubjects(true);
                loadDefaultLibrarySubjects();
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
          {[
            ["Total Subjects", subjects.length],
            ["Active Subjects", activeSubjects],
            ["Theory Subjects", theorySubjects],
            ["Practical Subjects", practicalSubjects],
          ].map(([label, value]) => (
            <div className="att-stat-card" key={label}>
              <div>
                <span className="att-stat-label">{label}</span>
                <h3 className="att-stat-value">{value}</h3>
              </div>

              <div className="att-stat-icon">
                <BookOpen size={22} />
              </div>
            </div>
          ))}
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

            {selectedSubjectIds.length > 0 && (
              <div className="att-toolbar">
                <span className="att-field-hint">
                  {selectedSubjectIds.length} selected
                </span>
                <button
                  type="button"
                  className="att-btn att-btn-danger"
                  onClick={handleBulkDeleteSubjects}
                  disabled={bulkDeletingSubjects}
                >
                  <Trash2 size={16} />
                  {bulkDeletingSubjects
                    ? "Deleting..."
                    : `Delete Selected (${selectedSubjectIds.length})`}
                </button>
              </div>
            )}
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
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Select all filtered subjects"
                        checked={
                          filteredSubjects.length > 0 &&
                          filteredSubjects.every((subject) =>
                            selectedSubjectIds.includes(subject.subjectId),
                          )
                        }
                        onChange={toggleAllFilteredSubjects}
                      />
                    </th>
                    <th>Code</th>
                    <th>Subject Name</th>
                    <th>Department</th>
                    <th>Semester</th>
                    <th>Academic Year</th>
                    <th>L - T - P</th>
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
                        <input
                          type="checkbox"
                          aria-label={`Select ${subject.name}`}
                          checked={selectedSubjectIds.includes(
                            subject.subjectId,
                          )}
                          onChange={() =>
                            toggleSubjectSelection(subject.subjectId)
                          }
                        />
                      </td>
                      <td>
                        <strong>{subject.code}</strong>
                      </td>

                      <td>{subject.name}</td>

                      <td>{getDepartmentName(subject)}</td>

                      <td>{getSemesterName(subject)}</td>

                      <td>{getAcademicYearName(subject)}</td>

                      <td>
                        {`${
                          subject.lectureHours ??
                          subject.lecture ??
                          subject.L ??
                          0
                        } - ${
                          subject.tutorialHours ??
                          subject.tutorial ??
                          subject.T ??
                          0
                        } - ${
                          subject.practicalHours ??
                          subject.practical ??
                          subject.P ??
                          0
                        }`}
                      </td>

                      <td>
                        {subject.credits ??
                          calculateCredits(
                            subject.lectureHours ??
                              subject.lecture ??
                              subject.L,
                            subject.tutorialHours ??
                              subject.tutorial ??
                              subject.T,
                            subject.practicalHours ??
                              subject.practical ??
                              subject.P,
                          )}
                      </td>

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

                  <p>Upload an Excel or CSV file to add multiple subjects.</p>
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
                  accept=".xlsx,.xls,.csv"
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
                    <FileSpreadsheet size={24} />
                    <strong>{bulkFile.name}</strong>

                    <div className="att-field-hint">
                      {(bulkFile.size / 1024).toFixed(2)} KB
                    </div>
                  </div>
                )}

                <p className="att-field-hint">
                  Template columns: Subject Code, Subject Name, Semester,
                  Credits and Type.
                </p>
              </div>

              <div
                className="att-toolbar"
                style={{
                  marginTop: 14,
                  justifyContent: "space-between",
                }}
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

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={handleBulkPreview}
                  disabled={bulkPreviewLoading || bulkImporting}
                >
                  <FileSpreadsheet size={16} />
                  {bulkPreviewLoading ? "Checking..." : "Preview"}
                </button>

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={handleBulkImport}
                  disabled={bulkPreviewLoading || bulkImporting}
                >
                  <FileSpreadsheet size={16} />
                  {bulkImporting ? "Importing..." : "Import"}
                </button>
              </div>

              {bulkPreview && (
                <div style={{ marginTop: 20 }}>
                  <div className="att-stats-grid">
                    {[
                      [
                        "Total",
                        bulkPreview.total ?? bulkPreview.rows?.length ?? 0,
                      ],
                      ["Valid", bulkPreview.valid ?? 0],
                      ["Duplicates", bulkPreview.duplicates ?? 0],
                      ["Invalid", bulkPreview.invalid ?? 0],
                    ].map(([label, value]) => (
                      <div className="att-stat-card" key={label}>
                        <div>
                          <span className="att-stat-label">{label}</span>
                          <h3 className="att-stat-value">{value}</h3>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="att-table-card" style={{ marginTop: 14 }}>
                    <div
                      className="att-table-container"
                      style={{
                        maxHeight: 300,
                        overflow: "auto",
                      }}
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
                              key={`${
                                row.row ?? row.rowNumber ?? index
                              }-${index}`}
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
                    style={{
                      marginTop: 14,
                      justifyContent: "flex-start",
                    }}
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

              {error && (
                <div className="att-alert att-alert-danger">
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              )}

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

                  {/* LECTURE HOURS */}

                  <div className="att-form-group">
                    <label className="att-label">Lecture Hours (L)</label>

                    <input
                      className="att-input"
                      type="number"
                      name="lectureHours"
                      min="0"
                      step="1"
                      value={form.lectureHours}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* TUTORIAL HOURS */}

                  <div className="att-form-group">
                    <label className="att-label">Tutorial Hours (T)</label>

                    <input
                      className="att-input"
                      type="number"
                      name="tutorialHours"
                      min="0"
                      step="1"
                      value={form.tutorialHours}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* PRACTICAL HOURS */}

                  <div className="att-form-group">
                    <label className="att-label">Practical Hours (P)</label>

                    <input
                      className="att-input"
                      type="number"
                      name="practicalHours"
                      min="0"
                      step="1"
                      value={form.practicalHours}
                      onChange={handleChange}
                      disabled={saving}
                      required
                    />
                  </div>

                  {/* CREDITS */}

                  <div className="att-form-group">
                    <label className="att-label">Calculated Credits</label>

                    <input
                      className="att-input"
                      type="number"
                      value={calculateCredits(
                        form.lectureHours,
                        form.tutorialHours,
                        form.practicalHours,
                      )}
                      readOnly
                      disabled
                    />

                    <p className="att-field-hint">Credits = L + T + (P ÷ 2)</p>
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
                      required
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

        {/* DATABASE-BACKED DEFAULT SUBJECT LIBRARY */}
        {showDefaultSubjects && (
          <div
            className="att-modal-overlay"
            onClick={() =>
              !addingDefaultSubjects && setShowDefaultSubjects(false)
            }
          >
            <div
              className="att-modal"
              style={{
                maxWidth: 1180,
                width: "96%",
                maxHeight: "92vh",
                overflowY: "auto",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="att-modal-header">
                <div>
                  <span className="att-eyebrow">ACADEMIC MANAGEMENT</span>
                  <h2>Default Subject Library</h2>
                  <p>
                    Manage reusable library subjects and add selected records to
                    an academic semester.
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
              {libraryError && (
                <div className="att-alert att-alert-danger">
                  <AlertCircle size={18} />
                  <span>{libraryError}</span>
                </div>
              )}
              <div
                className="att-toolbar"
                style={{ justifyContent: "space-between", flexWrap: "wrap" }}
              >
                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={() => openLibraryForm()}
                >
                  <Plus size={16} /> Add Library Subject
                </button>
                <div className="att-toolbar" style={{ flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() =>
                      downloadLibraryFile(
                        "/superadmin/default-subjects/import/template",
                        "Acadlyx_Default_Subject_Library_Template.xlsx",
                      ).catch((e) => setLibraryError(e.message))
                    }
                  >
                    <Download size={16} /> Template
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() =>
                      downloadLibraryFile(
                        "/superadmin/default-subjects/export?format=xlsx",
                        "Acadlyx_Default_Subject_Library.xlsx",
                      ).catch((e) => setLibraryError(e.message))
                    }
                  >
                    <Download size={16} /> Export XLSX
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() =>
                      downloadLibraryFile(
                        "/superadmin/default-subjects/export?format=csv",
                        "Acadlyx_Default_Subject_Library.csv",
                      ).catch((e) => setLibraryError(e.message))
                    }
                  >
                    <Download size={16} /> Export CSV
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={loadDefaultLibrarySubjects}
                    disabled={defaultLibraryLoading}
                  >
                    <RefreshCw size={16} /> Refresh
                  </button>
                </div>
              </div>
              <div className="att-form-group" style={{ marginTop: 14 }}>
                <label className="att-label">
                  Import Excel / CSV into Library
                </label>
                <div className="att-toolbar" style={{ flexWrap: "wrap" }}>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={(e) => {
                      setLibraryFile(e.target.files?.[0] || null);
                      setLibraryPreview(null);
                    }}
                  />
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={previewLibraryImport}
                    disabled={!libraryFile || libraryImportBusy}
                  >
                    {" "}
                    {libraryImportBusy ? "Checking..." : "Preview Import"}
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-primary"
                    onClick={importLibraryFile}
                    disabled={
                      !libraryPreview ||
                      libraryPreview.valid < 1 ||
                      libraryImportBusy
                    }
                  >
                    Import Valid Rows
                  </button>
                </div>
                {libraryPreview && (
                  <p className="att-field-hint">
                    Preview: {libraryPreview.total} total ·{" "}
                    {libraryPreview.valid} valid · {libraryPreview.duplicates}{" "}
                    duplicates · {libraryPreview.invalid} invalid ·{" "}
                    {libraryPreview.skipped} skipped
                  </p>
                )}
              </div>
              {libraryPreview?.rows?.length > 0 && (
                <div
                  className="att-table-container"
                  style={{ maxHeight: 180, overflow: "auto", marginTop: 8 }}
                >
                  <table className="att-table">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Code</th>
                        <th>Name</th>
                        <th>Status</th>
                        <th>Errors</th>
                      </tr>
                    </thead>
                    <tbody>
                      {libraryPreview.rows.map((r, i) => (
                        <tr key={`${r.row}-${i}`}>
                          <td>{r.row}</td>
                          <td>{r.code}</td>
                          <td>{r.name}</td>
                          <td>{r.status}</td>
                          <td>
                            {Array.isArray(r.errors)
                              ? r.errors.join("; ")
                              : r.errors || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="att-form-grid" style={{ marginTop: 18 }}>
                <div className="att-form-group">
                  <label className="att-label">Search library</label>
                  <input
                    className="att-input"
                    value={defaultSearch}
                    onChange={(e) => setDefaultSearch(e.target.value)}
                    placeholder="Search code or subject name"
                  />
                </div>
                <div className="att-form-group">
                  <label className="att-label">Department</label>
                  <select
                    className="att-select"
                    value={defaultDepartmentFilter}
                    onChange={(e) => setDefaultDepartmentFilter(e.target.value)}
                  >
                    <option value="">All departments</option>
                    {departments.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        {d.code ? `${d.code} - ${d.name}` : d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Semester</label>
                  <select
                    className="att-select"
                    value={defaultSemesterFilter}
                    onChange={(e) => setDefaultSemesterFilter(e.target.value)}
                  >
                    <option value="">All semesters</option>
                    {Array.from({ length: 8 }, (_, i) => String(i + 1)).map(
                      (n) => (
                        <option key={n} value={n}>
                          Semester {n}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Type</label>
                  <select
                    className="att-select"
                    value={defaultTypeFilter}
                    onChange={(e) => setDefaultTypeFilter(e.target.value)}
                  >
                    <option value="">All types</option>
                    <option value="theory">Theory</option>
                    <option value="practical">Practical</option>
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Category</label>
                  <select
                    className="att-select"
                    value={defaultCategoryFilter}
                    onChange={(e) => setDefaultCategoryFilter(e.target.value)}
                  >
                    <option value="">All categories</option>
                    <option value="compulsory">Compulsory</option>
                    <option value="elective">Elective</option>
                  </select>
                </div>
              </div>
              <div
                className="att-table-container"
                style={{ maxHeight: 330, overflow: "auto", marginTop: 12 }}
              >
                {defaultLibraryLoading ? (
                  <div className="att-empty-state">
                    <RefreshCw size={26} />
                    <p>Loading library records...</p>
                  </div>
                ) : filteredDefaultLibrarySubjects.length === 0 ? (
                  <div className="att-empty-state">
                    <BookOpen size={32} />
                    <p>No Default Subject Library records found.</p>
                  </div>
                ) : (
                  <table className="att-table">
                    <thead>
                      <tr>
                        <th>Select</th>
                        <th>Code</th>
                        <th>Subject</th>
                        <th>Department</th>
                        <th>Semester</th>
                        <th>L-T-P</th>
                        <th>Type</th>
                        <th>Category</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDefaultLibrarySubjects.map((item) => {
                        const checked = selectedDefaultSubjects.includes(
                          item.defaultSubjectId,
                        );
                        const dept = departments.find(
                          (d) => d.departmentId === item.departmentId,
                        );
                        return (
                          <tr key={item.defaultSubjectId}>
                            <td>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setSelectedDefaultSubjects((prev) =>
                                    checked
                                      ? prev.filter(
                                          (id) => id !== item.defaultSubjectId,
                                        )
                                      : [...prev, item.defaultSubjectId],
                                  )
                                }
                              />
                            </td>
                            <td>
                              <strong>{item.code}</strong>
                            </td>
                            <td>{item.name}</td>
                            <td>{dept?.name || item.departmentId}</td>
                            <td>{item.semester}</td>
                            <td>
                              {item.lectureHours ?? 0}-{item.tutorialHours ?? 0}
                              -{item.practicalHours ?? 0}
                            </td>
                            <td>{item.type}</td>
                            <td>{item.category}</td>
                            <td>{item.status}</td>
                            <td>
                              <div className="att-toolbar">
                                <button
                                  type="button"
                                  className="att-btn att-btn-secondary"
                                  title="Edit library subject"
                                  onClick={() => openLibraryForm(item)}
                                >
                                  <Pencil size={14} />
                                </button>
                                <button
                                  type="button"
                                  className="att-btn att-btn-danger"
                                  title="Delete library subject"
                                  onClick={() => deleteLibrarySubject(item)}
                                >
                                  <Trash2 size={14} />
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
              <style>{`
                .copy-subject-section {
                  margin-top: 24px;
                  padding: 22px 24px;
                  border: 1px solid #e2e8f0;
                  border-radius: 14px;
                  background: #f8fafc;
                  width: 100%;
                  box-sizing: border-box;
                }
                .copy-subject-heading h3 {
                  margin: 0 0 7px;
                  color: #1e293b;
                  font-size: 20px;
                  line-height: 1.35;
                  font-weight: 700;
                }
                .copy-subject-heading p {
                  margin: 0 0 20px;
                  color: #64748b;
                  font-size: 14px;
                  line-height: 1.55;
                }
                .copy-subject-grid {
                  display: grid;
                  grid-template-columns: repeat(2, minmax(0, 1fr));
                  gap: 18px 20px;
                  align-items: end;
                }
                .copy-subject-grid .att-form-group { min-width: 0; margin: 0; }
                .copy-subject-grid .att-select { width: 100%; min-width: 0; }
                .copy-subject-actions {
                  display: flex;
                  justify-content: flex-end;
                  align-items: center;
                  flex-wrap: wrap;
                  gap: 12px;
                  margin-top: 22px;
                  padding-top: 18px;
                  border-top: 1px solid #e2e8f0;
                }
                @media (max-width: 650px) {
                  .copy-subject-section { padding: 16px; }
                  .copy-subject-grid { grid-template-columns: minmax(0, 1fr); gap: 14px; }
                  .copy-subject-actions { flex-direction: column-reverse; align-items: stretch; }
                  .copy-subject-actions .att-btn { width: 100%; justify-content: center; }
                }
              `}</style>
              <div className="copy-subject-section">
                <div className="copy-subject-heading">
                  <h3>Copy Library Subjects into Academic Subjects</h3>
                  <p>
                    Library semester numbers (1–8) are matched to the selected
                    academic semester number. Library records remain separate.
                  </p>
                </div>
                <div className="copy-subject-grid">
                  <div className="att-form-group">
                    <label className="att-label">Target Department</label>
                    <select
                      className="att-select"
                      value={defaultDepartmentId}
                      onChange={(e) => setDefaultDepartmentId(e.target.value)}
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d.departmentId} value={d.departmentId}>
                          {d.name || d.departmentId}
                        </option>
                      ))}
                    </select>
                  </div>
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
                      <option value="">Select academic year</option>
                      {academicYears
                        .filter((y) => y.status === "active" || !y.status)
                        .map((y) => (
                          <option
                            key={y.academicYearId}
                            value={y.academicYearId}
                          >
                            {y.name ||
                              y.year ||
                              y.academicYear ||
                              y.academicYearId}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Target Semester</label>
                    <select
                      className="att-select"
                      value={defaultSemesterId}
                      onChange={(e) => setDefaultSemesterId(e.target.value)}
                    >
                      <option value="">Select semester</option>
                      {semesters
                        .filter(
                          (x) =>
                            !defaultAcademicYearId ||
                            x.academicYearId === defaultAcademicYearId,
                        )
                        .map((x) => (
                          <option key={x.semesterId} value={x.semesterId}>
                            {x.name ||
                              `Semester ${x.semesterNumber ?? x.semester ?? ""}`}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
                <div className="copy-subject-actions">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() => setShowDefaultSubjects(false)}
                    disabled={addingDefaultSubjects}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="att-btn att-btn-primary"
                    onClick={handleAddDefaultSubjects}
                    disabled={
                      addingDefaultSubjects ||
                      !selectedDefaultSubjects.length ||
                      !defaultDepartmentId ||
                      !defaultAcademicYearId ||
                      !defaultSemesterId
                    }
                  >
                    {addingDefaultSubjects
                      ? "Adding..."
                      : `Add ${selectedDefaultSubjects.length} Selected Subject(s)`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {showLibraryForm && (
          <div
            className="att-modal-overlay"
            onClick={() => !librarySaving && setShowLibraryForm(false)}
          >
            <div className="att-modal" onClick={(e) => e.stopPropagation()}>
              <div className="att-modal-header">
                <div>
                  <h2>
                    {libraryEditingId
                      ? "Edit Library Subject"
                      : "Add Library Subject"}
                  </h2>
                  <p>This record is stored in Default Subject Library only.</p>
                </div>
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={() => setShowLibraryForm(false)}
                  disabled={librarySaving}
                >
                  <X size={18} />
                </button>
              </div>
              {libraryError && (
                <div className="att-alert att-alert-danger">{libraryError}</div>
              )}
              <form onSubmit={saveLibrarySubject}>
                <div className="att-form-grid">
                  <div className="att-form-group">
                    <label className="att-label">Subject Code</label>
                    <input
                      className="att-input"
                      value={libraryForm.code}
                      onChange={(e) =>
                        setLibraryForm((p) => ({ ...p, code: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Subject Name</label>
                    <input
                      className="att-input"
                      value={libraryForm.name}
                      onChange={(e) =>
                        setLibraryForm((p) => ({ ...p, name: e.target.value }))
                      }
                      required
                    />
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Department</label>
                    <select
                      className="att-select"
                      value={libraryForm.departmentId}
                      onChange={(e) =>
                        setLibraryForm((p) => ({
                          ...p,
                          departmentId: e.target.value,
                        }))
                      }
                      required
                    >
                      <option value="">Select department</option>
                      {departments.map((d) => (
                        <option key={d.departmentId} value={d.departmentId}>
                          {d.name || d.departmentId}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Library Semester</label>
                    <select
                      className="att-select"
                      value={libraryForm.semester}
                      onChange={(e) =>
                        setLibraryForm((p) => ({
                          ...p,
                          semester: e.target.value,
                        }))
                      }
                    >
                      {Array.from({ length: 8 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          Semester {n}
                        </option>
                      ))}
                    </select>
                  </div>
                  {[
                    ["lectureHours", "Lecture Hours"],
                    ["tutorialHours", "Tutorial Hours"],
                    ["practicalHours", "Practical Hours"],
                  ].map(([key, label]) => (
                    <div className="att-form-group" key={key}>
                      <label className="att-label">{label}</label>
                      <input
                        className="att-input"
                        type="number"
                        min="0"
                        step="1"
                        value={libraryForm[key]}
                        onChange={(e) =>
                          setLibraryForm((p) => ({
                            ...p,
                            [key]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}
                  <div className="att-form-group">
                    <label className="att-label">Type</label>
                    <select
                      className="att-select"
                      value={libraryForm.type}
                      onChange={(e) =>
                        setLibraryForm((p) => ({ ...p, type: e.target.value }))
                      }
                    >
                      <option value="theory">Theory</option>
                      <option value="practical">Practical</option>
                    </select>
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Category</label>
                    <select
                      className="att-select"
                      value={libraryForm.category}
                      onChange={(e) =>
                        setLibraryForm((p) => ({
                          ...p,
                          category: e.target.value,
                        }))
                      }
                    >
                      <option value="compulsory">Compulsory</option>
                      <option value="elective">Elective</option>
                    </select>
                  </div>
                  <div className="att-form-group">
                    <label className="att-label">Status</label>
                    <select
                      className="att-select"
                      value={libraryForm.status}
                      onChange={(e) =>
                        setLibraryForm((p) => ({
                          ...p,
                          status: e.target.value,
                        }))
                      }
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                  <div
                    className="att-form-group"
                    style={{ gridColumn: "1 / -1" }}
                  >
                    <label className="att-label">Description</label>
                    <textarea
                      className="att-input"
                      rows="3"
                      value={libraryForm.description}
                      onChange={(e) =>
                        setLibraryForm((p) => ({
                          ...p,
                          description: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>
                <div className="att-modal-footer">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={() => setShowLibraryForm(false)}
                    disabled={librarySaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="att-btn att-btn-primary"
                    disabled={librarySaving}
                  >
                    {librarySaving
                      ? "Saving..."
                      : libraryEditingId
                        ? "Update Library Subject"
                        : "Save Library Subject"}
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

export default Subjects;
