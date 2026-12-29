import { useState } from "react";
import {
  FileText,
  Download,
  BarChart3,
  Users,
  CalendarDays,
  BookOpen,
  AlertTriangle,
} from "lucide-react";

function Reports() {
  const [reportType, setReportType] = useState("");
  const [format, setFormat] = useState("pdf");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const reportTypes = [
    {
      value: "student-attendance",
      label: "Student Attendance Report",
      icon: Users,
    },
    {
      value: "subject-attendance",
      label: "Subject Attendance Report",
      icon: BookOpen,
    },
    {
      value: "class-attendance",
      label: "Class Attendance Report",
      icon: BarChart3,
    },
    {
      value: "daily-attendance",
      label: "Daily Attendance Report",
      icon: CalendarDays,
    },
    {
      value: "monthly-attendance",
      label: "Monthly Attendance Report",
      icon: CalendarDays,
    },
    {
      value: "shortage",
      label: "Attendance Shortage Report",
      icon: AlertTriangle,
    },
  ];

  const handleGenerate = async (event) => {
    event.preventDefault();

    if (!reportType) {
      setMessage("Please select a report type.");
      return;
    }

    setLoading(true);
    setMessage("");

    try {
      /*
        Backend API will be connected here.

        Example:
        GET /reports?type=student-attendance&format=pdf
      */

      setMessage(
        "Report generation API is ready to be connected to the backend."
      );
    } catch (error) {
      setMessage("Unable to generate the report.");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async () => {
    /*
      Backend API will return the generated PDF/Excel/CSV file.

      Example:
      GET /reports/download
    */

    setMessage("Download API is ready to be connected.");
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Reports</h1>
          <p>Generate attendance and academic reports.</p>
        </div>
      </div>

      <div className="report-layout">
        <div className="card report-generator">
          <div className="card-header">
            <div>
              <h2>Generate Report</h2>
              <p>Select the required report and date range.</p>
            </div>

            <FileText size={24} />
          </div>

          <form onSubmit={handleGenerate}>
            <div className="form-group">
              <label>Report Type</label>

              <select
                value={reportType}
                onChange={(event) => setReportType(event.target.value)}
              >
                <option value="">Select report type</option>

                {reportTypes.map((report) => (
                  <option key={report.value} value={report.value}>
                    {report.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>From Date</label>

                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </div>

              <div className="form-group">
                <label>To Date</label>

                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Report Format</label>

              <select
                value={format}
                onChange={(event) => setFormat(event.target.value)}
              >
                <option value="pdf">PDF</option>
                <option value="excel">Excel</option>
                <option value="csv">CSV</option>
              </select>
            </div>

            {message && (
              <div className="form-message">
                {message}
              </div>
            )}

            <div className="form-actions">
              <button
                type="submit"
                className="primary-button"
                disabled={loading}
              >
                <FileText size={18} />

                {loading ? "Generating..." : "Generate Report"}
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={handleDownload}
              >
                <Download size={18} />
                Download
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2>Available Reports</h2>
              <p>Reports supported by the attendance system.</p>
            </div>

            <BarChart3 size={24} />
          </div>

          <div className="report-list">
            {reportTypes.map((report) => {
              const Icon = report.icon;

              return (
                <button
                  type="button"
                  className="report-item"
                  key={report.value}
                  onClick={() => setReportType(report.value)}
                >
                  <div className="report-icon">
                    <Icon size={20} />
                  </div>

                  <div>
                    <strong>{report.label}</strong>
                    <span>
                      Generate and export this report
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default Reports;