import { useEffect, useState } from "react";
import {
  FileText,
  Download,
  RefreshCw,
  BarChart3,
  AlertCircle,
  CalendarDays,
  FileDown,
  ChartNoAxesCombined,
  ClipboardList,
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

  useEffect(() => {
    fetchReports();
  }, []);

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

  const handleGenerateReport = async () => {
    try {
      setDownloading(true);
      setError("");

      if (startDate && endDate && startDate > endDate) {
        setError("Start date cannot be after end date.");
        return;
      }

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

      const blob = new Blob([response.data], {
        type:
          response.headers["content-type"] ||
          "application/pdf",
      });

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-${reportType}-report.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Generate report error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to generate report."
      );
    } finally {
      setDownloading(false);
    }
  };

  const reportTypes = [
    { value: "attendance", label: "Attendance Report" },
    { value: "student", label: "Student Attendance" },
    { value: "subject", label: "Subject Attendance" },
    { value: "class", label: "Class Attendance" },
    { value: "teacher", label: "Teacher Report" },
    { value: "shortage", label: "Attendance Shortage" },
    { value: "daily", label: "Daily Attendance" },
    { value: "monthly", label: "Monthly Attendance" },
  ];

  const selectedReportLabel =
    reportTypes.find((item) => item.value === reportType)?.label ||
    "Attendance Report";

  return (
    <div className="att-page">
      <div className="att-container">

        {/* PAGE HEADER */}
        <div className="att-page-header reports-page-header">
          <div>
            <div className="att-eyebrow">REPORTS & ANALYTICS</div>

            <h1 className="att-page-title">
              Reports
            </h1>

            <p className="att-page-description">
              Generate, review, and download attendance reports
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
              className={loading ? "reports-spinning" : ""}
            />
            Refresh
          </button>
        </div>

        {/* ERROR */}
        {error && (
          <div className="att-alert att-alert-danger reports-alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* OVERVIEW BANNER */}
        <div className="reports-overview-banner">
          <div className="reports-overview-content">
            <div className="reports-overview-icon">
              <ChartNoAxesCombined size={26} />
            </div>

            <div>
              <h2>Attendance Reporting Center</h2>
              <p>
                Access attendance insights and generate detailed
                reports based on your selected criteria.
              </p>
            </div>
          </div>

          <div className="reports-overview-badge">
            <BarChart3 size={16} />
            Report Center
          </div>
        </div>

        {/* REPORT STATS */}
        <div className="att-stats-grid reports-stats-grid">
          <div className="att-stat-card">
            <div className="att-stat-icon reports-stat-blue">
              <FileText size={21} />
            </div>

            <div className="att-stat-label">
              Available Reports
            </div>

            <div className="att-stat-value">
              {loading ? "—" : reports.length}
            </div>

            <div className="reports-stat-description">
              Generated reports
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon reports-stat-purple">
              <ClipboardList size={21} />
            </div>

            <div className="att-stat-label">
              Report Categories
            </div>

            <div className="att-stat-value">
              {reportTypes.length}
            </div>

            <div className="reports-stat-description">
              Different report types
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon reports-stat-orange">
              <FileDown size={21} />
            </div>

            <div className="att-stat-label">
              Export Format
            </div>

            <div className="att-stat-value reports-stat-format">
              PDF
            </div>

            <div className="reports-stat-description">
              Downloadable reports
            </div>
          </div>
        </div>

        {/* GENERATOR */}
        <div className="att-card reports-generator-card">
          <div className="reports-card-header">
            <div className="reports-card-heading">
              <div className="reports-heading-icon">
                <FileText size={21} />
              </div>

              <div>
                <h2>Generate Report</h2>
                <p>
                  Customize your report using the options below.
                </p>
              </div>
            </div>
          </div>

          <div className="reports-generator-content">
            <div className="reports-generator-grid">

              {/* REPORT TYPE */}
              <div className="att-form-group">
                <label className="att-label">
                  Report Type
                </label>

                <select
                  className="att-select reports-select"
                  value={reportType}
                  onChange={(e) =>
                    setReportType(e.target.value)
                  }
                >
                  {reportTypes.map((item) => (
                    <option
                      key={item.value}
                      value={item.value}
                    >
                      {item.label}
                    </option>
                  ))}
                </select>

                <div className="reports-field-hint">
                  Choose the type of attendance data you want.
                </div>
              </div>

              {/* START DATE */}
              <div className="att-form-group">
                <label className="att-label">
                  Start Date
                </label>

                <div className="reports-date-input-wrapper">
                  <CalendarDays size={17} />

                  <input
                    type="date"
                    className="att-input reports-date-input"
                    value={startDate}
                    onChange={(e) =>
                      setStartDate(e.target.value)
                    }
                  />
                </div>

                <div className="reports-field-hint">
                  Beginning of the reporting period.
                </div>
              </div>

              {/* END DATE */}
              <div className="att-form-group">
                <label className="att-label">
                  End Date
                </label>

                <div className="reports-date-input-wrapper">
                  <CalendarDays size={17} />

                  <input
                    type="date"
                    className="att-input reports-date-input"
                    value={endDate}
                    onChange={(e) =>
                      setEndDate(e.target.value)
                    }
                  />
                </div>

                <div className="reports-field-hint">
                  End of the reporting period.
                </div>
              </div>
            </div>

            {/* SELECTED REPORT PREVIEW */}
            <div className="reports-selection-preview">
              <div className="reports-selection-icon">
                <FileText size={20} />
              </div>

              <div className="reports-selection-details">
                <span className="reports-selection-label">
                  Selected report
                </span>

                <strong>{selectedReportLabel}</strong>

                <span className="reports-selection-period">
                  {startDate || endDate
                    ? `${startDate || "Beginning"} → ${
                        endDate || "Present"
                      }`
                    : "All available dates"}
                </span>
              </div>
            </div>

            {/* GENERATE ACTION */}
            <div className="reports-generator-actions">
              <div className="reports-generator-note">
                <FileDown size={16} />
                Report will be downloaded as a PDF file.
              </div>

              <button
                type="button"
                className="att-btn att-btn-primary reports-generate-btn"
                onClick={handleGenerateReport}
                disabled={downloading}
              >
                {downloading ? (
                  <RefreshCw
                    size={17}
                    className="reports-spinning"
                  />
                ) : (
                  <Download size={17} />
                )}

                {downloading
                  ? "Generating Report..."
                  : "Generate PDF"}
              </button>
            </div>
          </div>
        </div>

        {/* AVAILABLE REPORTS */}
        <div className="att-card reports-list-card">
          <div className="reports-card-header">
            <div className="reports-card-heading">
              <div className="reports-heading-icon reports-heading-icon-green">
                <BarChart3 size={21} />
              </div>

              <div>
                <h2>Available Reports</h2>
                <p>
                  View and download previously generated reports.
                </p>
              </div>
            </div>

            <div className="reports-count-badge">
              {reports.length} Reports
            </div>
          </div>

          <div className="att-table-card reports-table-card">
            <div className="att-table-container reports-table-container">

              {loading ? (
                <div className="reports-loading">
                  <RefreshCw
                    size={22}
                    className="reports-spinning"
                  />
                  <span>Loading reports...</span>
                </div>
              ) : reports.length === 0 ? (
                <div className="reports-empty-state">
                  <div className="reports-empty-icon">
                    <FileText size={30} />
                  </div>

                  <h3>No reports available yet</h3>

                  <p>
                    Generated reports will appear here.
                    Create your first report using the generator above.
                  </p>
                </div>
              ) : (
                <table className="att-table reports-table">
                  <thead>
                    <tr>
                      <th>REPORT</th>
                      <th>TYPE</th>
                      <th>GENERATED BY</th>
                      <th>GENERATED DATE</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>

                  <tbody>
                    {reports.map((report, index) => (
                      <tr
                        key={report.reportId || index}
                      >
                        <td>
                          <div className="reports-table-report">
                            <div className="reports-table-file-icon">
                              <FileText size={17} />
                            </div>

                            <div>
                              <span className="reports-table-name">
                                {report.name ||
                                  report.reportName ||
                                  "Attendance Report"}
                              </span>

                              <span className="reports-table-subtitle">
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
                          <span className="reports-generated-by">
                            {report.generatedBy || "—"}
                          </span>
                        </td>

                        <td>
                          <span className="reports-date-cell">
                            {report.createdAt
                              ? new Date(
                                  report.createdAt
                                ).toLocaleString()
                              : "—"}
                          </span>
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
                            <span className="reports-no-action">
                              —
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
    </div>
  );
}

export default Reports;