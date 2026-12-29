import { useEffect, useState } from "react";
import {
  FileText,
  Download,
  RefreshCw,
  BarChart3,
  AlertCircle,
  CalendarDays,
  FileCheck,
  TrendingUp,
  Sparkles,
} from "lucide-react";
import api from "../../services/api";

function Reports() {
  const [reportType, setReportType] = useState("attendance");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetchReports();
  }, []);

  // ==============================
  // FETCH REPORTS
  // ==============================

  const fetchReports = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/superadmin/reports");

      const data = response.data;

      if (data.success) {
        setReports(data.reports || []);
      } else {
        setError(data.message || "Failed to load reports.");
      }
    } catch (err) {
      console.error("Reports error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load reports."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==============================
  // GENERATE REPORT
  // ==============================

  const handleGenerateReport = async () => {
    setError("");
    setSuccess("");

    if (startDate && endDate && startDate > endDate) {
      setError("Start date cannot be later than end date.");
      return;
    }

    try {
      setDownloading(true);

      const params = {
        type: reportType,
      };

      if (startDate) {
        params.startDate = startDate;
      }

      if (endDate) {
        params.endDate = endDate;
      }

      const response = await api.get(
        "/superadmin/reports/generate",
        {
          params,
          responseType: "blob",
        }
      );

      const blob = response.data;

      // Check if backend returned an error instead of a PDF
      if (
        blob &&
        blob.type &&
        !blob.type.includes("pdf")
      ) {
        const text = await blob.text();

        try {
          const errorData = JSON.parse(text);

          throw new Error(
            errorData.message ||
              "Unable to generate report."
          );
        } catch (parseError) {
          if (parseError.message !== "Unable to generate report.") {
            throw new Error(
              text || "Unable to generate report."
            );
          }

          throw parseError;
        }
      }

      if (!blob || blob.size === 0) {
        throw new Error("Generated report is empty.");
      }

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;
      link.download = `attendance-${reportType}-report.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      // Delay URL revocation to ensure download starts
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      setSuccess("Report generated and downloaded successfully.");
    } catch (err) {
      console.error("Generate report error:", err);

      setError(
        err.message ||
          err.response?.data?.message ||
          "Unable to generate report."
      );
    } finally {
      setDownloading(false);
    }
  };

  // ==============================
  // REPORT TYPE LABEL
  // ==============================

  const reportTypes = [
    {
      value: "attendance",
      label: "Attendance Report",
      description: "Overall attendance statistics",
    },
    {
      value: "student",
      label: "Student Attendance",
      description: "Individual student attendance",
    },
    {
      value: "subject",
      label: "Subject Attendance",
      description: "Attendance by subject",
    },
    {
      value: "class",
      label: "Class Attendance",
      description: "Attendance by class or section",
    },
    {
      value: "teacher",
      label: "Teacher Report",
      description: "Teacher attendance information",
    },
    {
      value: "shortage",
      label: "Shortage Report",
      description: "Students below attendance criteria",
    },
    {
      value: "daily",
      label: "Daily Attendance",
      description: "Daily attendance summary",
    },
    {
      value: "monthly",
      label: "Monthly Attendance",
      description: "Monthly attendance overview",
    },
  ];

  const selectedReport = reportTypes.find(
    (item) => item.value === reportType
  );

  // ==============================
  // FORMAT DATE
  // ==============================

  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  // ==============================
  // UI
  // ==============================

  return (
    <div className="att-page reports-page">
      <div className="att-container">

        {/* PAGE HEADER */}

        <div className="att-page-header reports-header">
          <div>
            <span className="att-eyebrow">
              ANALYTICS & DOCUMENTS
            </span>

            <h1 className="att-page-title">
              Reports
            </h1>

            <p className="att-page-description">
              Generate, download and manage attendance reports
              for your institution.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={fetchReports}
            disabled={loading}
          >
            <RefreshCw
              size={17}
              className={loading ? "reports-spin" : ""}
            />

            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* ERROR */}

        {error && (
          <div className="att-alert att-alert-danger reports-alert">
            <AlertCircle size={18} />

            <span>{error}</span>
          </div>
        )}

        {/* SUCCESS */}

        {success && (
          <div className="att-alert att-alert-success reports-alert">
            <FileCheck size={18} />

            <span>{success}</span>
          </div>
        )}

        {/* STAT CARDS */}

        <div className="att-stats-grid reports-stats-grid">

          <div className="att-stat-card">
            <div className="att-stat-icon reports-icon-blue">
              <FileText size={21} />
            </div>

            <div>
              <div className="att-stat-label">
                Available Reports
              </div>

              <div className="att-stat-value">
                {reports.length}
              </div>

              <div className="reports-stat-caption">
                Generated documents
              </div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon reports-icon-purple">
              <BarChart3 size={21} />
            </div>

            <div>
              <div className="att-stat-label">
                Report Categories
              </div>

              <div className="att-stat-value">
                {reportTypes.length}
              </div>

              <div className="reports-stat-caption">
                Different report types
              </div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon reports-icon-green">
              <Download size={21} />
            </div>

            <div>
              <div className="att-stat-label">
                Export Format
              </div>

              <div className="att-stat-value">
                PDF
              </div>

              <div className="reports-stat-caption">
                Ready for download
              </div>
            </div>
          </div>

        </div>

        {/* REPORT GENERATOR */}

        <div className="att-card reports-generator-card">

          <div className="reports-card-heading">
            <div className="reports-heading-icon">
              <Sparkles size={21} />
            </div>

            <div>
              <h2 className="att-card-title">
                Generate a Report
              </h2>

              <p className="att-card-description">
                Configure your report and download it as a PDF.
              </p>
            </div>
          </div>

          <div className="reports-generator-content">

            {/* REPORT TYPE */}

            <div className="att-form-group">
              <label className="att-label">
                Report Type
              </label>

              <select
                className="att-input reports-select"
                value={reportType}
                onChange={(e) => {
                  setReportType(e.target.value);
                  setError("");
                  setSuccess("");
                }}
              >
                {reportTypes.map((type) => (
                  <option
                    key={type.value}
                    value={type.value}
                  >
                    {type.label}
                  </option>
                ))}
              </select>

              <div className="reports-type-description">
                {selectedReport?.description}
              </div>
            </div>

            {/* DATE RANGE */}

            <div className="reports-date-grid">

              <div className="att-form-group">
                <label className="att-label">
                  <CalendarDays size={15} />

                  Start Date
                </label>

                <input
                  type="date"
                  className="att-input"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setError("");
                    setSuccess("");
                  }}
                />
              </div>

              <div className="att-form-group">
                <label className="att-label">
                  <CalendarDays size={15} />

                  End Date
                </label>

                <input
                  type="date"
                  className="att-input"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setError("");
                    setSuccess("");
                  }}
                />
              </div>

            </div>

            {/* PREVIEW */}

            <div className="reports-preview">

              <div className="reports-preview-icon">
                <FileText size={22} />
              </div>

              <div className="reports-preview-content">
                <span className="reports-preview-label">
                  REPORT PREVIEW
                </span>

                <h3>
                  {selectedReport?.label ||
                    selectedReport?.label}
                </h3>

                <p>
                  {selectedReport?.description}
                </p>
              </div>

              <div className="reports-preview-format">
                PDF
              </div>

            </div>

            {/* ACTION */}

            <div className="reports-generator-footer">

              <div className="reports-footer-note">
                <FileCheck size={16} />

                <span>
                  Your report will be downloaded automatically.
                </span>
              </div>

              <button
                type="button"
                className="att-btn att-btn-primary reports-generate-btn"
                onClick={handleGenerateReport}
                disabled={downloading}
              >
                {downloading ? (
                  <>
                    <RefreshCw
                      size={17}
                      className="reports-spin"
                    />

                    Generating PDF...
                  </>
                ) : (
                  <>
                    <Download size={17} />

                    Generate PDF
                  </>
                )}
              </button>

            </div>

          </div>
        </div>

        {/* REPORT HISTORY */}

        <div className="att-card reports-history-card">

          <div className="reports-history-header">

            <div className="reports-heading-icon reports-heading-icon-gray">
              <BarChart3 size={21} />
            </div>

            <div>
              <h2 className="att-card-title">
                Available Reports
              </h2>

              <p className="att-card-description">
                View previously generated reports.
              </p>
            </div>

            <div className="reports-history-count">
              {reports.length} Reports
            </div>

          </div>

          {/* TABLE */}

          <div className="att-table-container reports-table-container">

            {loading ? (
              <div className="reports-loading">
                <RefreshCw
                  size={22}
                  className="reports-spin"
                />

                <p>Loading reports...</p>
              </div>
            ) : reports.length === 0 ? (
              <div className="reports-empty">

                <div className="reports-empty-icon">
                  <FileText size={30} />
                </div>

                <h3>No reports available</h3>

                <p>
                  Generate your first report using the
                  report generator above.
                </p>

              </div>
            ) : (
              <table className="att-table">

                <thead>
                  <tr>
                    <th>Report Name</th>
                    <th>Report Type</th>
                    <th>Generated By</th>
                    <th>Generated Date</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {reports.map((report, index) => (
                    <tr
                      key={report.reportId || index}
                    >
                      <td>
                        <div className="reports-name-cell">
                          <div className="reports-file-icon">
                            <FileText size={17} />
                          </div>

                          <div>
                            <span className="reports-name">
                              {report.name ||
                                report.reportName ||
                                "Attendance Report"}
                            </span>

                            <span className="reports-file-subtitle">
                              PDF Document
                            </span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span className="reports-type-badge">
                          {report.type || "Attendance"}
                        </span>
                      </td>

                      <td>
                        {report.generatedBy || "—"}
                      </td>

                      <td>
                        {formatDate(report.createdAt)}
                      </td>

                      <td>
                        {report.downloadUrl ? (
                          <a
                            href={report.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="att-btn att-btn-secondary reports-download-btn"
                          >
                            <Download size={15} />

                            Download
                          </a>
                        ) : (
                          <span className="reports-no-download">
                            Not available
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>
            )}

          </div>
        </div>

      </div>
    </div>
  );
}

export default Reports;