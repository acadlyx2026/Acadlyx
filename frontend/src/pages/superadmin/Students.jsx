import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  UserRound,
  Users,
  UserCheck,
  UserX,
  X,
  GraduationCap,
  Mail,
  Phone,
  Building2,
  CalendarDays,
  Layers,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  KeyRound,
} from "lucide-react";

import api from "../../services/api";

const EMPTY_FORM = {
  name: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  gender: "",
  bloodGroup: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  pinCode: "",
  country: "India",
  guardianName: "",
  guardianRelationship: "",
  guardianPhone: "",
  guardianEmail: "",
  emergencyContact: "",
  admissionDate: "",
  studentCategory: "",
  nationality: "Indian",
  allergies: "",
  medicalInformation: "",
  courseId: "",
  departmentId: "",
  sectionId: "",
  academicYearId: "",
  semesterId: "",
};

function Students() {
  // =========================================================
  // STATE
  // =========================================================

  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [sections, setSections] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [semesters, setSemesters] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formStep, setFormStep] = useState(0);

  // Password reset
  const [resettingStudentId, setResettingStudentId] = useState(null);

  // Bulk registration
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkValidating, setBulkValidating] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkResults, setBulkResults] = useState(null);
  const [bulkImportResults, setBulkImportResults] = useState(null);
  const [bulkError, setBulkError] = useState("");

  // =========================================================
  // HELPERS
  // =========================================================

  const normalizeId = (value) => {
    if (value === null || value === undefined) return "";
    return String(value);
  };

  const getId = (item, ...keys) => {
    for (const key of keys) {
      if (
        item?.[key] !== undefined &&
        item?.[key] !== null &&
        item?.[key] !== ""
      ) {
        return item[key];
      }
    }

    return "";
  };

  const getRelationId = (item, directKeys, nestedKeys = []) => {
    const direct = getId(item, ...directKeys);

    if (direct !== "") return direct;

    for (const key of nestedKeys) {
      const nested = item?.[key];

      if (nested && typeof nested === "object") {
        const nestedId = getId(
          nested,
          "id",
          "departmentId",
          "sectionId",
          "academicYearId",
          "semesterId",
        );

        if (nestedId !== "") return nestedId;
      }
    }

    return "";
  };

  const getItemName = (item) =>
    item?.name ||
    item?.title ||
    item?.label ||
    item?.code ||
    item?.semesterName ||
    item?.sectionName ||
    "—";

  const extractList = (response, keys = []) => {
    let value = response?.data ?? response;

    if (Array.isArray(value)) return value;

    for (const key of keys) {
      if (Array.isArray(value?.[key])) return value[key];

      if (Array.isArray(value?.data?.[key])) {
        return value.data[key];
      }
    }

    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.result)) return value.result;

    return [];
  };

  const getStudentId = (student) =>
    getId(student, "studentId", "student_id", "id");

  // =========================================================
  // SEMESTER FILTER
  // Filter only using selected academic year.
  // =========================================================

  const filteredSemesters = useMemo(() => {
    if (!form.academicYearId) return [];

    return semesters.filter((semester) => {
      const yearId = getRelationId(
        semester,
        ["academicYearId", "academic_year_id"],
        ["academicYear", "academic_year"],
      );

      if (!yearId) return true;

      return normalizeId(yearId) === normalizeId(form.academicYearId);
    });
  }, [semesters, form.academicYearId]);

  // =========================================================
  // SECTION FILTER
  // Sections are common across departments and semesters.
  // Only academic year is considered.
  // =========================================================

  const filteredSections = useMemo(() => {
    if (!form.academicYearId) return [];

    return sections.filter((section) => {
      const yearId = getRelationId(
        section,
        ["academicYearId", "academic_year_id"],
        ["academicYear", "academic_year"],
      );

      const active =
        String(section.status || "active").toLowerCase() === "active";

      return (
        active &&
        yearId !== "" &&
        normalizeId(yearId) === normalizeId(form.academicYearId)
      );
    });
  }, [sections, form.academicYearId]);

  // =========================================================
  // MASTER DATA
  // =========================================================

  const fetchMasterData = async () => {
    const requests = [
      api.get("/superadmin/departments"),
      api.get("/superadmin/courses"),
      api.get("/superadmin/sections"),
      api.get("/superadmin/academic-years"),
      api.get("/superadmin/semesters"),
    ];

    const results = await Promise.allSettled(requests);

    const setters = [
      {
        setter: setDepartments,
        keys: ["departments"],
        name: "Departments",
      },
      {
        setter: setCourses,
        keys: ["courses"],
        name: "Courses",
      },
      {
        setter: setSections,
        keys: ["sections"],
        name: "Sections",
      },
      {
        setter: setAcademicYears,
        keys: ["academicYears", "academic_years", "years"],
        name: "Academic Years",
      },
      {
        setter: setSemesters,
        keys: ["semesters"],
        name: "Semesters",
      },
    ];

    results.forEach((result, index) => {
      const config = setters[index];

      if (result.status === "fulfilled") {
        config.setter(extractList(result.value, config.keys));
      } else {
        console.error(`${config.name} loading failed:`, result.reason);

        config.setter([]);

        if (config.name === "Sections") {
          setError(
            result.reason?.response?.data?.message ||
              "Unable to load sections.",
          );
        }
      }
    });
  };

  // =========================================================
  // FETCH STUDENTS
  // =========================================================

  const fetchStudents = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const response = await api.get("/superadmin/students");

      const list = extractList(response, ["students"]);

      setStudents(list);
      setError("");
    } catch (err) {
      console.error("Fetch students:", err);

      setError(err.response?.data?.message || "Failed to load students.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStudents();
    fetchMasterData();
  }, []);

  // =========================================================
  // SEARCH AND FILTER
  // =========================================================

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return students.filter((student) => {
      const matchesSearch =
        !query ||
        [
          student.name,
          student.email,
          student.phone,
          student.studentId,
          student.admissionNumber,
          student.rollNumber,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const status = String(student.status || "active").toLowerCase();

      const matchesStatus = statusFilter === "all" || status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [students, search, statusFilter]);

  // =========================================================
  // STATISTICS
  // =========================================================

  const activeStudents = students.filter(
    (student) => String(student.status || "active").toLowerCase() === "active",
  ).length;

  const inactiveStudents = students.filter(
    (student) => String(student.status || "").toLowerCase() === "inactive",
  ).length;

  // =========================================================
  // COURSE / DEPARTMENT HELPERS
  // =========================================================

  const getCourseName = (courseId) => {
    const course = courses.find(
      (item) =>
        normalizeId(getId(item, "courseId", "id")) === normalizeId(courseId),
    );

    return course ? getItemName(course) : "—";
  };

  const getName = (items, id, type) => {
    const keys = {
      department: ["departmentId", "department_id", "id"],
      section: ["sectionId", "section_id", "id"],
      academicYear: ["academicYearId", "academic_year_id", "id"],
      semester: ["semesterId", "semester_id", "id"],
    };

    const item = items.find((entry) =>
      (keys[type] || ["id"]).some(
        (key) => normalizeId(entry[key]) === normalizeId(id),
      ),
    );

    return item ? getItemName(item) : "—";
  };

  // =========================================================
  // CREATE STUDENT
  // =========================================================

  const openCreateModal = () => {
    setEditingStudent(null);
    setForm({ ...EMPTY_FORM });
    setFormStep(0);
    setError("");
    setShowModal(true);
  };

  // =========================================================
  // EDIT STUDENT - FETCH COMPLETE STUDENT DETAILS
  // =========================================================

  const openEditModal = async (student) => {
    try {
      setError("");

      const studentId = getStudentId(student);

      if (!studentId) {
        throw new Error("Student ID is missing.");
      }

      // Fetch the complete student record from Flask.
      const response = await api.get(`/superadmin/students/${studentId}`);

      // Backend response: { success: true, data: student }
      const fullStudent =
        response.data?.data || response.data?.student || response.data;

      if (!fullStudent || !fullStudent.studentId) {
        throw new Error("Unable to load complete student details.");
      }

      setEditingStudent(fullStudent);

      const departmentId = getId(fullStudent, "departmentId", "department_id");

      const courseId = getId(fullStudent, "courseId", "course_id");

      setForm({
        ...EMPTY_FORM,

        name: fullStudent.name || "",
        email: fullStudent.email || "",
        phone: fullStudent.phone || "",

        dateOfBirth: fullStudent.dateOfBirth || "",
        gender: fullStudent.gender || "",
        bloodGroup: fullStudent.bloodGroup || "",

        addressLine1: fullStudent.addressLine1 || "",
        addressLine2: fullStudent.addressLine2 || "",
        city: fullStudent.city || "",
        state: fullStudent.state || "",
        pinCode: fullStudent.pinCode || "",
        country: fullStudent.country || "India",

        guardianName: fullStudent.guardianName || "",
        guardianRelationship: fullStudent.guardianRelationship || "",
        guardianPhone: fullStudent.guardianPhone || "",
        guardianEmail: fullStudent.guardianEmail || "",

        emergencyContact: fullStudent.emergencyContact || "",

        admissionDate: fullStudent.admissionDate || "",
        studentCategory: fullStudent.studentCategory || "",
        nationality: fullStudent.nationality || "Indian",
        allergies: fullStudent.allergies || "",
        medicalInformation: fullStudent.medicalInformation || "",

        courseId: normalizeId(courseId),
        departmentId: normalizeId(departmentId),

        sectionId: normalizeId(getId(fullStudent, "sectionId", "section_id")),

        academicYearId: normalizeId(
          getId(fullStudent, "academicYearId", "academic_year_id"),
        ),

        semesterId: normalizeId(
          getId(fullStudent, "semesterId", "semester_id"),
        ),
      });

      // Infer course only when there is exactly one match.
      if (!courseId) {
        const matchingCourses = courses.filter(
          (course) =>
            normalizeId(getId(course, "departmentId", "department_id")) ===
            normalizeId(departmentId),
        );

        if (matchingCourses.length === 1) {
          setForm((previous) => ({
            ...previous,
            courseId: normalizeId(getId(matchingCourses[0], "courseId", "id")),
          }));
        }
      }

      setFormStep(0);
      setShowModal(true);
    } catch (err) {
      console.error("Load student details error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load student details.",
      );
    }
  };

  // =========================================================
  // CLOSE STUDENT MODAL
  // =========================================================

  const closeModal = () => {
    if (saving) return;

    setShowModal(false);
    setEditingStudent(null);
    setForm({ ...EMPTY_FORM });
    setFormStep(0);
    setError("");
  };

  // =========================================================
  // FORM CHANGE
  // =========================================================

  const handleChange = (event) => {
    const { name, value } = event.target;

    setError("");

    setForm((previous) => {
      const updated = {
        ...previous,
        [name]: value,
      };

      if (name === "courseId") {
        const selectedCourse = courses.find(
          (course) =>
            normalizeId(getId(course, "courseId", "id")) === normalizeId(value),
        );

        updated.departmentId = selectedCourse
          ? normalizeId(getId(selectedCourse, "departmentId", "department_id"))
          : "";

        updated.sectionId = "";
      }

      if (name === "academicYearId") {
        updated.semesterId = "";
        updated.sectionId = "";
      }

      return updated;
    });
  };

  // =========================================================
  // MULTI-STEP REGISTRATION VALIDATION
  // =========================================================

  const validateFormStep = (step) => {
    if (step === 0) {
      if (!form.name.trim()) return "Student name is required.";
      if (!form.email.trim()) return "Email address is required.";
      if (!form.dateOfBirth || !form.gender) {
        return "Date of birth and gender are required.";
      }
      return "";
    }

    if (step === 1) {
      if (
        !form.addressLine1.trim() ||
        !form.city.trim() ||
        !form.state.trim() ||
        !/^\d{6}$/.test(form.pinCode.trim()) ||
        !form.country.trim()
      ) {
        return "Enter a complete address and a valid 6-digit PIN code.";
      }

      if (
        !form.guardianName.trim() ||
        !form.guardianRelationship ||
        !form.guardianPhone.trim() ||
        !form.emergencyContact.trim()
      ) {
        return "Complete the required guardian and emergency contact details.";
      }
      return "";
    }

    if (step === 2) {
      if (!form.admissionDate) return "Admission date is required.";
      return "";
    }

    if (step === 3) {
      if (!form.courseId) return "Please select a course.";
      if (!form.departmentId) {
        return "The selected course is not linked to a department.";
      }
      if (!form.academicYearId) return "Please select an academic year.";
      if (!form.semesterId) return "Please select a semester.";
      if (!form.sectionId) return "Please select a section.";
      return "";
    }

    return "";
  };

  const handleNextStep = () => {
    const validationMessage = validateFormStep(formStep);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }
    setError("");
    setFormStep((previous) => Math.min(previous + 1, 3));
  };

  const handlePreviousStep = () => {
    setError("");
    setFormStep((previous) => Math.max(previous - 1, 0));
  };

  // =========================================================
  // SAVE STUDENT
  // =========================================================

  const handleSave = async (event) => {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Student name is required.");
      return;
    }

    if (!form.email.trim()) {
      setError("Email address is required.");
      return;
    }

    if (!form.courseId) {
      setError("Please select a course.");
      return;
    }

    if (!form.departmentId) {
      setError("The selected course is not linked to a department.");
      return;
    }

    if (!form.academicYearId) {
      setError("Please select an academic year.");
      return;
    }

    if (!form.semesterId) {
      setError("Please select a semester.");
      return;
    }

    if (!form.sectionId) {
      setError("Please select a section.");
      return;
    }

    if (!form.dateOfBirth || !form.gender) {
      setError("Date of birth and gender are required.");
      return;
    }

    if (
      !form.addressLine1.trim() ||
      !form.city.trim() ||
      !form.state.trim() ||
      !/^\d{6}$/.test(form.pinCode.trim()) ||
      !form.country.trim()
    ) {
      setError("Enter a complete address and a valid 6-digit PIN code.");
      return;
    }

    if (
      !form.guardianName.trim() ||
      !form.guardianRelationship ||
      !form.guardianPhone.trim() ||
      !form.emergencyContact.trim()
    ) {
      setError(
        "Guardian name, relationship, phone, and emergency contact are required.",
      );
      return;
    }

    if (!form.admissionDate) {
      setError("Admission date is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const payload = {
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        dateOfBirth: form.dateOfBirth,
        gender: form.gender,
        bloodGroup: form.bloodGroup,
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pinCode: form.pinCode.trim(),
        country: form.country.trim(),
        guardianName: form.guardianName.trim(),
        guardianRelationship: form.guardianRelationship,
        guardianPhone: form.guardianPhone.trim(),
        guardianEmail: form.guardianEmail.trim().toLowerCase(),
        emergencyContact: form.emergencyContact.trim(),
        admissionDate: form.admissionDate,
        studentCategory: form.studentCategory,
        nationality: form.nationality.trim(),
        allergies: form.allergies.trim(),
        medicalInformation: form.medicalInformation.trim(),
        courseId: form.courseId,
        departmentId: form.departmentId,
        sectionId: form.sectionId,
        academicYearId: form.academicYearId,
        semesterId: form.semesterId,
      };

      if (editingStudent) {
        const studentId = getStudentId(editingStudent);

        if (!studentId) {
          throw new Error("Student ID is missing.");
        }

        await api.put(`/superadmin/students/${studentId}`, payload);
      } else {
        await api.post("/superadmin/students", payload);
      }

      setShowModal(false);
      setEditingStudent(null);
      setForm({ ...EMPTY_FORM });
      setFormStep(0);

      await fetchStudents(true);
    } catch (err) {
      console.error("Save student error:", err);

      setError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          err.message ||
          "Failed to save student.",
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================================
  // CHANGE STUDENT STATUS
  // =========================================================

  const handleToggleStatus = async (student) => {
    const studentId = getStudentId(student);

    if (!studentId) {
      setError("Student ID is missing.");
      return;
    }

    const currentStatus = String(student.status || "active").toLowerCase();

    const nextStatus = currentStatus === "active" ? "inactive" : "active";

    try {
      await api.patch(`/superadmin/students/${studentId}/status`, {
        status: nextStatus,
      });

      await fetchStudents(true);
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to update student status.",
      );
    }
  };

  // =========================================================
  // DELETE STUDENT
  // =========================================================

  const handleDelete = async (student) => {
    const studentId = getStudentId(student);

    if (!studentId) {
      setError("Student ID is missing.");
      return;
    }

    const confirmed = window.confirm(
      `Delete student "${student.name}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    try {
      await api.delete(`/superadmin/students/${studentId}`);

      await fetchStudents(true);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete student.");
    }
  };

  // =========================================================
  // SEND PASSWORD RESET LINK
  // Backend:
  // POST /superadmin/credentials/users/<user_id>/reset-password
  // =========================================================

  const handleSendResetLink = async (student) => {
    const studentId = getStudentId(student);
    const userId = getId(student, "userId", "user_id");

    if (!userId) {
      setError(
        "Unable to find the student's user account. Please check the student record.",
      );
      return;
    }

    const confirmed = window.confirm(
      `Send a password reset link to ${student.email}?`,
    );

    if (!confirmed) return;

    try {
      setResettingStudentId(studentId);
      setError("");

      const response = await api.post(
        `/superadmin/credentials/users/${userId}/reset-password`,
      );

      window.alert(
        response.data?.message || "Password reset link sent successfully.",
      );
    } catch (err) {
      console.error("Password reset error:", err);

      setError(
        err.response?.data?.message || "Failed to send password reset email.",
      );
    } finally {
      setResettingStudentId(null);
    }
  };

  // =========================================================
  // BULK REGISTRATION
  // =========================================================

  const openBulkModal = () => {
    setBulkFile(null);
    setBulkResults(null);
    setBulkImportResults(null);
    setBulkError("");
    setShowBulkModal(true);
  };

  const closeBulkModal = () => {
    if (bulkValidating || bulkImporting) return;

    setShowBulkModal(false);
    setBulkFile(null);
    setBulkResults(null);
    setBulkImportResults(null);
    setBulkError("");
  };

  // =========================================================
  // DOWNLOAD EXCEL TEMPLATE
  // =========================================================

  const downloadBulkTemplate = async () => {
    try {
      setBulkError("");

      const response = await api.get("/superadmin/students/bulk/template", {
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = "Acadlyx_Student_Import_Template.xlsx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      setBulkError(
        err.response?.data?.message || "Failed to download Excel template.",
      );
    }
  };

  // =========================================================
  // VALIDATE EXCEL
  // =========================================================

  const validateBulkFile = async () => {
    if (!bulkFile) {
      setBulkError("Please select an Excel file.");
      return;
    }

    if (!bulkFile.name.toLowerCase().endsWith(".xlsx")) {
      setBulkError("Only .xlsx files are supported.");
      return;
    }

    const formData = new FormData();
    formData.append("file", bulkFile);

    try {
      setBulkValidating(true);
      setBulkError("");
      setBulkResults(null);
      setBulkImportResults(null);

      const response = await api.post(
        "/superadmin/students/bulk/validate",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );

      setBulkResults(response.data);
    } catch (err) {
      setBulkError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Excel validation failed.",
      );
    } finally {
      setBulkValidating(false);
    }
  };

  // =========================================================
  // IMPORT VALID STUDENTS
  // =========================================================

  const importBulkStudents = async () => {
    if (!bulkFile || !bulkResults) {
      setBulkError("Please validate the Excel file first.");
      return;
    }

    const validCount = Number(bulkResults.validRecords ?? 0);

    const invalidCount = Number(bulkResults.invalidRecords ?? 0);

    if (validCount <= 0) {
      setBulkError("There are no valid student records to import.");
      return;
    }

    if (invalidCount > 0) {
      setBulkError("Please correct all invalid records before importing.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to import ${validCount} students?`,
    );

    if (!confirmed) return;

    const formData = new FormData();
    formData.append("file", bulkFile);

    try {
      setBulkImporting(true);
      setBulkError("");
      setBulkImportResults(null);

      const response = await api.post(
        "/superadmin/students/bulk/import",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );

      setBulkImportResults(response.data);

      await fetchStudents(true);
    } catch (err) {
      setBulkError(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Student import failed.",
      );
    } finally {
      setBulkImporting(false);
    }
  };

  // =========================================================
  // PAGE UI
  // =========================================================

  return (
    <div className="att-page students-page">
      <div className="att-container">
        {/* PAGE HEADER */}

        <div className="att-page-header students-header">
          <div className="att-page-heading">
            <div className="att-eyebrow">ACADEMIC MANAGEMENT</div>

            <h1 className="att-page-title">Students</h1>

            <p className="att-page-description">
              Manage student records, academic details, and enrollment.
            </p>
          </div>

          <div className="students-header-actions">
            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={() => fetchStudents(true)}
              disabled={refreshing}
            >
              <RefreshCw size={16} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <button
              type="button"
              className="att-btn att-btn-secondary"
              onClick={openBulkModal}
            >
              <FileSpreadsheet size={17} />
              Bulk Add Students
            </button>

            <button
              type="button"
              className="att-btn att-btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={17} />
              Add Student
            </button>
          </div>
        </div>

        {/* STATISTICS */}

        <div className="att-stats-grid students-stats-grid">
          <div className="att-stat-card">
            <span className="att-stat-label">Total Students</span>

            <div className="att-stat-value">{students.length}</div>

            <div className="att-stat-icon">
              <Users size={21} />
            </div>
          </div>

          <div className="att-stat-card">
            <span className="att-stat-label">Active Students</span>

            <div className="att-stat-value">{activeStudents}</div>

            <div className="att-stat-icon students-icon-green">
              <UserCheck size={21} />
            </div>
          </div>

          <div className="att-stat-card">
            <span className="att-stat-label">Inactive Students</span>

            <div className="att-stat-value">{inactiveStudents}</div>

            <div className="att-stat-icon students-icon-red">
              <UserX size={21} />
            </div>
          </div>

          <div className="att-stat-card">
            <span className="att-stat-label">Filtered Students</span>

            <div className="att-stat-value">{filteredStudents.length}</div>

            <div className="att-stat-icon">
              <GraduationCap size={21} />
            </div>
          </div>
        </div>

        {/* ERROR */}

        {error && (
          <div className="att-alert att-alert-danger students-alert">
            <span>{error}</span>

            <button
              type="button"
              className="students-alert-close"
              onClick={() => setError("")}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* SEARCH AND FILTER */}

        <div className="att-card students-filter-card">
          <div className="students-toolbar">
            <div className="att-search students-search">
              <Search size={17} />

              <input
                type="text"
                placeholder="Search name, email, roll number..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>

            <select
              className="att-select students-status-filter"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {/* STUDENT TABLE */}

        <div className="att-card att-table-card students-table-card">
          <div className="att-table-header students-table-header">
            <div>
              <h2 className="att-card-title">Student Directory</h2>

              <p className="att-card-description">
                {filteredStudents.length} student
                {filteredStudents.length !== 1 ? "s" : ""} found
              </p>
            </div>
          </div>

          {loading ? (
            <div className="att-empty-state">Loading students...</div>
          ) : filteredStudents.length === 0 ? (
            <div className="att-empty-state students-empty">
              <UserRound size={38} />

              <h3>No students found</h3>

              <p>Try changing your search or create a new student.</p>

              <button
                type="button"
                className="att-btn att-btn-primary"
                onClick={openCreateModal}
              >
                <Plus size={16} />
                Add Student
              </button>
            </div>
          ) : (
            <div className="att-table-container">
              <table className="att-table students-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Admission No.</th>
                    <th>Roll No.</th>
                    <th>Course</th>
                    <th>Department</th>
                    <th>Section</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredStudents.map((student) => {
                    const studentId = getStudentId(student);

                    const status = String(
                      student.status || "active",
                    ).toLowerCase();

                    return (
                      <tr key={studentId}>
                        <td>
                          <div className="students-profile-cell">
                            <div className="students-avatar">
                              {student.name?.charAt(0)?.toUpperCase() || "S"}
                            </div>

                            <div className="students-profile-info">
                              <strong>{student.name || "—"}</strong>

                              <span>{student.email || "No email"}</span>
                            </div>
                          </div>
                        </td>

                        <td>{student.admissionNumber || "—"}</td>

                        <td>{student.rollNumber || "—"}</td>

                        <td>
                          {getCourseName(
                            getId(student, "courseId", "course_id"),
                          )}
                        </td>

                        <td>
                          {getName(
                            departments,
                            getId(student, "departmentId", "department_id"),
                            "department",
                          )}
                        </td>

                        <td>
                          {getName(
                            sections,
                            getId(student, "sectionId", "section_id"),
                            "section",
                          )}
                        </td>

                        <td>
                          <button
                            type="button"
                            className={`att-badge students-status-badge ${
                              status === "active"
                                ? "att-badge-success"
                                : "att-badge-danger"
                            }`}
                            onClick={() => handleToggleStatus(student)}
                          >
                            {status === "active" ? "Active" : "Inactive"}
                          </button>
                        </td>

                        <td>
                          <div className="students-action-buttons">
                            {/* PASSWORD RESET */}

                            <button
                              type="button"
                              className="students-icon-button"
                              title="Send Password Reset Link"
                              onClick={() => handleSendResetLink(student)}
                              disabled={resettingStudentId === studentId}
                            >
                              {resettingStudentId === studentId ? (
                                <RefreshCw size={15} className="animate-spin" />
                              ) : (
                                <KeyRound size={15} />
                              )}
                            </button>

                            {/* EDIT */}

                            <button
                              type="button"
                              className="students-icon-button"
                              title="Edit Student"
                              onClick={() => openEditModal(student)}
                            >
                              <Pencil size={15} />
                            </button>

                            {/* DELETE */}

                            <button
                              type="button"
                              className="students-icon-button students-delete-button"
                              title="Delete Student"
                              onClick={() => handleDelete(student)}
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
            </div>
          )}
        </div>

        {/* ===================================================
            ADD / EDIT STUDENT MODAL
        =================================================== */}

        {showModal && (
          <div
            className="students-modal-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeModal();
              }
            }}
          >
            <div className="students-modal">
              {/* HEADER */}

              <div className="students-modal-header">
                <div className="students-modal-heading-icon">
                  <GraduationCap size={22} />
                </div>

                <div className="students-modal-heading">
                  <h2>{editingStudent ? "Edit Student" : "Add New Student"}</h2>

                  <p>
                    {editingStudent
                      ? "Update student information."
                      : "Enter details to create a student account."}
                  </p>
                </div>

                <button
                  type="button"
                  className="students-modal-close"
                  onClick={closeModal}
                  disabled={saving}
                >
                  <X size={19} />
                </button>
              </div>

              {/* REGISTRATION PROGRESS */}

              <div className="students-stepper">
                {["Personal", "Contact", "Additional", "Academic"].map(
                  (label, index) => (
                    <div
                      key={label}
                      className={`students-step ${
                        formStep === index
                          ? "active"
                          : formStep > index
                            ? "completed"
                            : ""
                      }`}
                    >
                      <div className="students-step-number">
                        {formStep > index ? "✓" : index + 1}
                      </div>
                      <span>{label}</span>
                    </div>
                  ),
                )}
              </div>

              {/* FORM */}

              <form
                className="students-form"
                data-step={formStep}
                onSubmit={handleSave}
                noValidate
              >
                {/* PERSONAL INFORMATION */}

                <div className={`students-form-section ${formStep === 0 ? "" : "students-step-hidden"}`}>
                  <h3>Personal Information</h3>

                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">Student Name *</label>

                      <div className="students-input-icon">
                        <UserRound size={16} />

                        <input
                          className="att-input"
                          type="text"
                          name="name"
                          value={form.name}
                          onChange={handleChange}
                          placeholder="Enter student name"
                          required
                        />
                      </div>
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Email Address *</label>

                      <div className="students-input-icon">
                        <Mail size={16} />

                        <input
                          className="att-input"
                          type="email"
                          name="email"
                          value={form.email}
                          onChange={handleChange}
                          placeholder="student@example.com"
                          required
                        />
                      </div>
                    </div>

                    <div className="att-form-group">
                      <label className="att-label">Phone Number</label>

                      <div className="students-input-icon">
                        <Phone size={16} />

                        <input
                          className="att-input"
                          type="tel"
                          name="phone"
                          value={form.phone}
                          onChange={handleChange}
                          placeholder="Enter phone number"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* PERSONAL DETAILS */}
                <div className={`students-form-section ${formStep === 0 ? "" : "students-step-hidden"}`}>
                  <h3>Personal Details</h3>
                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">Date of Birth *</label>
                      <input
                        className="att-input"
                        type="date"
                        name="dateOfBirth"
                        value={form.dateOfBirth}
                        onChange={handleChange}
                        max={new Date().toISOString().split("T")[0]}
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Gender *</label>
                      <select
                        className="att-select"
                        name="gender"
                        value={form.gender}
                        onChange={handleChange}
                        required
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Other">Other</option>
                        <option value="Prefer not to say">
                          Prefer not to say
                        </option>
                      </select>
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Blood Group</label>
                      <select
                        className="att-select"
                        name="bloodGroup"
                        value={form.bloodGroup}
                        onChange={handleChange}
                      >
                        <option value="">Select Blood Group</option>
                        {["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"].map(
                          (group) => (
                            <option key={group} value={group}>
                              {group}
                            </option>
                          ),
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                {/* ADDRESS INFORMATION */}
                <div className={`students-form-section ${formStep === 1 ? "" : "students-step-hidden"}`}>
                  <h3>Address Information</h3>
                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">Address Line 1 *</label>
                      <input
                        className="att-input"
                        name="addressLine1"
                        value={form.addressLine1}
                        onChange={handleChange}
                        placeholder="House number, street, area"
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Address Line 2</label>
                      <input
                        className="att-input"
                        name="addressLine2"
                        value={form.addressLine2}
                        onChange={handleChange}
                        placeholder="Landmark (optional)"
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">City *</label>
                      <input
                        className="att-input"
                        name="city"
                        value={form.city}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">State *</label>
                      <input
                        className="att-input"
                        name="state"
                        value={form.state}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">PIN Code *</label>
                      <input
                        className="att-input"
                        name="pinCode"
                        inputMode="numeric"
                        maxLength={6}
                        pattern="[0-9]{6}"
                        value={form.pinCode}
                        onChange={handleChange}
                        placeholder="6-digit PIN code"
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Country *</label>
                      <input
                        className="att-input"
                        name="country"
                        value={form.country}
                        onChange={handleChange}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* PARENT / GUARDIAN INFORMATION */}
                <div className={`students-form-section ${formStep === 1 ? "" : "students-step-hidden"}`}>
                  <h3>Parent / Guardian Information</h3>
                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">Guardian Name *</label>
                      <input
                        className="att-input"
                        name="guardianName"
                        value={form.guardianName}
                        onChange={handleChange}
                        placeholder="Enter guardian name"
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Relationship *</label>
                      <select
                        className="att-select"
                        name="guardianRelationship"
                        value={form.guardianRelationship}
                        onChange={handleChange}
                        required
                      >
                        <option value="">Select Relationship</option>
                        <option value="Father">Father</option>
                        <option value="Mother">Mother</option>
                        <option value="Guardian">Guardian</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Guardian Phone *</label>
                      <input
                        className="att-input"
                        type="tel"
                        name="guardianPhone"
                        value={form.guardianPhone}
                        onChange={handleChange}
                        placeholder="Enter guardian phone"
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Guardian Email</label>
                      <input
                        className="att-input"
                        type="email"
                        name="guardianEmail"
                        value={form.guardianEmail}
                        onChange={handleChange}
                        placeholder="guardian@example.com"
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Emergency Contact *</label>
                      <input
                        className="att-input"
                        type="tel"
                        name="emergencyContact"
                        value={form.emergencyContact}
                        onChange={handleChange}
                        placeholder="Emergency phone number"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* ADDITIONAL INFORMATION */}
                <div className={`students-form-section ${formStep === 2 ? "" : "students-step-hidden"}`}>
                  <h3>Additional Information</h3>
                  <div className="att-form-grid">
                    <div className="att-form-group">
                      <label className="att-label">Admission Date *</label>
                      <input
                        className="att-input"
                        type="date"
                        name="admissionDate"
                        value={form.admissionDate}
                        onChange={handleChange}
                        required
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Student Category</label>
                      <select
                        className="att-select"
                        name="studentCategory"
                        value={form.studentCategory}
                        onChange={handleChange}
                      >
                        <option value="">Select Category</option>
                        <option value="General">General</option>
                        <option value="OBC">OBC</option>
                        <option value="SC">SC</option>
                        <option value="ST">ST</option>
                        <option value="EWS">EWS</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Nationality</label>
                      <input
                        className="att-input"
                        name="nationality"
                        value={form.nationality}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Allergies</label>
                      <textarea
                        className="att-input"
                        name="allergies"
                        rows={3}
                        value={form.allergies}
                        onChange={handleChange}
                        placeholder="Optional"
                      />
                    </div>
                    <div className="att-form-group">
                      <label className="att-label">Medical Information</label>
                      <textarea
                        className="att-input"
                        name="medicalInformation"
                        rows={3}
                        value={form.medicalInformation}
                        onChange={handleChange}
                        placeholder="Optional; share only information necessary for student safety"
                      />
                    </div>
                  </div>
                </div>

                {/* ACADEMIC INFORMATION */}

                <div className={`students-form-section ${formStep === 3 ? "" : "students-step-hidden"}`}>
                  <h3>Academic Information</h3>

                  <div className="att-form-grid">
                    {/* COURSE */}

                    <div className="att-form-group">
                      <label className="att-label">Course *</label>

                      <div className="students-input-icon">
                        <GraduationCap size={16} />

                        <select
                          className="att-select"
                          name="courseId"
                          value={form.courseId}
                          onChange={handleChange}
                          required
                        >
                          <option value="">Select Course</option>

                          {courses
                            .filter(
                              (course) =>
                                String(
                                  course.status || "active",
                                ).toLowerCase() === "active",
                            )
                            .map((course) => {
                              const id = getId(course, "courseId", "id");

                              return (
                                <option key={id} value={id}>
                                  {getItemName(course)}
                                </option>
                              );
                            })}
                        </select>
                      </div>
                    </div>

                    {/* DEPARTMENT */}

                    <div className="att-form-group">
                      <label className="att-label">Department *</label>

                      <div className="students-input-icon">
                        <Building2 size={16} />

                        <select
                          className="att-select"
                          name="departmentId"
                          value={form.departmentId}
                          disabled
                          required
                        >
                          <option value="">Select a course first</option>

                          {departments.map((department) => {
                            const id = getId(department, "departmentId", "id");

                            return (
                              <option key={id} value={id}>
                                {getItemName(department)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {/* ACADEMIC YEAR */}

                    <div className="att-form-group">
                      <label className="att-label">Academic Year *</label>

                      <div className="students-input-icon">
                        <CalendarDays size={16} />

                        <select
                          className="att-select"
                          name="academicYearId"
                          value={form.academicYearId}
                          onChange={handleChange}
                          required
                        >
                          <option value="">Select Academic Year</option>

                          {academicYears.map((year) => {
                            const id = getId(year, "academicYearId", "id");

                            return (
                              <option key={id} value={id}>
                                {getItemName(year)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {/* SEMESTER */}

                    <div className="att-form-group">
                      <label className="att-label">Semester *</label>

                      <div className="students-input-icon">
                        <GraduationCap size={16} />

                        <select
                          className="att-select"
                          name="semesterId"
                          value={form.semesterId}
                          onChange={handleChange}
                          required
                          disabled={!form.academicYearId}
                        >
                          <option value="">
                            {form.academicYearId
                              ? "Select Semester"
                              : "Select Academic Year First"}
                          </option>

                          {filteredSemesters.map((semester) => {
                            const id = getId(semester, "semesterId", "id");

                            return (
                              <option key={id} value={id}>
                                {getItemName(semester)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>

                    {/* SECTION */}

                    <div className="att-form-group">
                      <label className="att-label">Section *</label>

                      <div className="students-input-icon">
                        <Layers size={16} />

                        <select
                          className="att-select"
                          name="sectionId"
                          value={form.sectionId}
                          onChange={handleChange}
                          required
                          disabled={!form.academicYearId}
                        >
                          <option value="">
                            {!form.academicYearId
                              ? "Select Academic Year First"
                              : filteredSections.length === 0
                                ? "No Active Sections For This Academic Year"
                                : "Select Section"}
                          </option>

                          {filteredSections.map((section) => {
                            const id = getId(
                              section,
                              "sectionId",
                              "section_id",
                              "id",
                            );

                            if (!id) return null;

                            return (
                              <option key={id} value={id}>
                                {getItemName(section)}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* SECTION INFORMATION */}

                  <div className="students-info-box students-academic-info">
                    <GraduationCap size={18} />

                    <p>
                      Sections are common across all departments and semesters.
                      Select an academic year to view its active sections.
                    </p>
                  </div>
                </div>

                {/* ACCOUNT INFORMATION */}

                {!editingStudent && (
                  <div className="students-info-box students-account-info">
                    <GraduationCap size={18} />

                    <p>
                      Admission number, roll number, and temporary password will
                      be generated automatically. Login credentials will be sent
                      to the student's email.
                    </p>
                  </div>
                )}

                {/* ERROR */}

                {error && (
                  <div className="att-alert att-alert-danger">{error}</div>
                )}

                {/* FOOTER */}

                <div className="students-modal-footer students-step-footer">
                  <button
                    type="button"
                    className="att-btn att-btn-secondary"
                    onClick={formStep === 0 ? closeModal : handlePreviousStep}
                    disabled={saving}
                  >
                    {formStep === 0 ? "Cancel" : "Previous"}
                  </button>

                  {formStep < 3 ? (
                    <button
                      type="button"
                      className="att-btn att-btn-primary"
                      onClick={handleNextStep}
                      disabled={saving}
                    >
                      Continue <span aria-hidden="true">→</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="att-btn att-btn-primary"
                      disabled={saving}
                    >
                      {saving
                        ? "Saving..."
                        : editingStudent
                          ? "Save Changes"
                          : "Create Student"}
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ===================================================
            BULK STUDENT REGISTRATION MODAL
        =================================================== */}

        {showBulkModal && (
          <div
            className="students-modal-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                closeBulkModal();
              }
            }}
          >
            <div className="students-modal students-bulk-modal">
              {/* HEADER */}

              <div className="students-modal-header">
                <div className="students-modal-heading-icon">
                  <FileSpreadsheet size={22} />
                </div>

                <div className="students-modal-heading">
                  <h2>Bulk Student Registration</h2>

                  <p>
                    Upload an Excel sheet to validate multiple student records.
                  </p>
                </div>

                <button
                  type="button"
                  className="students-modal-close"
                  onClick={closeBulkModal}
                  disabled={bulkValidating || bulkImporting}
                >
                  <X size={19} />
                </button>
              </div>

              <div className="students-form">
                {/* TEMPLATE */}

                <div className="students-info-box">
                  <Download size={20} />

                  <div>
                    <strong>Step 1: Download the template</strong>

                    <p>
                      Keep the column headings unchanged and enter one student
                      per row.
                    </p>

                    <button
                      type="button"
                      className="att-btn att-btn-secondary"
                      onClick={downloadBulkTemplate}
                      style={{ marginTop: "10px" }}
                    >
                      <Download size={16} />
                      Download Excel Template
                    </button>
                  </div>
                </div>

                {/* FILE UPLOAD */}

                <div className="students-form-section">
                  <h3>Step 2: Select Excel File</h3>

                  <label className="att-label" htmlFor="bulk-student-file">
                    Excel file (.xlsx)
                  </label>

                  <input
                    id="bulk-student-file"
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="att-input"
                    onChange={(event) => {
                      setBulkFile(event.target.files?.[0] || null);

                      setBulkResults(null);
                      setBulkImportResults(null);
                      setBulkError("");
                    }}
                  />

                  {bulkFile && (
                    <div
                      className="students-info-box"
                      style={{ marginTop: "12px" }}
                    >
                      <FileSpreadsheet size={18} />
                      <p>{bulkFile.name}</p>
                    </div>
                  )}
                </div>

                {/* BULK ERROR */}

                {bulkError && (
                  <div className="att-alert att-alert-danger">
                    <AlertCircle size={16} />
                    {bulkError}
                  </div>
                )}

                {/* VALIDATE */}

                <button
                  type="button"
                  className="att-btn att-btn-primary"
                  onClick={validateBulkFile}
                  disabled={!bulkFile || bulkValidating || bulkImporting}
                >
                  <Upload size={16} />

                  {bulkValidating
                    ? "Validating Excel..."
                    : "Validate Excel File"}
                </button>

                {/* VALIDATION RESULTS */}

                {bulkResults && (
                  <div className="students-form-section">
                    <h3>Validation Results</h3>

                    <div className="att-stats-grid">
                      <div className="att-stat-card">
                        <span className="att-stat-label">Total Records</span>

                        <div className="att-stat-value">
                          {bulkResults.totalRecords ?? 0}
                        </div>
                      </div>

                      <div className="att-stat-card">
                        <span className="att-stat-label">Valid Records</span>

                        <div className="att-stat-value">
                          {bulkResults.validRecords ?? 0}
                        </div>
                      </div>

                      <div className="att-stat-card">
                        <span className="att-stat-label">Invalid Records</span>

                        <div className="att-stat-value">
                          {bulkResults.invalidRecords ?? 0}
                        </div>
                      </div>
                    </div>

                    {bulkResults.records?.length > 0 && (
                      <div
                        className="att-table-container"
                        style={{
                          maxHeight: "360px",
                          overflow: "auto",
                        }}
                      >
                        <table className="att-table">
                          <thead>
                            <tr>
                              <th>Name</th>
                              <th>Email</th>
                              <th>Validation</th>
                              <th>Issues</th>
                            </tr>
                          </thead>

                          <tbody>
                            {bulkResults.records.map((record, index) => (
                              <tr key={record.email || index}>
                                <td>{record.name || "—"}</td>

                                <td>{record.email || "—"}</td>

                                <td>
                                  {record.valid ? (
                                    <span className="att-badge att-badge-success">
                                      <CheckCircle2 size={14} />
                                      Valid
                                    </span>
                                  ) : (
                                    <span className="att-badge att-badge-danger">
                                      <AlertCircle size={14} />
                                      Invalid
                                    </span>
                                  )}
                                </td>

                                <td>
                                  {record.errors?.length
                                    ? record.errors.join("; ")
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* IMPORT BUTTON */}

                    {Number(bulkResults.validRecords || 0) > 0 &&
                      Number(bulkResults.invalidRecords || 0) === 0 && (
                        <button
                          type="button"
                          className="att-btn att-btn-primary"
                          onClick={importBulkStudents}
                          disabled={bulkImporting}
                          style={{ marginTop: "16px" }}
                        >
                          <Upload size={16} />

                          {bulkImporting
                            ? "Importing Students..."
                            : `Import ${bulkResults.validRecords} Students`}
                        </button>
                      )}
                  </div>
                )}

                {/* IMPORT RESULTS */}

                {bulkImportResults && (
                  <div className="students-info-box">
                    <CheckCircle2 size={20} />

                    <div>
                      <strong>Import completed</strong>

                      <p>
                        {bulkImportResults.message ||
                          "Student import request completed successfully."}
                      </p>

                      {bulkImportResults.importedRecords !== undefined && (
                        <p>Imported: {bulkImportResults.importedRecords}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* FOOTER */}

              <div className="students-modal-footer">
                <button
                  type="button"
                  className="att-btn att-btn-secondary"
                  onClick={closeBulkModal}
                  disabled={bulkValidating || bulkImporting}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default Students;
