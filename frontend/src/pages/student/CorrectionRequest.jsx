import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  Clock,
  FileText,
  Search,
  XCircle,
  CalendarDays,
  BookOpen,
  Send,
  MessageSquare,
  RefreshCw,
  ClipboardList,
  ShieldCheck,
} from "lucide-react";

function CorrectionRequest() {
  const [records, setRecords] = useState([]);
  const [requests, setRequests] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [requestedStatus, setRequestedStatus] = useState("");
  const [reason, setReason] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    /*
      Backend APIs:

      GET /student/attendance-history
      GET /student/correction-requests

      Only the authenticated student's
      records/requests should be returned.
    */

    setRecords([]);
    setRequests([]);
    setLoading(false);
  }, []);

  const filteredRequests = useMemo(() => {
    const value = search.toLowerCase().trim();

    return requests.filter((request) => {
      const matchesSearch =
        request.subjectName?.toLowerCase().includes(value) ||
        request.subjectCode?.toLowerCase().includes(value);

      const matchesStatus =
        !statusFilter || request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [requests, search, statusFilter]);

  const openRequestForm = (record) => {
    setSelectedRecord(record);
    setRequestedStatus("");
    setReason("");
    setError("");
    setSuccess("");
  };

  const closeRequestForm = () => {
    setSelectedRecord(null);
    setRequestedStatus("");
    setReason("");
    setError("");
  };

  const submitRequest = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedRecord) {
      setError("Please select an attendance record.");
      return;
    }

    if (!requestedStatus) {
      setError("Please select the requested attendance status.");
      return;
    }

    if (!reason.trim()) {
      setError("Please enter a reason for your correction.");
      return;
    }

    try {
      setSubmitting(true);

      /*
        POST /student/correction-requests

        Body:
        {
          attendanceId: selectedRecord.id,
          requestedStatus,
          reason
        }

        Backend validation:
        - JWT validation
        - Attendance belongs to student
        - Attendance record exists
        - Attendance record is not locked
        - No pending duplicate request
        - Requested status is valid
      */

      setSuccess("Correction request submitted successfully.");

      setSelectedRecord(null);
      setRequestedStatus("");
      setReason("");
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to submit correction request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "pending":
        return <Clock size={15} />;

      case "approved":
        return <CheckCircle size={15} />;

      case "rejected":
        return <XCircle size={15} />;

      default:
        return <AlertCircle size={15} />;
    }
  };

  const getStatusClass = (status) => {
    switch (status) {
      case "pending":
        return "pending";

      case "approved":
        return "approved";

      case "rejected":
        return "rejected";

      default:
        return "unknown";
    }
  };

  const formatStatus = (status) => {
    if (!status) return "—";

    return status.charAt(0).toUpperCase() + status.slice(1);
  };

  const requestableRecords = records.filter(
    (record) =>
      !record.correctionStatus ||
      record.correctionStatus === "rejected"
  );

  const pendingCount = requests.filter(
    (request) => request.status === "pending"
  ).length;

  const approvedCount = requests.filter(
    (request) => request.status === "approved"
  ).length;

  const rejectedCount = requests.filter(
    (request) => request.status === "rejected"
  ).length;

  return (
    <div className="student-page student-correction-page">

      {/* PAGE HEADER */}
      <div className="correction-page-header">
        <div>
          <span className="correction-eyebrow">
            STUDENT SUPPORT
          </span>

          <h1>Attendance Correction</h1>

          <p>
            If your attendance was recorded incorrectly,
            submit a correction request for review.
          </p>
        </div>

        <div className="correction-header-icon">
          <FileText size={27} />
        </div>
      </div>

      {/* SUMMARY */}
      <div className="correction-summary-grid">

        <div className="student-card correction-summary-card">
          <div className="correction-summary-icon total">
            <ClipboardList size={21} />
          </div>

          <span>Total Requests</span>

          <strong>{requests.length}</strong>

          <small>All submitted requests</small>
        </div>

        <div className="student-card correction-summary-card">
          <div className="correction-summary-icon pending">
            <Clock size={21} />
          </div>

          <span>Pending</span>

          <strong>{pendingCount}</strong>

          <small>Awaiting review</small>
        </div>

        <div className="student-card correction-summary-card">
          <div className="correction-summary-icon approved">
            <CheckCircle size={21} />
          </div>

          <span>Approved</span>

          <strong>{approvedCount}</strong>

          <small>Successfully reviewed</small>
        </div>

        <div className="student-card correction-summary-card">
          <div className="correction-summary-icon rejected">
            <XCircle size={21} />
          </div>

          <span>Rejected</span>

          <strong>{rejectedCount}</strong>

          <small>Requests not approved</small>
        </div>

      </div>

      {/* SUCCESS MESSAGE */}
      {success && (
        <div className="correction-alert success">
          <div className="correction-alert-icon">
            <CheckCircle size={21} />
          </div>

          <div>
            <strong>Request Submitted</strong>
            <p>{success}</p>
          </div>
        </div>
      )}

      {/* REQUEST FORM */}
      {selectedRecord && (
        <div className="student-card correction-form-card">

          <div className="correction-section-header">
            <div>
              <span className="correction-label">
                NEW REQUEST
              </span>

              <h2>Submit Correction Request</h2>

              <p>
                Review the attendance record and provide
                the correct status with a reason.
              </p>
            </div>

            <button
              type="button"
              className="correction-cancel-button"
              onClick={closeRequestForm}
            >
              Cancel
            </button>
          </div>

          {/* Selected Record */}
          <div className="correction-selected-record">

            <div className="correction-record-icon">
              <BookOpen size={22} />
            </div>

            <div className="correction-record-content">
              <strong>
                {selectedRecord.subjectName || "Unknown Subject"}
              </strong>

              <span>
                {selectedRecord.subjectCode || "No subject code"}
              </span>

              <div className="correction-record-meta">
                <span>
                  <CalendarDays size={14} />
                  {selectedRecord.date || "—"}
                </span>

                <span>
                  Current Status:{" "}
                  <strong>
                    {formatStatus(selectedRecord.status)}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          <form
            onSubmit={submitRequest}
            className="correction-form"
          >

            {/* Requested Status */}
            <div className="correction-form-group">
              <label htmlFor="requestedStatus">
                Requested Attendance Status
                <span>*</span>
              </label>

              <select
                id="requestedStatus"
                value={requestedStatus}
                onChange={(event) =>
                  setRequestedStatus(event.target.value)
                }
              >
                <option value="">
                  Select the correct attendance status
                </option>

                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
                <option value="excused">Excused</option>
              </select>
            </div>

            {/* Reason */}
            <div className="correction-form-group">
              <label htmlFor="correctionReason">
                Reason for Correction
                <span>*</span>
              </label>

              <textarea
                id="correctionReason"
                rows={5}
                placeholder="Explain why this attendance record needs to be corrected. Include relevant details..."
                value={reason}
                onChange={(event) =>
                  setReason(event.target.value)
                }
              />

              <small>
                Please provide clear and accurate information
                to help the faculty review your request.
              </small>
            </div>

            {/* Error */}
            {error && (
              <div className="correction-alert error">
                <AlertCircle size={19} />
                <p>{error}</p>
              </div>
            )}

            {/* Submit */}
            <div className="correction-form-actions">
              <button
                type="button"
                className="correction-cancel-button"
                onClick={closeRequestForm}
                disabled={submitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="correction-submit-button"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <RefreshCw size={17} className="correction-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Send size={17} />
                    Submit Request
                  </>
                )}
              </button>
            </div>

          </form>

        </div>
      )}

      {/* PREVIOUS REQUESTS */}
      <div className="student-card correction-requests-card">

        <div className="correction-section-header">
          <div>
            <span className="correction-label">
              REQUEST TRACKER
            </span>

            <h2>My Correction Requests</h2>

            <p>
              Track the status of your submitted attendance
              correction requests.
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="correction-filters">

          <div className="correction-search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search subject or subject code..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="">All Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

        </div>

        {/* Loading */}
        {loading && (
          <div className="correction-loading">
            <div className="student-spinner" />
            <p>Loading correction requests...</p>
          </div>
        )}

        {/* Empty */}
        {!loading && filteredRequests.length === 0 && (
          <div className="correction-empty-state">
            <div className="correction-empty-icon">
              <FileText size={30} />
            </div>

            <h3>No correction requests found</h3>

            <p>
              {search || statusFilter
                ? "Try adjusting your search or filters."
                : "Your submitted correction requests will appear here."}
            </p>
          </div>
        )}

        {/* Requests Table */}
        {!loading && filteredRequests.length > 0 && (
          <div className="correction-table-container">
            <table className="correction-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Current</th>
                  <th>Requested</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Faculty Comment</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request.id}>
                    <td>{request.date || "—"}</td>

                    <td>
                      <div className="correction-subject-cell">
                        <strong>
                          {request.subjectName || "—"}
                        </strong>

                        <span>
                          {request.subjectCode || "—"}
                        </span>
                      </div>
                    </td>

                    <td>
                      {formatStatus(request.currentStatus)}
                    </td>

                    <td>
                      <span className="correction-requested-status">
                        {formatStatus(request.requestedStatus)}
                      </span>
                    </td>

                    <td className="correction-reason-cell">
                      {request.reason || "—"}
                    </td>

                    <td>
                      <span
                        className={`correction-status-badge ${getStatusClass(
                          request.status
                        )}`}
                      >
                        {getStatusIcon(request.status)}
                        {formatStatus(request.status)}
                      </span>
                    </td>

                    <td className="correction-comment-cell">
                      {request.teacherComment || "No comment"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>

      {/* AVAILABLE RECORDS */}
      <div className="student-card correction-available-card">

        <div className="correction-section-header">
          <div>
            <span className="correction-label">
              ATTENDANCE MANAGEMENT
            </span>

            <h2>Available Attendance Records</h2>

            <p>
              Select a record below if you believe your attendance
              status was recorded incorrectly.
            </p>
          </div>
        </div>

        {/* Empty */}
        {requestableRecords.length === 0 ? (
          <div className="correction-empty-state">
            <div className="correction-empty-icon">
              <ShieldCheck size={30} />
            </div>

            <h3>No records available for correction</h3>

            <p>
              There are currently no attendance records available
              for correction.
            </p>
          </div>
        ) : (
          <div className="correction-available-table-container">
            <table className="correction-available-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Subject</th>
                  <th>Current Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {requestableRecords.map((record) => (
                  <tr key={record.id}>
                    <td>
                      <div className="correction-date-cell">
                        <CalendarDays size={15} />
                        {record.date || "—"}
                      </div>
                    </td>

                    <td>
                      <div className="correction-subject-cell">
                        <strong>
                          {record.subjectName || "—"}
                        </strong>

                        <span>
                          {record.subjectCode || "—"}
                        </span>
                      </div>
                    </td>

                    <td>
                      <span className="correction-current-status">
                        {formatStatus(record.status)}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="correction-request-button"
                        onClick={() => openRequestForm(record)}
                      >
                        <FileText size={15} />
                        Request Correction
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>

    </div>
  );
}

export default CorrectionRequest;