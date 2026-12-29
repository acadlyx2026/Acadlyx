import { useEffect, useMemo, useState } from "react";
import {
  ClipboardEdit,
  Search,
  CheckCircle,
  XCircle,
  CalendarDays,
  User,
  BookOpen,
  Clock,
  Eye,
  X,
  Filter,
  FileText,
  AlertCircle,
  MessageSquare,
  ShieldCheck,
  Hourglass,
} from "lucide-react";



function CorrectionRequests() {
  const [requests, setRequests] = useState([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [teacherComment, setTeacherComment] = useState("");

  // --------------------------------------------------
  // LOAD CORRECTION REQUESTS
  // --------------------------------------------------

  useEffect(() => {
    /*
      Backend API:

      GET /teacher/correction-requests

      Expected response:

      [
        {
          id,
          studentId,
          studentName,
          admissionNumber,
          subjectId,
          subjectName,
          subjectCode,
          date,
          currentStatus,
          requestedStatus,
          reason,
          studentComment,
          submittedAt,
          status
        }
      ]

      Only requests related to classes/subjects assigned
      to the logged-in teacher should be returned.
    */

    setRequests([]);
    setLoading(false);
  }, []);

  // --------------------------------------------------
  // FILTER REQUESTS
  // --------------------------------------------------

  const filteredRequests = useMemo(() => {
    const value = search.toLowerCase().trim();

    return requests.filter((request) => {
      const matchesSearch =
        request.studentName?.toLowerCase().includes(value) ||
        request.admissionNumber?.toLowerCase().includes(value) ||
        request.subjectName?.toLowerCase().includes(value) ||
        request.subjectCode?.toLowerCase().includes(value);

      const matchesStatus =
        !statusFilter || request.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [requests, search, statusFilter]);

  // --------------------------------------------------
  // STATISTICS
  // --------------------------------------------------

  const statistics = useMemo(() => {
    return {
      total: requests.length,

      pending: requests.filter(
        (request) => request.status === "pending"
      ).length,

      approved: requests.filter(
        (request) => request.status === "approved"
      ).length,

      rejected: requests.filter(
        (request) => request.status === "rejected"
      ).length,
    };
  }, [requests]);

  // --------------------------------------------------
  // OPEN REQUEST
  // --------------------------------------------------

  const openRequest = (request) => {
    setSelectedRequest(request);
    setTeacherComment("");
  };

  // --------------------------------------------------
  // CLOSE REQUEST
  // --------------------------------------------------

  const closeRequest = () => {
    setSelectedRequest(null);
    setTeacherComment("");
  };

  // --------------------------------------------------
  // PROCESS REQUEST
  // --------------------------------------------------

  const handleDecision = async (decision) => {
    if (!selectedRequest) return;

    setProcessingId(selectedRequest.id);

    try {
      /*
        Backend API:

        PUT /teacher/correction-requests/{request_id}

        Request:

        {
          decision: "approved" | "rejected",
          teacher_comment
        }

        Backend MUST verify:

        1. Teacher is authenticated.
        2. Teacher owns the related subject/class.
        3. Request is still pending.
        4. Attendance record exists.
        5. Attendance is not locked.
        6. Decision is valid.

        If approved:
        - Update attendance.
        - Create attendance modification log.
        - Notify student.

        If rejected:
        - Keep attendance unchanged.
        - Record rejection reason.
        - Notify student.
      */

      // TEMPORARY FRONTEND UPDATE
      // Replace this with your backend API call.

      setRequests((previous) =>
        previous.map((request) =>
          request.id === selectedRequest.id
            ? {
                ...request,
                status: decision,
                teacherComment,
              }
            : request
        )
      );

      closeRequest();
    } catch (error) {
      console.error(
        "Unable to process correction request.",
        error
      );
    } finally {
      setProcessingId(null);
    }
  };

  // --------------------------------------------------
  // STATUS CLASS
  // --------------------------------------------------

  const getStatusClass = (status) => {
    switch (status) {
      case "approved":
        return "cr-status-approved";

      case "rejected":
        return "cr-status-rejected";

      default:
        return "cr-status-pending";
    }
  };

  // --------------------------------------------------
  // FORMAT DATE
  // --------------------------------------------------

  const formatDate = (date) => {
    if (!date) return "-";

    return date;
  };

  // --------------------------------------------------
  // PAGE
  // --------------------------------------------------

  return (
    <div className="teacher-correction-requests-page">

      {/* PAGE HEADER */}
      <div className="cr-page-header">
        <div>
          <div className="cr-eyebrow">
            ATTENDANCE MANAGEMENT
          </div>

          <h1>Correction Requests</h1>

          <p>
            Review student requests and manage attendance corrections.
          </p>
        </div>

        <div className="cr-header-icon">
          <ClipboardEdit size={28} />
        </div>
      </div>

      {/* STATISTICS */}
      <div className="cr-stats-grid">

        <div className="cr-stat-card">
          <div className="cr-stat-icon cr-purple">
            <FileText size={21} />
          </div>

          <div>
            <span>Total Requests</span>
            <strong>{statistics.total}</strong>
          </div>
        </div>

        <div className="cr-stat-card">
          <div className="cr-stat-icon cr-orange">
            <Hourglass size={21} />
          </div>

          <div>
            <span>Pending Review</span>
            <strong>{statistics.pending}</strong>
          </div>
        </div>

        <div className="cr-stat-card">
          <div className="cr-stat-icon cr-green">
            <CheckCircle size={21} />
          </div>

          <div>
            <span>Approved</span>
            <strong>{statistics.approved}</strong>
          </div>
        </div>

        <div className="cr-stat-card">
          <div className="cr-stat-icon cr-red">
            <XCircle size={21} />
          </div>

          <div>
            <span>Rejected</span>
            <strong>{statistics.rejected}</strong>
          </div>
        </div>

      </div>

      {/* FILTER PANEL */}
      <section className="cr-filter-panel">

        <div className="cr-filter-header">
          <div className="cr-filter-heading">
            <div className="cr-filter-icon">
              <Filter size={20} />
            </div>

            <div>
              <h2>Find Requests</h2>

              <p>
                Search and filter attendance correction requests.
              </p>
            </div>
          </div>
        </div>

        <div className="cr-filter-controls">

          {/* SEARCH */}
          <div className="cr-search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search student, admission number or subject..."
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
            />

            {search && (
              <button
                type="button"
                className="cr-clear-search"
                onClick={() => setSearch("")}
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* STATUS */}
          <select
            className="cr-status-filter"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
          >
            <option value="">All Requests</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>

        </div>

        <div className="cr-filter-summary">
          <Search size={15} />

          Showing <strong>{filteredRequests.length}</strong> of{" "}
          <strong>{requests.length}</strong> requests
        </div>

      </section>

      {/* LOADING */}
      {loading && (
        <div className="cr-empty-panel">
          <div className="cr-spinner" />

          <h3>Loading Requests</h3>

          <p>Please wait while correction requests are loaded.</p>
        </div>
      )}

      {/* EMPTY STATE */}
      {!loading && filteredRequests.length === 0 && (
        <div className="cr-empty-panel">

          <div className="cr-empty-icon">
            <ClipboardEdit size={35} />
          </div>

          <h2>
            {requests.length === 0
              ? "No Correction Requests Yet"
              : "No Matching Requests"}
          </h2>

          <p>
            {requests.length === 0
              ? "Student attendance correction requests will appear here when students submit them."
              : "Try changing your search term or status filter."}
          </p>

          {(search || statusFilter) && (
            <button
              type="button"
              className="cr-reset-button"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
              }}
            >
              Clear Filters
            </button>
          )}

        </div>
      )}

      {/* REQUEST TABLE */}
      {!loading && filteredRequests.length > 0 && (
        <section className="cr-table-panel">

          <div className="cr-table-header">
            <div>
              <h2>Student Requests</h2>

              <p>
                Review submitted requests and take appropriate action.
              </p>
            </div>

            <div className="cr-table-header-icon">
              <ClipboardEdit size={21} />
            </div>
          </div>

          <div className="cr-table-container">
            <table className="cr-table">

              <thead>
                <tr>
                  <th>Student</th>
                  <th>Subject</th>
                  <th>Attendance Date</th>
                  <th>Current</th>
                  <th>Requested</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredRequests.map((request) => (
                  <tr key={request.id}>

                    {/* STUDENT */}
                    <td>
                      <div className="cr-student-cell">
                        <div className="cr-student-avatar">
                          <User size={17} />
                        </div>

                        <div>
                          <strong>{request.studentName}</strong>

                          <span>{request.admissionNumber}</span>
                        </div>
                      </div>
                    </td>

                    {/* SUBJECT */}
                    <td>
                      <div className="cr-subject-cell">
                        <div className="cr-subject-icon">
                          <BookOpen size={16} />
                        </div>

                        <div>
                          <strong>{request.subjectName}</strong>

                          <span>{request.subjectCode}</span>
                        </div>
                      </div>
                    </td>

                    {/* DATE */}
                    <td>
                      <div className="cr-date-cell">
                        <CalendarDays size={15} />

                        {formatDate(request.date)}
                      </div>
                    </td>

                    {/* CURRENT STATUS */}
                    <td>
                      <span className="cr-attendance-status cr-current">
                        {request.currentStatus}
                      </span>
                    </td>

                    {/* REQUESTED STATUS */}
                    <td>
                      <span className="cr-attendance-status cr-requested">
                        {request.requestedStatus}
                      </span>
                    </td>

                    {/* SUBMITTED */}
                    <td>
                      <div className="cr-submitted-cell">
                        <Clock size={14} />

                        {request.submittedAt || "-"}
                      </div>
                    </td>

                    {/* REQUEST STATUS */}
                    <td>
                      <span
                        className={`cr-status-badge ${getStatusClass(
                          request.status
                        )}`}
                      >
                        {request.status}
                      </span>
                    </td>

                    {/* ACTION */}
                    <td>
                      <button
                        type="button"
                        className="cr-review-button"
                        onClick={() => openRequest(request)}
                      >
                        <Eye size={16} />

                        Review
                      </button>
                    </td>

                  </tr>
                ))}
              </tbody>

            </table>
          </div>

        </section>
      )}

      {/* REVIEW MODAL */}
      {selectedRequest && (
        <div
          className="cr-modal-overlay"
          onClick={closeRequest}
        >
          <div
            className="cr-modal"
            onClick={(event) => event.stopPropagation()}
          >

            {/* MODAL HEADER */}
            <div className="cr-modal-header">

              <div className="cr-modal-title-icon">
                <ClipboardEdit size={22} />
              </div>

              <div>
                <h2>Review Request</h2>

                <p>
                  Review the attendance correction carefully.
                </p>
              </div>

              <button
                type="button"
                className="cr-modal-close"
                onClick={closeRequest}
              >
                <X size={19} />
              </button>

            </div>

            {/* REQUEST STATUS */}
            <div className="cr-modal-status-row">
              <span>Request Status</span>

              <span
                className={`cr-status-badge ${getStatusClass(
                  selectedRequest.status
                )}`}
              >
                {selectedRequest.status}
              </span>
            </div>

            {/* STUDENT INFORMATION */}
            <div className="cr-modal-section">

              <div className="cr-section-heading">
                <User size={17} />

                <h3>Student Information</h3>
              </div>

              <div className="cr-details-grid">

                <div className="cr-detail-item">
                  <span>Student Name</span>

                  <strong>{selectedRequest.studentName}</strong>
                </div>

                <div className="cr-detail-item">
                  <span>Admission Number</span>

                  <strong>
                    {selectedRequest.admissionNumber || "-"}
                  </strong>
                </div>

              </div>

            </div>

            {/* ATTENDANCE INFORMATION */}
            <div className="cr-modal-section">

              <div className="cr-section-heading">
                <BookOpen size={17} />

                <h3>Attendance Information</h3>
              </div>

              <div className="cr-details-grid">

                <div className="cr-detail-item">
                  <span>Subject</span>

                  <strong>{selectedRequest.subjectName}</strong>
                </div>

                <div className="cr-detail-item">
                  <span>Subject Code</span>

                  <strong>{selectedRequest.subjectCode || "-"}</strong>
                </div>

                <div className="cr-detail-item">
                  <span>Attendance Date</span>

                  <strong>{formatDate(selectedRequest.date)}</strong>
                </div>

                <div className="cr-detail-item">
                  <span>Current Status</span>

                  <strong className="cr-current-value">
                    {selectedRequest.currentStatus}
                  </strong>
                </div>

                <div className="cr-detail-item">
                  <span>Requested Status</span>

                  <strong className="cr-requested-value">
                    {selectedRequest.requestedStatus}
                  </strong>
                </div>

                <div className="cr-detail-item">
                  <span>Submitted</span>

                  <strong>
                    {selectedRequest.submittedAt || "-"}
                  </strong>
                </div>

              </div>

            </div>

            {/* STUDENT REASON */}
            <div className="cr-modal-section">

              <div className="cr-section-heading">
                <MessageSquare size={17} />

                <h3>Student's Reason</h3>
              </div>

              <div className="cr-reason-box">
                {selectedRequest.reason ||
                  selectedRequest.studentComment ||
                  "The student has not provided a reason."}
              </div>

            </div>

            {/* TEACHER COMMENT */}
            {selectedRequest.status === "pending" && (
              <div className="cr-teacher-comment">

                <label>
                  <MessageSquare size={16} />

                  Teacher Comment
                </label>

                <textarea
                  rows={4}
                  placeholder="Write your feedback or reason for this decision..."
                  value={teacherComment}
                  onChange={(event) =>
                    setTeacherComment(event.target.value)
                  }
                />

                <p>
                  Your comment will be visible to the student.
                </p>

              </div>
            )}

            {/* APPROVAL INFORMATION */}
            {selectedRequest.status !== "pending" && (
              <div className="cr-processed-information">
                <ShieldCheck size={18} />

                <div>
                  <strong>
                    This request has already been processed.
                  </strong>

                  <p>
                    Status: {selectedRequest.status}
                  </p>

                  {selectedRequest.teacherComment && (
                    <p>
                      Teacher comment: {selectedRequest.teacherComment}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ACTIONS */}
            {selectedRequest.status === "pending" ? (
              <div className="cr-modal-actions">

                <button
                  type="button"
                  className="cr-reject-button"
                  disabled={processingId === selectedRequest.id}
                  onClick={() => handleDecision("rejected")}
                >
                  <XCircle size={17} />

                  {processingId === selectedRequest.id
                    ? "Processing..."
                    : "Reject Request"}
                </button>

                <button
                  type="button"
                  className="cr-approve-button"
                  disabled={processingId === selectedRequest.id}
                  onClick={() => handleDecision("approved")}
                >
                  <CheckCircle size={17} />

                  {processingId === selectedRequest.id
                    ? "Processing..."
                    : "Approve Request"}
                </button>

              </div>
            ) : (
              <div className="cr-modal-actions">
                <button
                  type="button"
                  className="cr-close-button"
                  onClick={closeRequest}
                >
                  Close
                </button>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
  );
}

export default CorrectionRequests;