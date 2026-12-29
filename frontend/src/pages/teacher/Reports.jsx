import { useEffect, useState } from "react";
import {
  FileText,
  Download,
  BookOpen,
  Users,
  CalendarDays,
  AlertTriangle,
  BarChart3,
  GraduationCap,
  Filter,
  FileSpreadsheet,
  CalendarRange,
  ClipboardList,
} from "lucide-react";



function Reports() {
  const [subjects, setSubjects] = useState([]);
  const [sections, setSections] = useState([]);
  const [students, setStudents] = useState([]);

  const [reportType, setReportType] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [studentId, setStudentId] = useState("");

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [format, setFormat] = useState("pdf");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    /*
      Backend APIs:

      GET /teacher/subjects
      GET /teacher/sections

      Only subjects and sections assigned
      to the logged-in teacher should be returned.
    */

    setSubjects([]);
    setSections([]);
  }, []);

  const handleSubjectChange = async (event) => {
    const value = event.target.value;

    setSubjectId(value);
    setSectionId("");
    setStudentId("");
    setStudents([]);

    if (!value) return;

    /*
      Backend API:

      GET /teacher/subjects/{subject_id}/students

      This returns students that the teacher
      is authorized to view.
    */
  };

  const handleGenerateReport = async (event) => {
    event.preventDefault();

    if (!reportType) {
      setMessage("Please select a report type.");
      return;
    }

    if (fromDate && toDate && fromDate > toDate) {
      setMessage("From date cannot be later than To date.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      /*
        Backend API:

        GET /teacher/reports

        Parameters:

        report_type
        subject_id
        section_id
        student_id
        from_date
        to_date
        format

        The backend must verify that the selected
        subject/section/student belongs to the
        logged-in teacher's assigned classes.
      */

      setMessage(
        "Report generation API is ready to be connected."
      );
    } catch (error) {
      setMessage("Unable to generate report.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    /*
      Backend API:

      GET /teacher/reports/download

      The backend should return the generated
      PDF, Excel, or CSV file.
    */

    setMessage(
      "Report download API is ready to be connected."
    );
  };

  const handleReset = () => {
    setReportType("");
    setSubjectId("");
    setSectionId("");
    setStudentId("");
    setFromDate("");
    setToDate("");
    setFormat("pdf");
    setStudents([]);
    setMessage("");
  };

  const reportCards = [
    {
      icon: Users,
      title: "Student Attendance",
      description:
        "View individual student attendance records and performance.",
      type: "student-attendance",
      color: "purple",
    },
    {
      icon: BookOpen,
      title: "Subject Attendance",
      description:
        "Analyze attendance statistics for a specific subject.",
      type: "subject-attendance",
      color: "blue",
    },
    {
      icon: GraduationCap,
      title: "Section Attendance",
      description:
        "View attendance data for your assigned sections.",
      type: "section-attendance",
      color: "green",
    },
    {
      icon: CalendarDays,
      title: "Daily Attendance",
      description:
        "Review attendance records for a particular day.",
      type: "daily-attendance",
      color: "orange",
    },
    {
      icon: CalendarRange,
      title: "Date Range Report",
      description:
        "Generate attendance reports between selected dates.",
      type: "date-range",
      color: "indigo",
    },
    {
      icon: AlertTriangle,
      title: "Attendance Shortage",
      description:
        "Identify students with attendance below the required percentage.",
      type: "shortage",
      color: "red",
    },
  ];

  return (
    <div className="teacher-reports-page">
      {/* PAGE HEADER */}
      <div className="tr-page-header">
        <div>
          <div className="tr-eyebrow">
            ANALYTICS & REPORTS
          </div>

          <h1>Attendance Reports</h1>

          <p>
            Generate, analyze and download attendance reports
            for your assigned classes.
          </p>
        </div>

        <div className="tr-header-icon">
          <BarChart3 size={28} />
        </div>
      </div>

      {/* REPORT GENERATOR */}
      <section className="tr-panel">
        <div className="tr-panel-header">
          <div className="tr-panel-icon">
            <FileText size={21} />
          </div>

          <div>
            <h2>Generate Report</h2>

            <p>
              Configure your report using the filters below.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerateReport}>
          {/* REPORT TYPE */}
          <div className="tr-form-group">
            <label>Report Type</label>

            <div className="tr-select-wrapper">
              <ClipboardList size={17} />

              <select
                value={reportType}
                onChange={(event) =>
                  setReportType(event.target.value)
                }
                required
              >
                <option value="">
                  Select report type
                </option>

                <option value="student-attendance">
                  Student Attendance
                </option>

                <option value="subject-attendance">
                  Subject Attendance
                </option>

                <option value="section-attendance">
                  Section Attendance
                </option>

                <option value="daily-attendance">
                  Daily Attendance
                </option>

                <option value="date-range">
                  Date Range Attendance
                </option>

                <option value="shortage">
                  Attendance Shortage
                </option>
              </select>
            </div>
          </div>

          {/* SUBJECT AND SECTION */}
          <div className="tr-form-grid">
            <div className="tr-form-group">
              <label>Subject</label>

              <div className="tr-select-wrapper">
                <BookOpen size={17} />

                <select
                  value={subjectId}
                  onChange={handleSubjectChange}
                >
                  <option value="">
                    All Assigned Subjects
                  </option>

                  {subjects.map((subject) => (
                    <option
                      key={subject.id}
                      value={subject.id}
                    >
                      {subject.subjectName}
                      {subject.subjectCode
                        ? ` (${subject.subjectCode})`
                        : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="tr-form-group">
              <label>Section</label>

              <div className="tr-select-wrapper">
                <Users size={17} />

                <select
                  value={sectionId}
                  onChange={(event) =>
                    setSectionId(event.target.value)
                  }
                >
                  <option value="">
                    All Assigned Sections
                  </option>

                  {sections.map((section) => (
                    <option
                      key={section.id}
                      value={section.id}
                    >
                      {section.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* STUDENT */}
          <div className="tr-form-group">
            <label>Student</label>

            <div className="tr-select-wrapper">
              <GraduationCap size={17} />

              <select
                value={studentId}
                onChange={(event) =>
                  setStudentId(event.target.value)
                }
              >
                <option value="">
                  All Students
                </option>

                {students.map((student) => (
                  <option
                    key={student.id}
                    value={student.id}
                  >
                    {student.name} - {student.admissionNumber}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* DATE RANGE */}
          <div className="tr-form-grid">
            <div className="tr-form-group">
              <label>From Date</label>

              <div className="tr-input-wrapper">
                <CalendarDays size={17} />

                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) =>
                    setFromDate(event.target.value)
                  }
                />
              </div>
            </div>

            <div className="tr-form-group">
              <label>To Date</label>

              <div className="tr-input-wrapper">
                <CalendarDays size={17} />

                <input
                  type="date"
                  value={toDate}
                  onChange={(event) =>
                    setToDate(event.target.value)
                  }
                  min={fromDate || undefined}
                />
              </div>
            </div>
          </div>

          {/* FORMAT */}
          <div className="tr-form-group">
            <label>Export Format</label>

            <div className="tr-format-options">
              <button
                type="button"
                className={`tr-format-option ${
                  format === "pdf" ? "active" : ""
                }`}
                onClick={() => setFormat("pdf")}
              >
                <FileText size={20} />

                <div>
                  <strong>PDF</strong>
                  <span>Document</span>
                </div>
              </button>

              <button
                type="button"
                className={`tr-format-option ${
                  format === "excel" ? "active" : ""
                }`}
                onClick={() => setFormat("excel")}
              >
                <FileSpreadsheet size={20} />

                <div>
                  <strong>Excel</strong>
                  <span>Spreadsheet</span>
                </div>
              </button>

              <button
                type="button"
                className={`tr-format-option ${
                  format === "csv" ? "active" : ""
                }`}
                onClick={() => setFormat("csv")}
              >
                <Download size={20} />

                <div>
                  <strong>CSV</strong>
                  <span>Data file</span>
                </div>
              </button>
            </div>
          </div>

          {/* MESSAGE */}
          {message && (
            <div className="tr-message">
              {message}
            </div>
          )}

          {/* ACTIONS */}
          <div className="tr-form-actions">
            <button
              type="button"
              className="tr-reset-button"
              onClick={handleReset}
            >
              <Filter size={17} />
              Reset Filters
            </button>

            <button
              type="button"
              className="tr-download-button"
              onClick={handleDownload}
            >
              <Download size={17} />
              Download
            </button>

            <button
              type="submit"
              className="tr-generate-button"
              disabled={loading}
            >
              <FileText size={17} />

              {loading
                ? "Generating..."
                : "Generate Report"}
            </button>
          </div>
        </form>
      </section>

      {/* AVAILABLE REPORTS */}
      <section className="tr-reports-section">
        <div className="tr-section-header">
          <div>
            <h2>Available Reports</h2>

            <p>
              Explore the reports you can generate.
            </p>
          </div>

          <span className="tr-report-count">
            {reportCards.length} Reports
          </span>
        </div>

        <div className="tr-reports-grid">
          {reportCards.map((report) => {
            const Icon = report.icon;

            return (
              <div
                key={report.type}
                className={`tr-report-card ${report.color}`}
                onClick={() => setReportType(report.type)}
              >
                <div className="tr-report-card-icon">
                  <Icon size={22} />
                </div>

                <div className="tr-report-card-content">
                  <h3>{report.title}</h3>

                  <p>{report.description}</p>
                </div>

                <button
                  type="button"
                  className="tr-report-select-button"
                  onClick={() => {
                    setReportType(report.type);
                    window.scrollTo({
                      top: 0,
                      behavior: "smooth",
                    });
                  }}
                >
                  Select Report
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default Reports;