import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Users,
  User,
  Search,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  X,
  FileSpreadsheet,
  Loader2,
  GraduationCap,
  ClipboardList,
  Settings,
  Plus,
  Edit,
  Lock,
  Unlock,
  Calendar,
  Save,
  FileDown,
  Download,
  BarChart3,
  Filter,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";


const API_URL = (
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000"
).replace(/\/$/, "");

// The Subjects page is the master source for subject type and category.
// Keep the same normalization here so registration always reads the saved values.
const normalizeSubject = (subject) => {
  const rawCategory =
    subject?.category ??
    subject?.subjectCategory ??
    subject?.subject_category ??
    subject?.category_type;

  let category = String(rawCategory || "")
    .trim()
    .toLowerCase();
  if (!["compulsory", "elective"].includes(category)) {
    if (subject?.isElective === true || subject?.is_elective === true) {
      category = "elective";
    } else if (
      subject?.isElective === false ||
      subject?.is_elective === false
    ) {
      category = "compulsory";
    } else if (
      String(subject?.type || "")
        .trim()
        .toLowerCase() === "elective"
    ) {
      category = "elective";
    } else {
      category = "compulsory";
    }
  }

  const rawType = String(subject?.type || subject?.subjectType || "theory")
    .trim()
    .toLowerCase();
  const type = ["theory", "practical"].includes(rawType) ? rawType : "theory";

  return {
    ...subject,
    type,
    category,
    subjectCategory: category,
    isElective: category === "elective",
  };
};

const tabs = [
  { id: "individual", label: "Individual Assignment", icon: User },
  { id: "bulk", label: "Bulk Assignment", icon: Users },
  { id: "excel", label: "Excel Import", icon: FileSpreadsheet },
  { id: "settings", label: "Registration Settings", icon: Settings },
];

const emptyConfig = {
  sectionId: "",
  academicYearId: "",
  semesterId: "",
  compulsorySubjectIds: [],
  electiveSubjectIds: [],
  registrationStartDate: "",
  registrationEndDate: "",
  status: "draft",
  locked: false,
  allowStudentModification: true,
};

export default function SubjectRegistration() {
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState("semester");
  const [selectedSemesterId, setSelectedSemesterId] = useState("");
  const [subjectTableSearch, setSubjectTableSearch] = useState("");
  const [subjectCourseFilter, setSubjectCourseFilter] = useState("all");
  const [subjectDepartmentFilter, setSubjectDepartmentFilter] = useState("all");

  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [departmentsData, setDepartmentsData] = useState([]);
  const [coursesData, setCoursesData] = useState([]);
  const [sectionsData, setSectionsData] = useState([]);
  const [academicYearsData, setAcademicYearsData] = useState([]);
  const [semestersData, setSemestersData] = useState([]);

  const [selectedStudent, setSelectedStudent] = useState("");
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [selectedSubjects, setSelectedSubjects] = useState([]);

  const [search, setSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [excelFile, setExcelFile] = useState(null);

  // Registration configuration states
  const [showConfigForm, setShowConfigForm] = useState(false);
  const [editingConfigId, setEditingConfigId] = useState(null);
  const [configForm, setConfigForm] = useState(emptyConfig);
  const [bulkConfigForm, setBulkConfigForm] = useState({
    courseId: "",
    departmentId: "",
    academicYearId: "",
    registrationStartDate: "",
    registrationEndDate: "",
  });
  const [bulkConfigResult, setBulkConfigResult] = useState(null);
  const [bulkConfigLoading, setBulkConfigLoading] = useState(false);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState("");
  const [selectedCourseId, setSelectedCourseId] = useState("");
  // Department quick-filter is separate from the Academic Details dropdown.
  const [selectedFilterDepartmentId, setSelectedFilterDepartmentId] =
    useState("");
  const [showSubjectTable, setShowSubjectTable] = useState(false);
  // Separate selection for configuration allocation (not student assignment).
  const [allocationSelectedIds, setAllocationSelectedIds] = useState([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [pendingAllocationCategory, setPendingAllocationCategory] =
    useState("compulsory");

  const role = user?.role?.toLowerCase();

  const isAdmin = role === "admin" || role === "super_admin";

  // REGISTRATION REPORT STATES
  const [reportSearch, setReportSearch] = useState("");
  const [reportStatus, setReportStatus] = useState("all");
  const [reportSubjectType, setReportSubjectType] = useState("all");
  const [reportCourse, setReportCourse] = useState("all");
  const [reportSection, setReportSection] = useState("all");

  // =========================================================
  // API HELPER
  // =========================================================

  const apiRequest = async (endpoint, options = {}) => {
    const token = localStorage.getItem("token");

    if (!token) {
      throw new Error("Authentication token not found. Please log in again.");
    }

    const requestHeaders = {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`,
    };

    if (
      options.body &&
      !requestHeaders["Content-Type"] &&
      !requestHeaders["content-type"]
    ) {
      requestHeaders["Content-Type"] = "application/json";
    }

    let response;

    try {
      response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: requestHeaders,
      });
    } catch (networkError) {
      throw new Error(
        `Cannot connect to Acadlyx backend (${API_URL}). ${networkError.message}`,
      );
    }

    const contentType = response.headers.get("content-type") || "";

    const data = contentType.includes("application/json")
      ? await response.json().catch(() => ({}))
      : { message: await response.text().catch(() => "") };

    if (!response.ok) {
      throw new Error(
        data.message ||
          data.error ||
          data.msg ||
          `Request failed (${response.status})`,
      );
    }

    return data;
  };
  // =========================================================
  // LOAD DATA
  // =========================================================

  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      if (isAdmin) {
        const studentResponse = await apiRequest(
          "/subject-registration/students",
        );

        setStudents(studentResponse.students || []);

        const subjectResponse = await apiRequest("/superadmin/subjects");

        const subjectList = Array.isArray(subjectResponse)
          ? subjectResponse
          : Array.isArray(subjectResponse.subjects)
            ? subjectResponse.subjects
            : Array.isArray(subjectResponse.data)
              ? subjectResponse.data
              : Array.isArray(subjectResponse.data?.subjects)
                ? subjectResponse.data.subjects
                : [];

        setSubjects(subjectList.map(normalizeSubject));

        const registrationResponse = await apiRequest("/subject-registration/");

        setRegistrations(
          registrationResponse.registrations || registrationResponse.data || [],
        );

        // Fetch academic master data directly from backend APIs. These dropdowns must not
        // be inferred from student/subject records because those records may be incomplete.
        const masterEndpoints = [
          "/superadmin/departments",
          "/superadmin/courses",
          "/superadmin/sections",
          "/superadmin/academic-years",
          "/superadmin/semesters",
        ];
        // Load each master endpoint independently. A failure in (for example)
        // the sections endpoint must not prevent the other dropdowns from loading.
        const masterResults = await Promise.allSettled(
          masterEndpoints.map((endpoint) => apiRequest(endpoint)),
        );

        const extractList = (result, keys) => {
          if (result.status !== "fulfilled") return [];
          const response = result.value;
          if (Array.isArray(response)) return response;
          for (const key of keys) {
            if (Array.isArray(response?.[key])) return response[key];
            if (Array.isArray(response?.data?.[key])) return response.data[key];
          }
          if (Array.isArray(response?.data)) return response.data;
          if (Array.isArray(response?.items)) return response.items;
          if (Array.isArray(response?.result)) return response.result;
          return [];
        };

        setDepartmentsData(extractList(masterResults[0], ["departments"]));
        setCoursesData(extractList(masterResults[1], ["courses"]));
        setSectionsData(extractList(masterResults[2], ["sections", "items"]));
        setAcademicYearsData(
          extractList(masterResults[3], [
            "academicYears",
            "academic_years",
            "years",
          ]),
        );
        setSemestersData(extractList(masterResults[4], ["semesters"]));

        if (masterResults[2].status === "rejected") {
          console.error("Unable to load sections:", masterResults[2].reason);
          setError(
            `Sections could not be loaded: ${masterResults[2].reason?.message || "Check the sections API and permissions."}`,
          );
        } else if (
          extractList(masterResults[2], ["sections", "items"]).length === 0
        ) {
          console.warn(
            "Sections API returned no section records.",
            masterResults[2].value,
          );
        }

        await loadConfigs();
      } else {
        const response = await apiRequest("/subject-registration/my-subjects");

        setRegistrations(
          response.registrations || response.subjects || response.data || [],
        );
      }
    } catch (err) {
      setError(err.message || "Unable to load subject registration data.");
    } finally {
      setLoading(false);
    }
  };

  const loadConfigs = async () => {
    try {
      const response = await apiRequest("/subject-registration/config");
      const list = Array.isArray(response?.configs)
        ? response.configs
        : Array.isArray(response?.data?.configs)
          ? response.data.configs
          : Array.isArray(response?.data)
            ? response.data
            : [];

      // Normalize IDs and boolean lock values so action buttons work for
      // both current and older configuration records.
      setConfigs(
        list.map((config) => ({
          ...config,
          configId: config.configId || config.id || config.registrationConfigId,
          locked:
            config.locked === true ||
            String(config.locked).toLowerCase() === "true",
          status: String(config.status || "draft").toLowerCase(),
        })),
      );
    } catch (err) {
      console.error("Unable to load registration configurations:", err);
      setError(err.message || "Unable to load registration configurations.");
      setConfigs([]);
    }
  };

  useEffect(() => {
    loadData();

    const handleWindowFocus = () => {
      loadData();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadData();
      }
    };

    window.addEventListener("focus", handleWindowFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", handleWindowFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // =========================================================
  // DATA HELPERS
  // =========================================================

  const getId = (item, keys) => {
    for (const key of keys) {
      if (item?.[key] !== undefined && item?.[key] !== null) {
        return String(item[key]);
      }
    }

    return "";
  };

  const getName = (item, keys) => {
    for (const key of keys) {
      if (item?.[key]) return item[key];
    }

    return "Unnamed";
  };

  const getSubjectId = (subject) => getId(subject, ["subjectId", "id"]);
  const isUuid = (value) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      String(value || ""),
    );
  const readableYear = (value, fallback) => {
    const text = String(value || "").trim();
    if (!text || isUuid(text)) return fallback;
    if (/^\d{4}$/.test(text)) return `${text}–${Number(text) + 1}`;
    return text.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const getSubjectName = (subject) =>
    getName(subject, ["name", "subjectName", "title"]);

  const getSubjectCode = (subject) => getName(subject, ["code", "subjectCode"]);

  // Subject TYPE and CATEGORY are separate concepts:
  // type = theory/practical; category = compulsory/elective.
  const getSubjectType = (subject) => {
    const value = String(
      subject?.type ??
        subject?.subjectType ??
        subject?.subject_type ??
        "theory",
    )
      .trim()
      .toLowerCase();

    // Support legacy records that incorrectly stored "elective" in type.
    return value === "elective" || !["theory", "practical"].includes(value)
      ? "theory"
      : value;
  };

  const getSubjectCategory = (subject) => {
    if (!subject) return "compulsory";

    const value =
      subject.category ??
      subject.subjectCategory ??
      subject.subject_category ??
      subject.category_type;

    if (value !== undefined && value !== null && String(value).trim()) {
      const normalized = String(value).trim().toLowerCase();
      if (["elective", "optional", "elective subject"].includes(normalized))
        return "elective";
      if (
        ["compulsory", "mandatory", "core", "compulsory subject"].includes(
          normalized,
        )
      )
        return "compulsory";
    }

    if (
      subject.isElective === true ||
      subject.is_elective === true ||
      subject.elective === true
    )
      return "elective";
    if (subject.isElective === false || subject.is_elective === false)
      return "compulsory";

    // Compatibility with old records where type was incorrectly "elective".
    if (
      String(subject.type || "")
        .trim()
        .toLowerCase() === "elective"
    )
      return "elective";

    return "compulsory";
  };

  // Always prefer the live master subject record. This ensures changes made on
  // the Subjects page are reflected here without relying on old registration snapshots.
  const getLinkedSubject = (registration) => {
    const linkedSubjectId = String(
      registration?.subjectId ?? registration?.subject_id ?? "",
    );
    return subjects.find(
      (subject) => getSubjectId(subject) === linkedSubjectId,
    );
  };

  const getRegistrationCategory = (registration) => {
    const linkedSubject = getLinkedSubject(registration);
    if (linkedSubject) return getSubjectCategory(linkedSubject);

    const value =
      registration?.category ??
      registration?.subjectCategory ??
      registration?.subject_category;
    if (value !== undefined && value !== null && String(value).trim()) {
      const normalized = String(value).trim().toLowerCase();
      if (normalized.includes("elective")) return "elective";
      if (normalized.includes("compulsory") || normalized.includes("mandatory"))
        return "compulsory";
    }
    if (registration?.isElective === true || registration?.is_elective === true)
      return "elective";

    const legacy = String(
      registration?.subjectType ??
        registration?.subject_type ??
        registration?.type ??
        "",
    )
      .trim()
      .toLowerCase();
    if (legacy.includes("elective")) return "elective";
    if (legacy.includes("compulsory") || legacy.includes("mandatory"))
      return "compulsory";
    return "unknown";
  };

  const getRegistrationType = (registration) => {
    const linkedSubject = getLinkedSubject(registration);
    if (linkedSubject) return getSubjectType(linkedSubject);

    const value = String(
      registration?.subjectAcademicType ??
        registration?.subject_academic_type ??
        registration?.type ??
        "",
    )
      .trim()
      .toLowerCase();
    return ["theory", "practical"].includes(value) ? value : "—";
  };

  const getCourseId = (item) => getId(item, ["courseId", "course_id"]);

  const getSectionId = (item) => getId(item, ["sectionId", "section_id"]);

  const getAcademicYearId = (item) =>
    getId(item, ["academicYearId", "academic_year_id"]);

  const getSemesterId = (item) => getId(item, ["semesterId", "semester_id"]);

  // =========================================================
  // FILTER STUDENTS
  // =========================================================

  const filteredStudents = useMemo(() => {
    const value = studentSearch.toLowerCase().trim();

    if (!value) return students;

    return students.filter((student) => {
      return (
        student.name?.toLowerCase().includes(value) ||
        student.rollNumber?.toLowerCase().includes(value) ||
        student.admissionNumber?.toLowerCase().includes(value)
      );
    });
  }, [students, studentSearch]);

  // =========================================================
  // FILTER REGISTRATIONS
  // =========================================================

  const filteredRegistrations = useMemo(() => {
    const value = search.toLowerCase().trim();

    if (!value) return registrations;

    return registrations.filter((registration) => {
      return (
        registration.studentName?.toLowerCase().includes(value) ||
        registration.rollNumber?.toLowerCase().includes(value) ||
        registration.subjectName?.toLowerCase().includes(value) ||
        registration.subjectCode?.toLowerCase().includes(value)
      );
    });
  }, [registrations, search]);

  // =========================================================
  // REGISTRATION REPORT FILTERS
  // =========================================================

  const reportRegistrations = useMemo(() => {
    return (registrations || []).filter((registration) => {
      const searchValue = reportSearch.toLowerCase().trim();

      const studentName =
        registration.studentName || registration.student_name || "";
      const rollNumber =
        registration.rollNumber || registration.roll_number || "";
      const subjectName =
        registration.subjectName || registration.subject_name || "";
      const subjectCode =
        registration.subjectCode || registration.subject_code || "";
      const registrationStatus =
        registration.registrationStatus ||
        registration.registration_status ||
        registration.status ||
        "";
      const subjectCategory = getRegistrationCategory(registration);

      const searchMatch =
        !searchValue ||
        String(studentName).toLowerCase().includes(searchValue) ||
        String(rollNumber).toLowerCase().includes(searchValue) ||
        String(subjectName).toLowerCase().includes(searchValue) ||
        String(subjectCode).toLowerCase().includes(searchValue);

      const statusMatch =
        reportStatus === "all" ||
        String(registrationStatus).toLowerCase() === reportStatus.toLowerCase();

      const typeMatch =
        reportSubjectType === "all" || subjectCategory === reportSubjectType;

      const courseId = String(
        registration.courseId || registration.course_id || "",
      );
      const sectionId = String(
        registration.sectionId || registration.section_id || "",
      );

      const courseMatch =
        reportCourse === "all" || courseId === String(reportCourse);
      const sectionMatch =
        reportSection === "all" || sectionId === String(reportSection);

      return (
        searchMatch && statusMatch && typeMatch && courseMatch && sectionMatch
      );
    });
  }, [
    registrations,
    reportSearch,
    reportStatus,
    reportSubjectType,
    reportCourse,
    reportSection,
  ]);

  // =========================================================
  // REPORT ANALYTICS
  // =========================================================

  const reportStats = useMemo(() => {
    const totalRegistrations = reportRegistrations.length;
    const compulsoryCount = reportRegistrations.filter(
      (item) => getRegistrationCategory(item) === "compulsory",
    ).length;
    const electiveCount = reportRegistrations.filter(
      (item) => getRegistrationCategory(item) === "elective",
    ).length;
    const uniqueStudents = new Set(
      reportRegistrations
        .map((item) => item.studentId || item.student_id)
        .filter(Boolean),
    ).size;

    return {
      totalRegistrations,
      compulsoryCount,
      electiveCount,
      uniqueStudents,
    };
  }, [reportRegistrations]);

  // =========================================================
  // EXPORT REGISTRATION REPORT
  // =========================================================

  const exportRegistrationReport = () => {
    if (!reportRegistrations || reportRegistrations.length === 0) {
      setError("No registration data available to export.");
      return;
    }

    const headers = [
      "Student Name",
      "Roll Number",
      "Subject Name",
      "Subject Code",
      "Subject Type",
      "Subject Category",
      "Registration Status",
    ];
    const rows = reportRegistrations.map((registration) => [
      registration.studentName || registration.student_name || "",
      registration.rollNumber || registration.roll_number || "",
      registration.subjectName || registration.subject_name || "",
      registration.subjectCode || registration.subject_code || "",
      getRegistrationType(registration),
      getRegistrationCategory(registration),
      registration.registrationStatus ||
        registration.registration_status ||
        registration.status ||
        "",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `subject-registration-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSuccess("Registration report exported successfully.");
  };

  // =========================================================
  // STUDENT SELECTION
  // =========================================================

  const toggleStudent = (studentId) => {
    setSelectedStudents((previous) =>
      previous.includes(studentId)
        ? previous.filter((id) => id !== studentId)
        : [...previous, studentId],
    );
  };

  const selectAllStudents = () => {
    if (selectedStudents.length === filteredStudents.length) {
      setSelectedStudents([]);
    } else {
      setSelectedStudents(filteredStudents.map((student) => student.studentId));
    }
  };

  // =========================================================
  // SUBJECT SELECTION
  // =========================================================

  const toggleSubject = (subjectId) => {
    setSelectedSubjects((previous) =>
      previous.includes(subjectId)
        ? previous.filter((id) => id !== subjectId)
        : [...previous, subjectId],
    );
  };

  // =========================================================
  // INDIVIDUAL ASSIGNMENT
  // =========================================================

  const assignIndividual = async () => {
    if (!selectedStudent) {
      setError("Please select a student.");
      return;
    }

    if (selectedSubjects.length === 0) {
      setError("Please select at least one subject.");
      return;
    }
    const invalidSubject = selectedSubjects.find(
      (id) =>
        !compulsorySubjects.some((subject) => getSubjectId(subject) === id),
    );
    if (invalidSubject) {
      setError(
        "Only compulsory subjects can be assigned through this screen. Configure electives in Registration Settings.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      let successful = 0;

      for (const subjectId of selectedSubjects) {
        await apiRequest("/subject-registration/compulsory", {
          method: "POST",
          body: JSON.stringify({
            studentId: selectedStudent,
            subjectId,
          }),
        });

        successful++;
      }

      setSuccess(`${successful} subject(s) assigned successfully.`);

      setSelectedSubjects([]);
      setSelectedStudent("");

      await loadData();
    } catch (err) {
      setError(err.message || "Assignment failed.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // BULK ASSIGNMENT
  // =========================================================

  const assignBulk = async () => {
    if (selectedStudents.length === 0) {
      setError("Please select at least one student.");
      return;
    }

    if (selectedSubjects.length === 0) {
      setError("Please select at least one subject.");
      return;
    }
    const invalidSubject = selectedSubjects.find(
      (id) =>
        !compulsorySubjects.some((subject) => getSubjectId(subject) === id),
    );
    if (invalidSubject) {
      setError(
        "Only compulsory subjects can be assigned through this screen. Configure electives in Registration Settings.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiRequest(
        "/subject-registration/compulsory/bulk",
        {
          method: "POST",
          body: JSON.stringify({
            studentIds: selectedStudents,
            subjectIds: selectedSubjects,
          }),
        },
      );

      setSuccess(
        response.message ||
          `Assignment completed for ${selectedStudents.length} students.`,
      );

      setSelectedStudents([]);
      setSelectedSubjects([]);

      await loadData();
    } catch (err) {
      setError(err.message || "Bulk assignment failed.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // CANCEL REGISTRATION
  // =========================================================

  const cancelRegistration = async (registrationId) => {
    if (!window.confirm("Are you sure you want to cancel this registration?")) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      await apiRequest(`/subject-registration/${registrationId}/cancel`, {
        method: "PUT",
      });

      setSuccess("Registration cancelled successfully.");

      await loadData();
    } catch (err) {
      setError(err.message || "Unable to cancel registration.");
    }
  };

  // =========================================================
  // EXCEL FILE
  // =========================================================

  const handleExcelFile = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.name.endsWith(".xlsx") && !file.name.endsWith(".xls")) {
      setError("Please select a valid Excel file.");
      return;
    }

    setExcelFile(file);
    setError("");
    setSuccess("");
  };

  // =========================================================
  // REGISTRATION CONFIGURATION
  // =========================================================

  const generateAllSectionConfigs = async () => {
    const {
      courseId,
      departmentId,
      academicYearId,
      registrationStartDate,
      registrationEndDate,
    } = bulkConfigForm;
    if (!courseId || !departmentId || !academicYearId) {
      setError("Please select course, department and academic year.");
      return;
    }
    if (!registrationStartDate || !registrationEndDate) {
      setError("Please select registration start and end dates.");
      return;
    }
    const start = new Date(registrationStartDate);
    const end = new Date(registrationEndDate);
    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      setError("Registration end date must be after the start date.");
      return;
    }
    if (
      !window.confirm(
        "Generate registration configurations for every eligible section and semester? Existing configurations will be skipped. New configurations will remain closed.",
      )
    )
      return;

    setBulkConfigLoading(true);
    setBulkConfigResult(null);
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest(
        "/subject-registration/config/bulk-generate",
        {
          method: "POST",
          body: JSON.stringify(bulkConfigForm),
        },
      );
      setBulkConfigResult(response);
      setSuccess(
        `Bulk generation completed. Created: ${response.summary?.created || 0}; skipped: ${response.summary?.skipped || 0}; failed: ${response.summary?.failed || 0}.`,
      );

      await loadConfigs();

      // Display the generated configurations and their status controls.
      setShowConfigForm(false);
    } catch (err) {
      setError(
        err.message || "Unable to generate registration configurations.",
      );
    } finally {
      setBulkConfigLoading(false);
    }
  };

  const resetConfigForm = () => {
    setConfigForm(emptyConfig);
    setEditingConfigId(null);
    setShowConfigForm(false);
  };

  const openCreateConfig = () => {
    setShowSubjectTable(false);
    setSelectedDepartmentId("");
    setSelectedCourseId("");
    setSelectedFilterDepartmentId("");
    setConfigForm({
      ...emptyConfig,
      compulsorySubjectIds: [],
      electiveSubjectIds: [],
    });

    setEditingConfigId(null);
    setAllocationSelectedIds([]);
    setShowCategoryModal(false);
    setShowConfigForm(true);
    setError("");
    setSuccess("");
  };

  const openEditConfig = (config) => {
    setSelectedDepartmentId("");
    setSelectedCourseId("");
    setConfigForm({
      sectionId: String(config.sectionId || ""),
      academicYearId: String(config.academicYearId || ""),
      semesterId: String(config.semesterId || ""),

      compulsorySubjectIds: config.compulsorySubjectIds || [],
      electiveSubjectIds: config.electiveSubjectIds || [],

      registrationStartDate: config.registrationStartDate
        ? config.registrationStartDate.substring(0, 16)
        : "",

      registrationEndDate: config.registrationEndDate
        ? config.registrationEndDate.substring(0, 16)
        : "",

      status: config.status || "draft",
      locked: config.locked || false,
      allowStudentModification:
        config.allowStudentModification ?? config.allowModification ?? true,
    });

    setEditingConfigId(config.configId || config.id);
    setAllocationSelectedIds([]);
    setShowCategoryModal(false);
    setShowConfigForm(true);
    setError("");
    setSuccess("");
  };

  const updateConfigField = (field, value) => {
    setConfigForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const toggleConfigSubject = (field, subjectId) => {
    setConfigForm((previous) => {
      const current = previous[field] || [];

      return {
        ...previous,
        [field]: current.includes(subjectId)
          ? current.filter((id) => id !== subjectId)
          : [...current, subjectId],
      };
    });
  };

  const saveConfig = async (statusOverride = null) => {
    if (!selectedDepartmentId) {
      setError("Please select a department.");
      return;
    }

    if (!selectedCourseId) {
      setError("Please select a course.");
      return;
    }

    if (!configForm.sectionId) {
      setError("Please select a section.");
      return;
    }

    if (!configForm.academicYearId) {
      setError("Please select an academic year.");
      return;
    }

    if (!configForm.semesterId) {
      setError("Please select a semester.");
      return;
    }

    if (
      statusOverride === "open" &&
      configForm.compulsorySubjectIds.length === 0
    ) {
      setError("Select at least one compulsory subject before publishing.");
      return;
    }

    if (!configForm.registrationStartDate) {
      setError("Please select the registration start date and time.");
      return;
    }

    if (!configForm.registrationEndDate) {
      setError("Please select the registration end date and time.");
      return;
    }

    const registrationStart = new Date(configForm.registrationStartDate);
    const registrationEnd = new Date(configForm.registrationEndDate);

    if (
      Number.isNaN(registrationStart.getTime()) ||
      Number.isNaN(registrationEnd.getTime())
    ) {
      setError("Please enter valid registration dates.");
      return;
    }

    if (registrationEnd <= registrationStart) {
      setError("Registration end date must be after the start date.");
      return;
    }

    if (
      statusOverride === "closed" &&
      !window.confirm(
        "Close registration for this configuration? Students will no longer be able to register.",
      )
    ) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        ...configForm,
        sectionId: configForm.sectionId,
        academicYearId: configForm.academicYearId,
        semesterId: configForm.semesterId,
        ...(statusOverride ? { status: statusOverride } : {}),

        registrationStartDate: configForm.registrationStartDate,

        registrationEndDate: configForm.registrationEndDate,
        allowStudentModification: Boolean(configForm.allowStudentModification),
        locked: Boolean(configForm.locked),
      };

      if (editingConfigId) {
        await apiRequest(`/subject-registration/config/${editingConfigId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });

        setSuccess("Registration configuration updated successfully.");
      } else {
        await apiRequest("/subject-registration/config", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Registration configuration created successfully.");
      }

      setEditingConfigId(null);
      setShowConfigForm(false);

      await loadConfigs();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to save registration configuration.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // CONFIG STATUS
  // =========================================================

  const changeConfigStatus = async (config, newStatus) => {
    const configId = config.configId || config.id;

    if (config.locked) {
      setError("This configuration is locked.");
      return;
    }

    const confirmationMessage =
      newStatus === "open"
        ? "Open registration? Compulsory subjects will be assigned automatically."
        : `Change registration status to ${newStatus}?`;

    if (!window.confirm(confirmationMessage)) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await apiRequest(
        `/subject-registration/config/${configId}/status`,
        {
          method: "PUT",
          body: JSON.stringify({
            status: newStatus,
          }),
        },
      );

      setSuccess(
        response.message || `Registration status changed to ${newStatus}.`,
      );

      await loadConfigs();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to change configuration status.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // LOCK / UNLOCK CONFIGURATION
  // =========================================================

  const toggleConfigLock = async (config) => {
    const configId = config.configId || config.id;

    const newLockedState = !config.locked;

    const confirmationMessage = newLockedState
      ? "Lock this configuration? Editing and status changes will be disabled."
      : "Unlock this configuration?";

    if (!window.confirm(confirmationMessage)) return;

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await apiRequest(`/subject-registration/config/${configId}/lock`, {
        method: "PUT",
        body: JSON.stringify({
          locked: newLockedState,
        }),
      });

      setSuccess(
        newLockedState
          ? "Configuration locked successfully."
          : "Configuration unlocked successfully.",
      );

      await loadConfigs();
    } catch (err) {
      setError(err.message || "Unable to update lock status.");
    } finally {
      setSaving(false);
    }
  };

  // Apply lock/close to every saved semester configuration for the selected
  // academic year and section. The semester selection is intentionally ignored.
  const getAllSemesterConfigs = () => {
    if (!configForm.academicYearId) {
      throw new Error("Please select an academic year first.");
    }
    const matching = (configs || []).filter(
      (config) =>
        String(config.academicYearId || "") ===
          String(configForm.academicYearId) &&
        (!configForm.sectionId ||
          String(config.sectionId || "") === String(configForm.sectionId)),
    );
    if (!matching.length) {
      throw new Error(
        "No saved registration configurations were found for this academic year and section. Publish the semester configurations first.",
      );
    }
    return matching;
  };

  const lockRegistrationAllSemesters = async () => {
    let targets;
    try {
      targets = getAllSemesterConfigs();
    } catch (err) {
      setError(err.message);
      return;
    }
    if (
      !window.confirm(
        `Lock registration for all ${targets.length} semester configuration(s) in this academic year and section?`,
      )
    )
      return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      for (const config of targets) {
        const id = config.configId || config.id || config.registrationConfigId;
        if (!config.locked && id) {
          await apiRequest(`/subject-registration/config/${id}/lock`, {
            method: "PUT",
            body: JSON.stringify({ locked: true }),
          });
        }
      }
      setSuccess("Registration locked for all semesters successfully.");
      await loadConfigs();
    } catch (err) {
      setError(err.message || "Unable to lock all semester registrations.");
    } finally {
      setSaving(false);
    }
  };

  const publishRegistrationAllSemesters = async () => {
    let targets;
    try {
      targets = getAllSemesterConfigs();
    } catch (err) {
      setError(err.message);
      setActiveTab("settings");
      return;
    }
    if (!window.confirm(`Publish registration for all ${targets.length} semester configuration(s) in this academic year and section?`)) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      for (const config of targets) {
        const id = config.configId || config.id || config.registrationConfigId;
        if (!config.locked && String(config.status || "").toLowerCase() !== "open" && id) {
          await apiRequest(`/subject-registration/config/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ status: "open" }),
          });
        }
      }
      setSuccess("Registration published for all semesters successfully.");
      await loadConfigs();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to publish registration for all semesters.");
    } finally {
      setSaving(false);
    }
  };

  const closeRegistrationAllSemesters = async () => {
    let targets;
    try {
      targets = getAllSemesterConfigs();
    } catch (err) {
      setError(err.message);
      return;
    }
    if (
      !window.confirm(
        `Close registration for all ${targets.length} semester configuration(s) in this academic year and section?`,
      )
    )
      return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      for (const config of targets) {
        const id = config.configId || config.id || config.registrationConfigId;
        if (String(config.status || "").toLowerCase() !== "closed" && id) {
          await apiRequest(`/subject-registration/config/${id}/status`, {
            method: "PUT",
            body: JSON.stringify({ status: "closed" }),
          });
        }
      }
      setSuccess("Registration closed for all semesters successfully.");
      await loadConfigs();
      await loadData();
    } catch (err) {
      setError(err.message || "Unable to close all semester registrations.");
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // AVAILABLE SUBJECTS
  // =========================================================

  const compulsorySubjects = subjects.filter(
    (subject) => getSubjectCategory(subject) === "compulsory",
  );

  const electiveSubjects = subjects.filter(
    (subject) => getSubjectCategory(subject) === "elective",
  );

  // =========================================================
  // DROPDOWN DATA: DIRECTLY FROM BACKEND MASTER DATA APIs
  // =========================================================

  const departments = useMemo(
    () =>
      departmentsData
        .map((item) => {
          const id = getId(item, ["departmentId", "department_id", "id"]);
          const name = getName(item, [
            "departmentName",
            "department_name",
            "name",
            "code",
            "departmentCode",
          ]);
          return { id, name };
        })
        .filter((item) => item.id && item.name !== "Unnamed"),
    [departmentsData],
  );

  const courses = useMemo(
    () =>
      coursesData
        .map((item) => {
          const id = getCourseId(item) || getId(item, ["id"]);
          const name = getName(item, [
            "courseName",
            "course_name",
            "name",
            "title",
            "courseCode",
            "course_code",
          ]);
          return { id, name };
        })
        .filter((item) => item.id && item.name !== "Unnamed"),
    [coursesData],
  );

  const sections = useMemo(
    () =>
      sectionsData
        .map((item) => {
          const id = getSectionId(item) || getId(item, ["id"]);
          const name = getName(item, [
            "sectionName",
            "section_name",
            "name",
            "section",
            "code",
          ]);
          return {
            id,
            name,
            academicYearId: getId(item, ["academicYearId", "academic_year_id"]),
          };
        })
        .filter((item) => item.id && item.name !== "Unnamed"),
    [sectionsData],
  );

  const academicYears = useMemo(
    () =>
      academicYearsData
        .map((item) => {
          const id = getAcademicYearId(item) || getId(item, ["id"]);
          const raw = getName(item, [
            "academicYearName",
            "academic_year_name",
            "yearName",
            "name",
            "year",
            "startYear",
          ]);
          return { id, name: readableYear(raw, "Academic Year") };
        })
        .filter((item) => item.id && item.name !== "Academic Year"),
    [academicYearsData],
  );

  const semesters = useMemo(
    () =>
      semestersData
        .map((item) => {
          const id = getSemesterId(item) || getId(item, ["id"]);
          const raw = getName(item, [
            "semesterName",
            "semester_name",
            "name",
            "semesterNumber",
            "number",
          ]);
          const name = /^\d+$/.test(String(raw)) ? `Semester ${raw}` : raw;
          return { id, name };
        })
        .filter((item) => item.id && item.name !== "Unnamed"),
    [semestersData],
  );

  const orderedSemesters = useMemo(() => [...semesters].sort((a, b) => {
    const number = (value) => Number(String(value.name).match(/\d+/)?.[0] || 999);
    return number(a) - number(b);
  }), [semesters]);

  useEffect(() => {
    if (!selectedSemesterId && orderedSemesters.length) {
      setSelectedSemesterId(orderedSemesters[0].id);
    }
  }, [orderedSemesters, selectedSemesterId]);

  const semesterSubjects = useMemo(() => {
    const selected = orderedSemesters.find((item) => item.id === selectedSemesterId);
    const selectedName = selected?.name?.toLowerCase() || "";
    return subjects.filter((subject) => {
      const sid = getId(subject, ["semesterId", "semester_id"]);
      const semesterName = String(subject.semesterName || subject.semester_name || subject.semester || "").toLowerCase();
      const semesterMatch = sid ? sid === selectedSemesterId : semesterName === selectedName || semesterName === selectedName.replace("semester ", "");
      const query = subjectTableSearch.trim().toLowerCase();
      const searchMatch = !query || [getSubjectCode(subject), getSubjectName(subject)].some((value) => String(value || "").toLowerCase().includes(query));
      const courseId = getCourseId(subject) || getId(subject, ["courseId", "course_id"]);
      const departmentId = getId(subject, ["departmentId", "department_id"]);
      const courseMatch = subjectCourseFilter === "all" || courseId === subjectCourseFilter || String(subject.courseName || subject.course || "") === subjectCourseFilter;
      const departmentMatch = subjectDepartmentFilter === "all" || departmentId === subjectDepartmentFilter || String(subject.departmentName || subject.department || "") === subjectDepartmentFilter;
      return semesterMatch && searchMatch && courseMatch && departmentMatch && subject.status !== "deleted";
    });
  }, [subjects, orderedSemesters, selectedSemesterId, subjectTableSearch, subjectCourseFilter, subjectDepartmentFilter]);

  const overallRegistrationOpen = configs.some((config) => String(config.status || "").toLowerCase() === "published" || String(config.status || "").toLowerCase() === "open");

  // Keep every subject returned by the master Subjects API visible here.
  // Previously this list silently removed subjects when an academic-year or
  // semester ID did not exactly match the current form value. That made newly
  // created subjects appear to be missing. Academic-context compatibility is
  // validated when the registration configuration is saved by the backend.
  const filteredConfigSubjects = (list) => {
    return (Array.isArray(list) ? list : []).filter(
      (subject) => getSubjectId(subject) && subject.status !== "deleted",
    );
  };

  // =========================================================
  // CONFIG FORM UI
  // =========================================================

  const renderConfigForm = () => {
    // Populate Subject Allocation from the backend Subjects API, not only from
    // the compulsory-subject classification (which can be incomplete in DB rows).
    // Apply the selected academic context filters while keeping every fetched
    // subject available for allocation.
    const allFetchedSubjects = filteredConfigSubjects(subjects);
    const availableSubjects = allFetchedSubjects.filter((subject) => {
      const subjectDepartmentId = getId(subject, [
        "departmentId",
        "department_id",
      ]);
      const subjectCourseId = getId(subject, ["courseId", "course_id"]);
      const departmentMatches =
        !selectedFilterDepartmentId ||
        !subjectDepartmentId ||
        subjectDepartmentId === String(selectedFilterDepartmentId);
      const courseMatches =
        !selectedCourseId ||
        !subjectCourseId ||
        subjectCourseId === String(selectedCourseId);
      return departmentMatches && courseMatches;
    });
    const isSelected = (subject) =>
      allocationSelectedIds.includes(getSubjectId(subject));

    const toggleAllocationSubject = (subject) => {
      const id = getSubjectId(subject);
      if (!id) return;
      setAllocationSelectedIds((previous) =>
        previous.includes(id)
          ? previous.filter((item) => item !== id)
          : [...previous, id],
      );
    };

    // Category is never selected again here. Each subject is automatically
    // placed in the matching registration list using the master Subjects record.
    const confirmSubjectAllocation = () => {
      if (!allocationSelectedIds.length) {
        setError("Please select at least one subject.");
        return;
      }

      const selectedAllocationSubjects = subjects.filter((subject) =>
        allocationSelectedIds.includes(getSubjectId(subject)),
      );
      const compulsoryIds = selectedAllocationSubjects
        .filter((subject) => getSubjectCategory(subject) === "compulsory")
        .map(getSubjectId);
      const electiveIds = selectedAllocationSubjects
        .filter((subject) => getSubjectCategory(subject) === "elective")
        .map(getSubjectId);

      setConfigForm((previous) => ({
        ...previous,
        compulsorySubjectIds: [
          ...new Set([
            ...(previous.compulsorySubjectIds || []).filter(
              (id) => !allocationSelectedIds.includes(id),
            ),
            ...compulsoryIds,
          ]),
        ],
        electiveSubjectIds: [
          ...new Set([
            ...(previous.electiveSubjectIds || []).filter(
              (id) => !allocationSelectedIds.includes(id),
            ),
            ...electiveIds,
          ]),
        ],
      }));

      const count = selectedAllocationSubjects.length;
      setAllocationSelectedIds([]);
      setShowCategoryModal(false);
      setError("");
      setSuccess(
        `${count} subject(s) added automatically using their Type and Category from the Subjects page. Save the configuration to persist these changes.`,
      );
    };

    return (
      <div
        className="att-card att-card-padding"
        style={{
          border: "1px solid #e7d5dd",
          borderRadius: 16,
          padding: 24,
          background: "#fff",
          overflow: "hidden",
        }}
      >
        {/* Academic Details */}
        <section
          style={{
            border: "1px solid #e6d5dd",
            borderRadius: 14,
            overflow: "hidden",
            marginBottom: 18,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "#fbedf1",
              color: "#8b1538",
              padding: "12px 20px",
              fontWeight: 750,
              fontSize: 18,
            }}
          >
            <GraduationCap size={24} /> Academic Details
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))",
              gap: 16,
              padding: 20,
            }}
          >
            <div className="att-form-group">
              <label className="att-label">Academic Year *</label>
              <select
                className="att-input"
                value={configForm.academicYearId}
                onChange={(e) => {
                  updateConfigField("academicYearId", e.target.value);
                  updateConfigField("sectionId", "");
                }}
              >
                <option value="">Select Academic Year</option>
                {academicYears.map((year) => (
                  <option key={year.id} value={year.id}>
                    {year.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="att-form-group">
              <label className="att-label">Course *</label>
              <select
                className="att-input"
                value={selectedCourseId}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  setAllocationSelectedIds([]);
                }}
              >
                <option value="">Select Course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="att-form-group">
              <label className="att-label">Department *</label>
              <select
                className="att-input"
                value={selectedDepartmentId}
                onChange={(e) => {
                  setSelectedDepartmentId(e.target.value);
                  setSelectedCourseId("");
                  setAllocationSelectedIds([]);
                }}
              >
                <option value="">Select Department</option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="att-form-group">
              <label className="att-label">Section *</label>
              <select
                className="att-input"
                value={configForm.sectionId}
                onChange={(e) => updateConfigField("sectionId", e.target.value)}
              >
                <option value="">Select Section</option>
                {sections
                  .filter(
                    (section) =>
                      !section.academicYearId ||
                      String(section.academicYearId) ===
                        String(configForm.academicYearId),
                  )
                  .map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="att-form-group">
              <label className="att-label">Semester *</label>
              <select
                className="att-input"
                value={configForm.semesterId}
                onChange={(e) =>
                  updateConfigField("semesterId", e.target.value)
                }
              >
                <option value="">Select Semester</option>
                <option value="ALL">All Semesters</option>

                {semesters.map((semester) => (
                  <option key={semester.id} value={semester.id}>
                    {semester.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Department quick filters, matching the hand-drawn reference */}
        <section
          style={{
            border: "1px solid #e6d5dd",
            borderRadius: 14,
            padding: "16px 20px",
            marginBottom: 18,
            background: "#fff",
          }}
        >
          <div style={{ fontWeight: 750, color: "#8b1538", marginBottom: 12 }}>
            Filter Subjects by Department
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <button
              type="button"
              onClick={() => {
                setSelectedFilterDepartmentId("");
                setAllocationSelectedIds([]);
                setShowSubjectTable(true);
              }}
              className="att-btn att-btn-secondary"
              style={{
                background: !selectedFilterDepartmentId ? "#9d123d" : "#fff",
                color: !selectedFilterDepartmentId ? "#fff" : "#8b1538",
                borderColor: "#9d123d",
              }}
            >
              All Departments
            </button>
            {departments.map((department) => {
              const active =
                String(selectedFilterDepartmentId) === String(department.id);
              return (
                <button
                  key={department.id}
                  type="button"
                  onClick={() => {
                    setSelectedFilterDepartmentId(String(department.id));
                    setAllocationSelectedIds([]);
                    setShowSubjectTable(true);
                  }}
                  className="att-btn att-btn-secondary"
                  style={{
                    background: active ? "#9d123d" : "#fff",
                    color: active ? "#fff" : "#8b1538",
                    borderColor: "#9d123d",
                    minWidth: 72,
                  }}
                >
                  {department.name}
                </button>
              );
            })}
          </div>
          <p style={{ margin: "12px 0 0", color: "#64748b", fontSize: 13 }}>
            Select a department button to display subjects belonging to that
            department in the Subject Allocation table below.
          </p>
        </section>

        {/* Subject Allocation - appears only after a department filter tab is clicked */}
        {showSubjectTable && (
          <section
            style={{
              border: "1px solid #e6d5dd",
              borderRadius: 14,
              overflow: "hidden",
              marginBottom: 18,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                background: "#fbedf1",
                color: "#8b1538",
                padding: "12px 20px",
                fontWeight: 750,
                fontSize: 18,
              }}
            >
              <BookOpen size={24} /> Subject Allocation
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 12,
                padding: "14px 20px",
              }}
            >
              <div style={{ color: "#64748b", fontSize: 13 }}>
                Select subjects below. Type and Category are fetched from the
                Subjects master. Showing:{" "}
                {selectedFilterDepartmentId
                  ? departments.find(
                      (d) =>
                        String(d.id) === String(selectedFilterDepartmentId),
                    )?.name
                  : "All Departments"}
                {selectedCourseId
                  ? ` · ${courses.find((c) => String(c.id) === String(selectedCourseId))?.name || "Selected Course"}`
                  : ""}
                .
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#8b1538", fontSize: 13 }}>
                  {allocationSelectedIds.length} selected ·{" "}
                  {availableSubjects.length} subjects available
                </strong>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="att-btn att-btn-secondary"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <RefreshCw size={15} />{" "}
                  {loading ? "Refreshing..." : "Refresh Subjects"}
                </button>
              </div>
            </div>
            <div style={{ overflowX: "auto", padding: "0 20px 20px" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  minWidth: 900,
                  border: "1px solid #eadfe4",
                  borderRadius: 10,
                  overflow: "hidden",
                }}
              >
                <thead>
                  <tr style={{ background: "#f8eaf0", color: "#27151c" }}>
                    <th style={{ padding: 12, textAlign: "left" }}>Select</th>
                    <th style={{ padding: 12, textAlign: "left" }}>
                      Subject Code
                    </th>
                    <th style={{ padding: 12, textAlign: "left" }}>
                      Subject Name
                    </th>
                    <th style={{ padding: 12, textAlign: "left" }}>Type</th>
                    <th style={{ padding: 12, textAlign: "left" }}>Category</th>
                    <th style={{ padding: 12, textAlign: "center" }}>
                      Credits
                    </th>
                    <th style={{ padding: 12, textAlign: "center" }}>
                      L - T - P
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {availableSubjects.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        style={{
                          padding: 24,
                          textAlign: "center",
                          color: "#64748b",
                        }}
                      >
                        No subjects were returned by the Subjects page. Click
                        “Refresh Subjects” or verify that the subject was saved
                        successfully.
                      </td>
                    </tr>
                  ) : (
                    availableSubjects.map((subject) => {
                      const id = getSubjectId(subject);
                      const checked = isSelected(subject);
                      // Read L-T-P from separate fields or a stored LTP string/array.
                      let lecture = Number(
                        subject.lectureHours ??
                          subject.lecture ??
                          subject.L ??
                          0,
                      );
                      let tutorial = Number(
                        subject.tutorialHours ??
                          subject.tutorial ??
                          subject.T ??
                          0,
                      );
                      let practical = Number(
                        subject.practicalHours ??
                          subject.practical ??
                          subject.P ??
                          0,
                      );

                      const storedLtp = subject.ltp ?? subject.LTP;
                      if (typeof storedLtp === "string") {
                        const values = storedLtp
                          .trim()
                          .split(/\\s*[-–]\\s*/)
                          .map(Number);
                        if (
                          values.length === 3 &&
                          values.every(Number.isFinite)
                        ) {
                          [lecture, tutorial, practical] = values;
                        }
                      } else if (
                        Array.isArray(storedLtp) &&
                        storedLtp.length === 3
                      ) {
                        const values = storedLtp.map(Number);
                        if (values.every(Number.isFinite))
                          [lecture, tutorial, practical] = values;
                      }

                      const ltp = `${lecture} - ${tutorial} - ${practical}`;

                      // Credit formula: L + T + (P / 2).
                      const credits = Number(
                        (lecture + tutorial + practical / 2).toFixed(2),
                      );
                      return (
                        <tr
                          key={id}
                          style={{
                            borderTop: "1px solid #eee6eb",
                            background: checked ? "#fff" : "#fff",
                          }}
                        >
                          <td style={{ padding: 12 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAllocationSubject(subject)}
                            />
                          </td>
                          <td style={{ padding: 12, fontWeight: 600 }}>
                            {getSubjectCode(subject) || "—"}
                          </td>
                          <td style={{ padding: 12 }}>
                            {getSubjectName(subject)}
                          </td>
                          <td style={{ padding: 12 }}>
                            <span
                              style={{
                                display: "inline-block",
                                borderRadius: 8,
                                padding: "5px 12px",
                                background: "#eff6ff",
                                color: "#1d4ed8",
                                fontWeight: 600,
                                textTransform: "capitalize",
                              }}
                            >
                              {getSubjectType(subject)}
                            </span>
                          </td>
                          <td style={{ padding: 12 }}>
                            <span
                              style={{
                                display: "inline-block",
                                borderRadius: 8,
                                padding: "5px 12px",
                                background:
                                  getSubjectCategory(subject) === "elective"
                                    ? "#eee8ff"
                                    : "#fbe0e9",
                                color:
                                  getSubjectCategory(subject) === "elective"
                                    ? "#4f28a8"
                                    : "#9d123d",
                                fontWeight: 600,
                                textTransform: "capitalize",
                              }}
                            >
                              {getSubjectCategory(subject)}
                            </span>
                          </td>
                          <td style={{ padding: 12, textAlign: "center" }}>
                            {credits}
                          </td>
                          <td style={{ padding: 12, textAlign: "center" }}>
                            {ltp}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                padding: "0 20px 20px",
              }}
            >
              <button
                type="button"
                className="att-btn att-btn-primary"
                disabled={allocationSelectedIds.length === 0}
                onClick={confirmSubjectAllocation}
                style={{ background: "#9d123d" }}
              >
                <Plus size={17} /> Add Selected Subjects
              </button>
            </div>
          </section>
        )}

        {/* Registration Controls */}
        <section
          style={{
            border: "1px solid #e6d5dd",
            borderRadius: 14,
            overflow: "hidden",
            marginBottom: 18,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              background: "#fbedf1",
              color: "#8b1538",
              padding: "12px 20px",
              fontWeight: 750,
              fontSize: 18,
            }}
          >
            <Settings size={24} /> Registration Controls
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
              gap: 16,
              padding: 20,
            }}
          >
            <div className="att-form-group">
              <label className="att-label">Registration Start Date *</label>
              <input
                className="att-input"
                type="datetime-local"
                required
                value={configForm.registrationStartDate}
                onChange={(e) =>
                  updateConfigField("registrationStartDate", e.target.value)
                }
              />
            </div>
            <div className="att-form-group">
              <label className="att-label">Registration End Date *</label>
              <input
                className="att-input"
                type="datetime-local"
                required
                value={configForm.registrationEndDate}
                onChange={(e) =>
                  updateConfigField("registrationEndDate", e.target.value)
                }
              />
            </div>
            <div className="att-form-group">
              <label className="att-label">Registration Status *</label>
              <select
                className="att-input"
                value={configForm.status}
                onChange={(e) => updateConfigField("status", e.target.value)}
              >
                <option value="draft">Draft</option>
                <option value="open">Open</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        </section>

        {/* Actions */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 12,
            justifyContent: "center",
            padding: "10px 0 4px",
          }}
        >
          {/* BACK TO CONFIGURATIONS */}
          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={() => {
              setShowConfigForm(false);
              setEditingConfigId(null);
              setError("");
            }}
            disabled={saving}
          >
            Back to Configurations
          </button>

          {/* PUBLISH REGISTRATION */}
          <button
            className="att-btn att-btn-primary"
            onClick={() => saveConfig("open")}
            disabled={saving}
            style={{ background: "#9d123d" }}
          >
            <CheckCircle2 size={18} /> Publish Registration
          </button>

          {/* KEEP YOUR EXISTING LOCK AND CLOSE BUTTONS BELOW */}
          {configs.some(
            (config) =>
              String(config.academicYearId || "") ===
                String(configForm.academicYearId || "") &&
              (!configForm.sectionId ||
                String(config.sectionId || "") ===
                  String(configForm.sectionId)),
          ) && (
            <>
              <button
                type="button"
                className="att-btn att-btn-secondary"
                onClick={lockRegistrationAllSemesters}
                disabled={saving}
                style={{ border: "1px solid #9d123d", color: "#8b1538" }}
              >
                <Lock size={18} /> Lock Registration (All Semesters)
              </button>
              <button
                type="button"
                className="att-btn att-btn-danger"
                onClick={closeRegistrationAllSemesters}
                disabled={saving}
              >
                <X size={18} /> Close Registration (All Semesters)
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  // =========================================================
  // STUDENT VIEW
  // =========================================================

  if (!isAdmin) {
    return (
      <div className="att-page">
        <div className="att-container">
          <div className="att-page-header">
            <div className="att-page-heading">
              <span className="att-eyebrow">ACADEMIC MANAGEMENT</span>

              <h1 className="att-page-title">My Subjects</h1>

              <p className="att-page-description">
                View your registered subjects for the current academic semester.
              </p>
            </div>
          </div>

          {error && (
            <div className="att-alert att-alert-danger">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
          )}

          <div className="att-card att-table-card">
            <div className="att-table-header">
              <div>
                <h2 className="att-card-title">Registered Subjects</h2>

                <p className="att-card-description">
                  Your academic subjects and registration status.
                </p>
              </div>
            </div>

            <div className="att-table-container">
              <table className="att-table">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Subject Code</th>
                    <th>Type</th>
                    <th>Category</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {registrations.map((registration) => (
                    <tr
                      key={
                        registration.registrationId ||
                        registration.id ||
                        `${registration.studentId || registration.student_id}-${registration.subjectId || registration.subject_id}`
                      }
                    >
                      <td>
                        <strong>{registration.subjectName || "—"}</strong>
                      </td>

                      <td>{registration.subjectCode || "—"}</td>

                      <td>{getRegistrationType(registration)}</td>
                      <td>{getRegistrationCategory(registration)}</td>

                      <td>
                        <span className="att-badge att-badge-success">
                          {registration.registrationStatus || "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!loading && registrations.length === 0 && (
                <div className="att-empty-state">
                  <BookOpen size={40} />

                  <h3>No subjects registered</h3>

                  <p>Your registered subjects will appear here.</p>
                </div>
              )}

              {loading && (
                <div className="att-empty-state">
                  <Loader2 size={28} className="spin" />
                  <p>Loading your subjects...</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // ADMIN / SUPER ADMIN VIEW
  // =========================================================

  return (
    <div className="att-page">
      <div className="att-container">
        {/* HEADER */}

        <div className="att-page-header">
          <div className="att-page-heading">
            <span className="att-eyebrow">ACADEMIC MANAGEMENT</span>

            <h1 className="att-page-title">Subject Registration</h1>

            <p className="att-page-description">
              Manage subject registration for all semesters. Students can register their subjects when registration is open.
            </p>
          </div>

          <div className="att-toolbar-actions">
            <button className="acad-subject-report-btn" onClick={() => { setActiveTab("settings"); window.setTimeout(() => document.getElementById("acad-registration-report")?.scrollIntoView({ behavior: "smooth" }), 120); }}>
              <ClipboardList size={17} /> Registration Report
            </button>
            <button className="att-btn att-btn-secondary" onClick={loadData} disabled={loading}>
              <RefreshCw size={17} className={loading ? "spin" : ""} /> Refresh
            </button>
          </div>
        </div>

        {/* ALERTS */}

        {error && (
          <div className="att-alert att-alert-danger">
            <AlertCircle size={18} />

            <span>{error}</span>

            <button
              onClick={() => setError("")}
              style={{
                marginLeft: "auto",
                border: "none",
                background: "transparent",
                cursor: "pointer",
              }}
            >
              <X size={17} />
            </button>
          </div>
        )}

        {success && (
          <div className="att-alert att-alert-success">
            <CheckCircle2 size={18} />

            <span>{success}</span>

            <button
              onClick={() => setSuccess("")}
              style={{
                marginLeft: "auto",
                border: "none",
                background: "transparent",
                cursor: "pointer",
              }}
            >
              <X size={17} />
            </button>
          </div>
        )}

        <section className="acad-subject-overview">
          <div className="acad-subject-stat"><span className="acad-subject-stat-icon"><GraduationCap /></span><div><strong>{orderedSemesters.length || 8}</strong><span>Semesters</span></div></div>
          <div className="acad-subject-stat"><span className="acad-subject-stat-icon"><BookOpen /></span><div><strong>{subjects.length}</strong><span>Total Subjects</span></div></div>
          <div className="acad-subject-stat"><span className="acad-subject-stat-icon"><Users /></span><div><strong>{reportStats.uniqueStudents}</strong><span>Registered Students</span></div></div>
          <div className="acad-subject-registration-status"><span>Registration Status</span><strong className={overallRegistrationOpen ? "is-open" : "is-closed"}>{overallRegistrationOpen ? <Unlock size={17}/> : <Lock size={17}/>} {overallRegistrationOpen ? "Open" : "Closed"}</strong></div>
          <div className="acad-subject-global-actions">
            <button className="acad-subject-publish" onClick={publishRegistrationAllSemesters} disabled={saving}><Upload size={17}/> Publish Registration <small>(All Semesters)</small></button>
            <button className="acad-subject-close" onClick={closeRegistrationAllSemesters} disabled={saving}><Lock size={17}/> Close Registration <small>(All Semesters)</small></button>
          </div>
        </section>

        <section className="acad-subject-workspace">
          <nav className="acad-subject-tabs">
            <button className={activeTab === "semester" ? "active" : ""} onClick={() => setActiveTab("semester")}><BookOpen size={18}/> Semester Wise Subjects</button>
            <button className={activeTab === "status" ? "active" : ""} onClick={() => setActiveTab("status")}><Users size={18}/> Registration Status</button>
            <button className={activeTab === "registrations" ? "active" : ""} onClick={() => setActiveTab("registrations")}><ClipboardList size={18}/> Student Registrations</button>
          </nav>
          {activeTab === "semester" && <div className="acad-subject-semester-layout">
            <aside className="acad-subject-semester-list">{orderedSemesters.map((semester, index) => {
              const count = subjects.filter((subject) => getId(subject, ["semesterId", "semester_id"]) === semester.id).length;
              return <button key={semester.id} className={selectedSemesterId === semester.id ? "active" : ""} onClick={() => setSelectedSemesterId(semester.id)}><span>{semester.name || `Semester ${index + 1}`}</span><small>{count} Subjects</small><span className="semester-chevron">›</span></button>;
            })}</aside>
            <div className="acad-subject-table-panel">
              <div className="acad-subject-table-heading"><div><h2>{orderedSemesters.find((item) => item.id === selectedSemesterId)?.name || "Semester"} – Subjects</h2><p>Manage subjects available for student registration.</p></div><div className="acad-subject-table-actions"><button onClick={() => setActiveTab("status")} className="acad-subject-primary"><Plus size={17}/> Manage Subjects</button><button onClick={() => setActiveTab("settings")}><Upload size={16}/> Import Excel</button><button onClick={() => setActiveTab("settings")}><Download size={16}/> Export Excel</button></div></div>
              <div className="acad-subject-filters"><label><Search size={17}/><input value={subjectTableSearch} onChange={(e) => setSubjectTableSearch(e.target.value)} placeholder="Search by subject code or name..."/></label><select value={subjectCourseFilter} onChange={(e) => setSubjectCourseFilter(e.target.value)}><option value="all">Course: All</option>{courses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select value={subjectDepartmentFilter} onChange={(e) => setSubjectDepartmentFilter(e.target.value)}><option value="all">Department: All</option>{departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><span>Total: {semesterSubjects.length} Subjects</span></div>
              <div className="acad-subject-table-scroll"><table className="acad-subject-table"><thead><tr><th>#</th><th>Subject Code</th><th>Subject Name</th><th>Course</th><th>Department</th><th>L</th><th>T</th><th>P</th><th>Credits</th><th>Status</th></tr></thead><tbody>{semesterSubjects.map((subject, index) => <tr key={getSubjectId(subject) || index}><td>{index + 1}</td><td>{getSubjectCode(subject) || "—"}</td><td>{getSubjectName(subject) || "—"}</td><td>{subject.courseName || subject.course || courses.find((item) => item.id === getCourseId(subject))?.name || "—"}</td><td>{subject.departmentName || subject.department || departments.find((item) => item.id === getId(subject, ["departmentId", "department_id"]))?.name || "—"}</td><td>{subject.lectureHours ?? subject.lecture_hours ?? subject.L ?? 0}</td><td>{subject.tutorialHours ?? subject.tutorial_hours ?? subject.T ?? 0}</td><td>{subject.practicalHours ?? subject.practical_hours ?? subject.P ?? 0}</td><td>{subject.credits ?? "—"}</td><td><span className={`acad-subject-status ${String(subject.status || "active").toLowerCase() === "inactive" ? "inactive" : "active"}`}>{subject.status || "Active"}</span></td></tr>)}</tbody></table>{semesterSubjects.length === 0 && <div className="acad-subject-empty"><BookOpen size={30}/><strong>No subjects found for this semester</strong><span>Check the semester assignment or choose another semester.</span></div>}</div>
            </div>
          </div>}
          {activeTab === "status" && <div className="acad-subject-existing-panel"><h2>Registration Status & Settings</h2><p>Manage registration configurations, publish registration, and close registration for all semesters.</p><button className="acad-subject-primary" onClick={() => setActiveTab("settings")}>Open Registration Settings</button></div>}
          {activeTab === "registrations" && <div className="acad-subject-existing-panel"><h2>Student Registrations</h2><p>View submitted student registrations and detailed registration reports.</p><button className="acad-subject-primary" onClick={() => { setActiveTab("settings"); window.setTimeout(() => document.getElementById("acad-registration-report")?.scrollIntoView({behavior:"smooth"}), 120); }}>View Student Registration Report</button></div>}
        </section>

        {/* Existing assignment, import and configuration workflows remain available below. */}
        <div className="acad-subject-legacy-tabs"><span>Additional management tools</span>{tabs.map((tab) => <button key={tab.id} className={activeTab === tab.id ? "active" : ""} onClick={() => setActiveTab(tab.id)}>{tab.label}</button>)}<button onClick={() => setActiveTab("settings")}>Registration Settings</button></div>

        {/* Statistics hidden to keep the Registration Settings page focused. */}

        {/* Assignment navigation removed: Registration Settings is the primary page. */}

        {/* INDIVIDUAL ASSIGNMENT */}

        {activeTab === "individual" && (
          <div className="att-card att-card-padding">
            <div style={{ marginBottom: 24 }}>
              <h2 className="att-card-title">Individual Subject Assignment</h2>

              <p className="att-card-description">
                Select a student and assign one or more subjects.
              </p>
            </div>

            {/* STUDENT SELECTION */}

            <div style={{ marginBottom: 28 }}>
              <div className="att-form-group">
                <label className="att-label">Search Student</label>

                <div className="att-search">
                  <Search size={18} />

                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Search name, roll number or admission number..."
                  />
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gap: 10,
                  marginTop: 16,
                  maxHeight: 350,
                  overflowY: "auto",
                }}
              >
                {filteredStudents.map((student) => {
                  const isSelected = selectedStudent === student.studentId;

                  return (
                    <button
                      type="button"
                      key={student.studentId}
                      onClick={() => setSelectedStudent(student.studentId)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 14,
                        width: "100%",
                        padding: 14,
                        borderRadius: 12,
                        border: isSelected
                          ? "1px solid var(--att-primary, #641E32)"
                          : "1px solid var(--att-border, #e5e7eb)",
                        background: isSelected
                          ? "rgba(100, 30, 50, 0.06)"
                          : "transparent",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div
                        style={{
                          width: 42,
                          height: 42,
                          minWidth: 42,
                          borderRadius: "50%",
                          display: "grid",
                          placeItems: "center",
                          background: "rgba(100, 30, 50, 0.1)",
                          color: "#641E32",
                          fontWeight: 700,
                        }}
                      >
                        {student.name?.charAt(0)?.toUpperCase() || "S"}
                      </div>

                      <div style={{ flex: 1 }}>
                        <strong style={{ display: "block" }}>
                          {student.name}
                        </strong>

                        <span style={{ fontSize: 13, opacity: 0.7 }}>
                          Roll: {student.rollNumber || "—"} · Admission:{" "}
                          {student.admissionNumber || "—"}
                        </span>
                      </div>

                      {isSelected && <CheckCircle2 size={20} color="#16a34a" />}
                    </button>
                  );
                })}

                {filteredStudents.length === 0 && (
                  <div className="att-empty-state">
                    <Users size={32} />
                    <h3>No students found</h3>
                    <p>Try searching with a different keyword.</p>
                  </div>
                )}
              </div>
            </div>

            {/* SUBJECT SELECTION */}

            <div style={{ marginBottom: 24 }}>
              <h3 className="att-card-title">Select Subjects</h3>

              <p className="att-card-description">
                Select the subjects you want to assign.
              </p>

              {/* Vertical Subject List */}
              <div
                style={{
                  marginTop: 16,
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  overflow: "hidden",
                  width: "100%",
                }}
              >
                {compulsorySubjects.map((subject) => {
                  const subjectId = getSubjectId(subject);
                  const selected = selectedSubjects.includes(subjectId);

                  return (
                    <label
                      key={subjectId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 16,
                        width: "100%",
                        padding: "16px 20px",
                        boxSizing: "border-box",
                        borderBottom: "1px solid #e2e8f0",
                        background: selected ? "#faf5f7" : "#ffffff",
                        cursor: "pointer",
                        transition: "background 0.2s ease",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSubject(subjectId)}
                        style={{
                          width: 18,
                          height: 18,
                          flexShrink: 0,
                          cursor: "pointer",
                          accentColor: "#641E32",
                        }}
                      />

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong
                          style={{
                            display: "block",
                            fontSize: 14,
                            color: "#1e293b",
                            fontWeight: 600,
                          }}
                        >
                          {getSubjectName(subject)}
                        </strong>

                        <span
                          style={{
                            display: "block",
                            marginTop: 4,
                            fontSize: 12,
                            color: "#64748b",
                          }}
                        >
                          {getSubjectCode(subject)}
                        </span>
                      </div>

                      {selected && (
                        <CheckCircle2
                          size={18}
                          color="#641E32"
                          style={{ flexShrink: 0 }}
                        />
                      )}
                    </label>
                  );
                })}

                {compulsorySubjects.length === 0 && (
                  <div className="att-empty-state">
                    <BookOpen size={32} />
                    <p>No subjects available.</p>
                  </div>
                )}
              </div>
            </div>

            <button
              className="att-btn att-btn-primary"
              onClick={assignIndividual}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 size={18} className="spin" />
                  Assigning Subjects...
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} />
                  Assign Subjects
                </>
              )}
            </button>
          </div>
        )}

        {/* BULK ASSIGNMENT */}

        {activeTab === "bulk" && (
          <div className="att-card att-card-padding">
            <div style={{ marginBottom: 24 }}>
              <h2 className="att-card-title">Bulk Subject Assignment</h2>

              <p className="att-card-description">
                Select multiple students and assign the same subjects at once.
              </p>
            </div>

            {/* STUDENTS */}

            <div style={{ marginBottom: 28 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 16,
                }}
              >
                <h3 className="att-card-title">Select Students</h3>

                <button
                  className="att-btn att-btn-secondary"
                  onClick={selectAllStudents}
                >
                  {selectedStudents.length === filteredStudents.length
                    ? "Deselect All"
                    : "Select All"}{" "}
                  ({filteredStudents.length})
                </button>
              </div>

              <div className="att-search">
                <Search size={18} />

                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search students..."
                />
              </div>

              <div style={{ margin: "12px 0", fontSize: 14, fontWeight: 600 }}>
                {selectedStudents.length} student(s) selected
              </div>

              <div
                style={{
                  display: "grid",
                  gap: 10,
                  maxHeight: 400,
                  overflowY: "auto",
                }}
              >
                {filteredStudents.map((student) => {
                  const selected = selectedStudents.includes(student.studentId);

                  return (
                    <label
                      key={student.studentId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 14,
                        borderRadius: 12,
                        border: selected
                          ? "1px solid #641E32"
                          : "1px solid var(--att-border, #e5e7eb)",
                        background: selected
                          ? "rgba(100, 30, 50, 0.05)"
                          : "transparent",
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleStudent(student.studentId)}
                      />

                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: "50%",
                          display: "grid",
                          placeItems: "center",
                          background: "rgba(100, 30, 50, 0.1)",
                          color: "#641E32",
                          fontWeight: 700,
                        }}
                      >
                        {student.name?.charAt(0)?.toUpperCase() || "S"}
                      </div>

                      <div>
                        <strong style={{ display: "block" }}>
                          {student.name}
                        </strong>

                        <span style={{ fontSize: 13, opacity: 0.7 }}>
                          Roll: {student.rollNumber || "—"} ·{" "}
                          {student.admissionNumber || "—"}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* SUBJECTS */}

            {/* SUBJECTS */}
            <div style={{ marginBottom: 24 }}>
              <h3 className="att-card-title">Select Subjects</h3>

              <p className="att-card-description">
                The selected subjects will be assigned to all selected students.
              </p>

              <div
                style={{
                  marginTop: 16,
                  border: "1px solid var(--att-border, #e5e7eb)",
                  borderRadius: 12,
                  overflow: "hidden",
                }}
              >
                {/* Header */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "50px 1fr 150px",
                    padding: "14px 18px",
                    background: "#f8fafc",
                    borderBottom: "1px solid var(--att-border, #e5e7eb)",
                    fontWeight: 600,
                    fontSize: 14,
                  }}
                >
                  <span>Select</span>
                  <span>Subject Name</span>
                  <span>Subject Code</span>
                </div>

                {/* Subject Rows */}
                {compulsorySubjects.map((subject) => {
                  const subjectId = getSubjectId(subject);
                  const selected = selectedSubjects.includes(subjectId);

                  return (
                    <label
                      key={subjectId}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "50px 1fr 150px",
                        alignItems: "center",
                        padding: "14px 18px",
                        borderBottom: "1px solid var(--att-border, #e5e7eb)",
                        background: selected
                          ? "rgba(100,30,50,0.04)"
                          : "#ffffff",
                        cursor: "pointer",
                        transition: "background 0.2s ease",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSubject(subjectId)}
                      />

                      <span style={{ fontWeight: 500 }}>
                        {getSubjectName(subject)}
                      </span>

                      <span
                        style={{
                          fontSize: 13,
                          color: "#64748b",
                        }}
                      >
                        {getSubjectCode(subject)}
                      </span>
                    </label>
                  );
                })}

                {compulsorySubjects.length === 0 && (
                  <div className="att-empty-state">
                    <BookOpen size={32} />
                    <p>No subjects available.</p>
                  </div>
                )}
              </div>
            </div>

            <button
              className="att-btn att-btn-primary"
              onClick={assignBulk}
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 size={18} className="spin" />
                  Assigning Subjects...
                </>
              ) : (
                <>
                  <Users size={18} />
                  Assign to {selectedStudents.length} Students
                </>
              )}
            </button>
          </div>
        )}

        {/* EXCEL IMPORT */}

        {activeTab === "excel" && (
          <div className="att-card att-card-padding">
            <div style={{ marginBottom: 24 }}>
              <h2 className="att-card-title">Excel Subject Import</h2>

              <p className="att-card-description">
                Upload an Excel file containing student and subject mapping.
              </p>
            </div>

            <div
              style={{
                border: "2px dashed var(--att-border, #d1d5db)",
                borderRadius: 16,
                padding: 40,
                textAlign: "center",
              }}
            >
              <FileSpreadsheet
                size={48}
                style={{
                  margin: "0 auto 16px",
                  color: "#641E32",
                }}
              />
              <h3 style={{ marginBottom: 8 }}>Upload Excel File</h3>

              <p className="att-card-description">
                Select an Excel file (.xlsx or .xls) to import subject
                registrations.
              </p>

              <label
                className="att-btn att-btn-primary"
                style={{
                  display: "inline-flex",
                  marginTop: 20,
                  cursor: "pointer",
                }}
              >
                <Upload size={18} />
                Choose Excel File
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleExcelFile}
                  hidden
                />
              </label>

              {excelFile && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    marginTop: 24,
                    padding: 14,
                    borderRadius: 12,
                    background: "rgba(100, 30, 50, 0.05)",
                  }}
                >
                  <FileSpreadsheet size={20} />
                  <span>{excelFile.name}</span>

                  <button
                    onClick={() => setExcelFile(null)}
                    style={{
                      border: "none",
                      background: "transparent",
                      cursor: "pointer",
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>
              )}

              <div
                className="att-alert att-alert-warning"
                style={{ marginTop: 24 }}
              >
                <AlertCircle size={18} />

                <span>
                  Excel processing and validation will be enabled in the next
                  implementation step.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* REGISTRATION SETTINGS */}

        {activeTab === "settings" && (
          <div>
            <section
              className="att-card att-card-padding"
              style={{
                marginBottom: 20,
                border: "1px solid #ead5df",
                borderRadius: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 8,
                }}
              >
                <Users size={24} color="#9d123d" />
                <div>
                  <h2 className="att-card-title" style={{ margin: 0 }}>
                    Generate Registration for All Sections
                  </h2>
                  <p className="att-card-description">
                    Create registration configurations for all active section
                    and semester groups in one action.
                  </p>
                </div>
              </div>
              <div
                className="att-alert att-alert-warning"
                style={{ marginTop: 14 }}
              >
                <AlertCircle size={18} />
                <span>
                  Existing configurations are skipped, not overwritten. Newly
                  generated configurations remain closed until you open
                  registration.
                </span>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                  gap: 14,
                  marginTop: 18,
                }}
              >
                <div className="att-form-group">
                  <label className="att-label">Course *</label>
                  <select
                    className="att-input"
                    value={bulkConfigForm.courseId}
                    onChange={(e) =>
                      setBulkConfigForm((p) => ({
                        ...p,
                        courseId: e.target.value,
                      }))
                    }
                  >
                    <option value="">Select Course</option>
                    {courses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Department *</label>
                  <select
                    className="att-input"
                    value={bulkConfigForm.departmentId}
                    onChange={(e) =>
                      setBulkConfigForm((p) => ({
                        ...p,
                        departmentId: e.target.value,
                      }))
                    }
                  >
                    <option value="">Select Department</option>
                    {departments.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Academic Year *</label>
                  <select
                    className="att-input"
                    value={bulkConfigForm.academicYearId}
                    onChange={(e) =>
                      setBulkConfigForm((p) => ({
                        ...p,
                        academicYearId: e.target.value,
                      }))
                    }
                  >
                    <option value="">Select Academic Year</option>
                    {academicYears.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="att-form-group">
                  <label className="att-label">Registration Start *</label>
                  <input
                    type="datetime-local"
                    className="att-input"
                    value={bulkConfigForm.registrationStartDate}
                    onChange={(e) =>
                      setBulkConfigForm((p) => ({
                        ...p,
                        registrationStartDate: e.target.value,
                      }))
                    }
                  />
                </div>
                <div className="att-form-group">
                  <label className="att-label">Registration End *</label>
                  <input
                    type="datetime-local"
                    className="att-input"
                    value={bulkConfigForm.registrationEndDate}
                    onChange={(e) =>
                      setBulkConfigForm((p) => ({
                        ...p,
                        registrationEndDate: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  marginTop: 18,
                }}
              >
                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  style={{ background: "#9d123d" }}
                  onClick={generateAllSectionConfigs}
                  disabled={bulkConfigLoading || loading}
                >
                  {bulkConfigLoading ? (
                    <>
                      <Loader2 size={17} className="spin" /> Generating...
                    </>
                  ) : (
                    <>
                      <Users size={17} /> Generate for All Sections
                    </>
                  )}
                </button>
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  disabled={bulkConfigLoading}
                  onClick={() => {
                    setBulkConfigForm({
                      courseId: "",
                      departmentId: "",
                      academicYearId: "",
                      registrationStartDate: "",
                      registrationEndDate: "",
                    });
                    setBulkConfigResult(null);
                  }}
                >
                  Reset
                </button>
              </div>
              {bulkConfigResult?.summary && (
                <div style={{ marginTop: 20 }}>
                  <h3 style={{ marginBottom: 12 }}>Generation Results</h3>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))",
                      gap: 10,
                    }}
                  >
                    {[
                      ["Total Groups", bulkConfigResult.summary.totalGroups],
                      ["Created", bulkConfigResult.summary.created],
                      ["Skipped", bulkConfigResult.summary.skipped],
                      ["Failed", bulkConfigResult.summary.failed],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          background: "#f8fafc",
                          border: "1px solid #e5e7eb",
                        }}
                      >
                        <div style={{ color: "#64748b", fontSize: 13 }}>
                          {label}
                        </div>
                        <strong style={{ fontSize: 24 }}>{value ?? 0}</strong>
                      </div>
                    ))}
                  </div>
                  {bulkConfigResult.failed?.length > 0 && (
                    <div
                      className="att-alert att-alert-warning"
                      style={{ marginTop: 14 }}
                    >
                      <AlertCircle size={18} />
                      <div>
                        <strong>Some groups failed:</strong>
                        {bulkConfigResult.failed.map((item, index) => (
                          <div
                            key={`${item.sectionId}-${item.semesterId}-${index}`}
                            style={{ marginTop: 6 }}
                          >
                            Section {item.sectionId}, Semester {item.semesterId}
                            : {item.reason}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
            {!showConfigForm ? (
              <div className="att-card att-card-padding">
                <div className="att-toolbar">
                  <div>
                    <h2 className="att-card-title">
                      Registration Configurations
                    </h2>

                    <p className="att-card-description">
                      Configure compulsory subjects, electives, and registration
                      periods.
                    </p>
                  </div>

                  <button
                    className="att-btn att-btn-primary"
                    onClick={openCreateConfig}
                  >
                    <Plus size={18} />
                    Create Configuration
                  </button>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                    gap: 16,
                    marginTop: 24,
                  }}
                >
                  {configs.map((config) => {
                    const locked = config.locked;

                    const configId = config.configId || config.id;

                    const status = config.status || "draft";

                    return (
                      <div
                        key={configId}
                        className="att-card"
                        style={{
                          padding: 20,
                          border: "1px solid var(--att-border, #e5e7eb)",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: 12,
                          }}
                        >
                          <div>
                            <h3 style={{ margin: 0 }}>
                              Subject Registration Configuration
                            </h3>

                            <p className="att-card-description">
                              {config.sectionName || "All Sections"}
                            </p>
                          </div>

                          <span
                            className={`att-badge ${
                              status === "open"
                                ? "att-badge-success"
                                : "att-badge-neutral"
                            }`}
                          >
                            {status.toUpperCase()}
                          </span>
                        </div>

                        <div style={{ marginTop: 16 }}>
                          <div style={{ fontSize: 13, opacity: 0.7 }}>
                            Academic Year
                          </div>

                          <strong>{config.academicYearName || "—"}</strong>
                        </div>

                        <div style={{ marginTop: 12 }}>
                          <div style={{ fontSize: 13, opacity: 0.7 }}>
                            Semester
                          </div>

                          <strong>{config.semesterName || "—"}</strong>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            gap: 12,
                            flexWrap: "wrap",
                            marginTop: 16,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, opacity: 0.7 }}>
                              Compulsory
                            </div>

                            <strong>
                              {config.compulsorySubjectIds?.length || 0}
                            </strong>
                          </div>

                          <div>
                            <div style={{ fontSize: 13, opacity: 0.7 }}>
                              Electives
                            </div>

                            <strong>
                              {config.electiveSubjectIds?.length || 0}
                            </strong>
                          </div>
                        </div>

                        {/* REGISTRATION PERIOD */}

                        <div
                          style={{
                            marginTop: 16,
                            padding: 12,
                            borderRadius: 10,
                            background: "rgba(100,30,50,0.04)",
                          }}
                        >
                          <div style={{ fontSize: 13, opacity: 0.7 }}>
                            <Calendar size={14} style={{ display: "inline" }} />{" "}
                            Registration Period
                          </div>

                          <div style={{ fontSize: 13, marginTop: 6 }}>
                            <strong>
                              {config.registrationStartDate
                                ? new Date(
                                    config.registrationStartDate,
                                  ).toLocaleString()
                                : "Not set"}
                            </strong>
                            <br />
                            to
                            <br />
                            <strong>
                              {config.registrationEndDate
                                ? new Date(
                                    config.registrationEndDate,
                                  ).toLocaleString()
                                : "Not set"}
                            </strong>
                          </div>
                        </div>

                        {/* LOCK */}

                        <div style={{ marginTop: 16 }}>
                          <span
                            className="att-badge att-badge-neutral"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            {locked ? (
                              <>
                                <Lock size={14} />
                                Locked
                              </>
                            ) : (
                              <>
                                <Unlock size={14} />
                                Unlocked
                              </>
                            )}
                          </span>
                        </div>

                        {/* ACTION BUTTONS */}

                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: 8,
                            marginTop: 18,
                          }}
                        >
                          <button
                            className="att-btn att-btn-secondary"
                            disabled={locked || saving}
                            onClick={() => openEditConfig(config)}
                          >
                            <Edit size={16} />
                            Edit
                          </button>

                          {status !== "open" && (
                            <button
                              className="att-btn att-btn-primary"
                              disabled={locked || saving}
                              onClick={() => changeConfigStatus(config, "open")}
                              title="Allow students to register for the configured subjects"
                            >
                              {status === "closed"
                                ? "Reopen Registration"
                                : "Open Registration"}
                            </button>
                          )}

                          {status !== "closed" && (
                            <button
                              className="att-btn att-btn-secondary"
                              disabled={locked || saving}
                              onClick={() =>
                                changeConfigStatus(config, "closed")
                              }
                              title="Stop student registration for this configuration"
                            >
                              Close Registration
                            </button>
                          )}

                          <button
                            className="att-btn att-btn-secondary"
                            disabled={saving}
                            onClick={() => toggleConfigLock(config)}
                          >
                            {locked ? (
                              <>
                                <Unlock size={16} />
                                Unlock
                              </>
                            ) : (
                              <>
                                <Lock size={16} />
                                Lock
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {configs.length === 0 && !loading && (
                  <div className="att-empty-state">
                    <Settings size={42} />

                    <h3>No registration configurations</h3>

                    <p>
                      Create a configuration to control compulsory and elective
                      subject registration.
                    </p>

                    <button
                      className="att-btn att-btn-primary"
                      onClick={openCreateConfig}
                    >
                      <Plus size={17} />
                      Create Your First Configuration
                    </button>
                  </div>
                )}

                {loading && (
                  <div className="att-empty-state">
                    <Loader2 size={28} className="spin" />
                    <p>Loading configurations...</p>
                  </div>
                )}
              </div>
            ) : (
              renderConfigForm()
            )}
          </div>
        )}

        {/* REGISTRATIONS TABLE */}

        <div className="att-card att-table-card">
          <div className="att-table-header">
            <div>
              <h2 className="att-card-title">Subject Registrations</h2>

              <p className="att-card-description">
                View and manage assigned subjects.
              </p>
            </div>

            <div className="att-toolbar-actions">
              <div className="att-search">
                <Search size={18} />

                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search registrations..."
                />
              </div>
            </div>
          </div>

          <div className="att-table-container">
            <table className="att-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll Number</th>
                  <th>Subject</th>
                  <th>Code</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRegistrations.map((registration) => (
                  <tr key={registration.registrationId}>
                    <td>
                      <strong>{registration.studentName || "—"}</strong>
                    </td>

                    <td>{registration.rollNumber || "—"}</td>

                    <td>{registration.subjectName || "—"}</td>

                    <td>{registration.subjectCode || "—"}</td>

                    <td>{getRegistrationType(registration)}</td>
                    <td>{getRegistrationCategory(registration)}</td>

                    <td>
                      <span
                        className={`att-badge ${
                          registration.registrationStatus?.toLowerCase() ===
                          "active"
                            ? "att-badge-success"
                            : "att-badge-neutral"
                        }`}
                      >
                        {registration.registrationStatus || "—"}
                      </span>
                    </td>

                    <td>
                      <button
                        className="att-btn att-btn-danger"
                        onClick={() =>
                          cancelRegistration(
                            registration.registrationId ||
                              registration.id ||
                              registration.registration_id,
                          )
                        }
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!loading && filteredRegistrations.length === 0 && (
              <div className="att-empty-state">
                <ClipboardList size={38} />

                <h3>No subject registrations found</h3>

                <p>
                  Subject registrations will appear here once subjects are
                  assigned.
                </p>
              </div>
            )}

            {loading && (
              <div className="att-empty-state">
                <Loader2 size={28} className="spin" />
                <p>Loading subject registrations...</p>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* ========================================================= */}
      {/* REGISTRATION REPORTS & EXPORT CENTER */}
      {/* ========================================================= */}

      <div
        className="att-card"
        style={{
          marginTop: 24,
          overflow: "hidden",
          border: "1px solid #eadfe4",
          borderRadius: 16,
        }}
      >
        {/* HEADER */}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 16,
            padding: 24,
            background: "#fff",
            borderBottom: "1px solid #eadfe4",
          }}
        >
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                color: "#9d123d",
                marginBottom: 8,
              }}
            >
              <BarChart3 size={22} />

              <span style={{ fontWeight: 700 }}>REGISTRATION ANALYTICS</span>
            </div>

            <h2
              style={{
                margin: 0,
                fontSize: 22,
                fontWeight: 750,
              }}
            >
              Reports & Export Center
            </h2>

            <p
              style={{
                margin: "8px 0 0",
                color: "#64748b",
              }}
            >
              Analyze registrations and export registration records.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-primary"
            onClick={exportRegistrationReport}
            disabled={reportRegistrations.length === 0}
            style={{
              background: "#9d123d",
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Download size={17} />
            Export CSV
          </button>
        </div>

        {/* ANALYTICS CARDS */}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
            gap: 16,
            padding: 24,
          }}
        >
          {/* TOTAL REGISTRATIONS */}

          <div
            style={{
              padding: 20,
              borderRadius: 14,
              background: "#fdf2f6",
              border: "1px solid #f1d9e3",
            }}
          >
            <div
              style={{
                color: "#9d123d",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              TOTAL REGISTRATIONS
            </div>

            <h2
              style={{
                fontSize: 30,
                margin: "12px 0 0",
                color: "#641e32",
              }}
            >
              {reportStats.totalRegistrations}
            </h2>
          </div>

          {/* REGISTERED STUDENTS */}

          <div
            style={{
              padding: 20,
              borderRadius: 14,
              background: "#f0fdf4",
              border: "1px solid #dcfce7",
            }}
          >
            <div
              style={{
                color: "#15803d",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              STUDENTS REGISTERED
            </div>

            <h2
              style={{
                fontSize: 30,
                margin: "12px 0 0",
                color: "#166534",
              }}
            >
              {reportStats.uniqueStudents}
            </h2>
          </div>

          {/* COMPULSORY */}

          <div
            style={{
              padding: 20,
              borderRadius: 14,
              background: "#eff6ff",
              border: "1px solid #dbeafe",
            }}
          >
            <div
              style={{
                color: "#1d4ed8",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              COMPULSORY REGISTRATIONS
            </div>

            <h2
              style={{
                fontSize: 30,
                margin: "12px 0 0",
                color: "#1e40af",
              }}
            >
              {reportStats.compulsoryCount}
            </h2>
          </div>

          {/* ELECTIVES */}

          <div
            style={{
              padding: 20,
              borderRadius: 14,
              background: "#faf5ff",
              border: "1px solid #e9d5ff",
            }}
          >
            <div
              style={{
                color: "#7e22ce",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              ELECTIVE REGISTRATIONS
            </div>

            <h2
              style={{
                fontSize: 30,
                margin: "12px 0 0",
                color: "#6b21a8",
              }}
            >
              {reportStats.electiveCount}
            </h2>
          </div>
        </div>

        {/* FILTER SECTION */}

        <div
          style={{
            padding: 24,
            borderTop: "1px solid #eadfe4",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 16,
              color: "#9d123d",
            }}
          >
            <Filter size={18} />

            <h3 style={{ margin: 0 }}>Report Filters</h3>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))",
              gap: 14,
            }}
          >
            {/* SEARCH */}

            <div className="att-form-group">
              <label className="att-label">Search</label>

              <div className="att-search">
                <Search size={17} />

                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Student, roll no, subject..."
                />
              </div>
            </div>

            {/* STATUS */}

            <div className="att-form-group">
              <label className="att-label">Registration Status</label>

              <select
                className="att-input"
                value={reportStatus}
                onChange={(e) => setReportStatus(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="registered">Registered</option>
                <option value="pending">Pending</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {/* SUBJECT TYPE */}

            <div className="att-form-group">
              <label className="att-label">Subject Type</label>

              <select
                className="att-input"
                value={reportSubjectType}
                onChange={(e) => setReportSubjectType(e.target.value)}
              >
                <option value="all">All Subjects</option>
                <option value="compulsory">Compulsory</option>
                <option value="elective">Elective</option>
              </select>
            </div>

            {/* COURSE */}

            <div className="att-form-group">
              <label className="att-label">Course</label>

              <select
                className="att-input"
                value={reportCourse}
                onChange={(e) => setReportCourse(e.target.value)}
              >
                <option value="all">All Courses</option>

                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.name}
                  </option>
                ))}
              </select>
            </div>

            {/* SECTION */}

            <div className="att-form-group">
              <label className="att-label">Section</label>

              <select
                className="att-input"
                value={reportSection}
                onChange={(e) => setReportSection(e.target.value)}
              >
                <option value="all">All Sections</option>

                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* RESET FILTERS */}

          <button
            type="button"
            className="att-btn att-btn-secondary"
            style={{ marginTop: 16 }}
            onClick={() => {
              setReportSearch("");
              setReportStatus("all");
              setReportSubjectType("all");
              setReportCourse("all");
              setReportSection("all");
            }}
          >
            Reset Filters
          </button>
        </div>

        {/* REPORT TABLE */}

        <div style={{ padding: 24 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 12,
              marginBottom: 16,
            }}
          >
            <h3 id="acad-registration-report" style={{ margin: 0 }}>Registration Report</h3>

            <span
              style={{
                background: "#fbedf1",
                color: "#9d123d",
                borderRadius: 20,
                padding: "7px 14px",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {reportRegistrations.length} Records
            </span>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="att-table" style={{ minWidth: 800 }}>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Roll Number</th>
                  <th>Subject</th>
                  <th>Subject Code</th>
                  <th>Type</th>
                  <th>Category</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {reportRegistrations.map((registration, index) => (
                  <tr
                    key={
                      registration.registrationId || registration.id || index
                    }
                  >
                    <td>
                      <strong>{registration.studentName || "—"}</strong>
                    </td>

                    <td>{registration.rollNumber || "—"}</td>

                    <td>{registration.subjectName || "—"}</td>

                    <td>{registration.subjectCode || "—"}</td>

                    <td>{getRegistrationType(registration)}</td>
                    <td>{getRegistrationCategory(registration)}</td>

                    <td>
                      <span className="att-badge att-badge-success">
                        {registration.registrationStatus || "—"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {reportRegistrations.length === 0 && (
              <div className="att-empty-state">
                <FileDown size={36} />

                <h3>No records found</h3>

                <p>Change your filters to see registration records.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
