import { useEffect, useState } from "react";
import {
  Save,
  RefreshCw,
  Settings,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  QrCode,
  ClipboardCheck,
  Percent,
  Info,
} from "lucide-react";
import api from "../../services/api";

function AttendanceRules() {
  const [rules, setRules] = useState({
    minimumAttendancePercentage: 75,
    allowCorrectionRequests: true,
    qrAttendanceEnabled: true,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    fetchRules();
  }, []);

  const fetchRules = async () => {
    try {
      setLoading(true);
      setError("");
      setSuccess("");

      const response = await api.get("/superadmin/attendance-rules");
      const data = response.data;

      if (data.success) {
        setRules({
          minimumAttendancePercentage:
            data.rules?.minimumAttendancePercentage ?? 75,
          allowCorrectionRequests:
            data.rules?.allowCorrectionRequests ?? true,
          qrAttendanceEnabled:
            data.rules?.qrAttendanceEnabled ?? true,
        });
      } else {
        setError(data.message || "Failed to load attendance rules.");
      }
    } catch (err) {
      console.error("Attendance rules error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to load attendance rules."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    const percentage = Number(rules.minimumAttendancePercentage);

    if (
      rules.minimumAttendancePercentage === "" ||
      Number.isNaN(percentage) ||
      percentage < 0 ||
      percentage > 100
    ) {
      setError("Minimum attendance percentage must be between 0 and 100.");
      return;
    }

    try {
      setSaving(true);

      const response = await api.put("/superadmin/attendance-rules", {
        minimumAttendancePercentage: percentage,
        allowCorrectionRequests: rules.allowCorrectionRequests,
        qrAttendanceEnabled: rules.qrAttendanceEnabled,
      });

      const data = response.data;

      if (!data.success) {
        setError(data.message || "Failed to save attendance rules.");
        return;
      }

      setSuccess("Attendance rules saved successfully.");

      if (data.rules) {
        setRules({
          minimumAttendancePercentage:
            data.rules.minimumAttendancePercentage ?? 75,
          allowCorrectionRequests:
            data.rules.allowCorrectionRequests ?? true,
          qrAttendanceEnabled:
            data.rules.qrAttendanceEnabled ?? true,
        });
      }
    } catch (err) {
      console.error("Save attendance rules error:", err);

      setError(
        err.response?.data?.message ||
          "Unable to save attendance rules."
      );
    } finally {
      setSaving(false);
    }
  };

  const handlePercentageChange = (value) => {
    setRules((prev) => ({
      ...prev,
      minimumAttendancePercentage: value,
    }));
  };

  if (loading) {
    return (
      <div className="att-page">
        <div className="att-container">
          <div className="att-page-header">
            <div>
              <div className="att-eyebrow">SYSTEM CONFIGURATION</div>
              <h1 className="att-page-title">Attendance Rules</h1>
              <p className="att-page-description">
                Configure attendance policies and system-wide rules.
              </p>
            </div>
          </div>

          <div className="att-card attendance-rules-loading">
            <RefreshCw className="attendance-loading-icon" size={24} />
            <p>Loading attendance configuration...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="att-page">
      <div className="att-container">

        {/* HEADER */}
        <div className="att-page-header attendance-rules-header">
          <div>
            <div className="att-eyebrow">SYSTEM CONFIGURATION</div>

            <h1 className="att-page-title">
              Attendance Rules
            </h1>

            <p className="att-page-description">
              Configure attendance policies, eligibility requirements,
              and attendance system features.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={fetchRules}
            disabled={loading || saving}
          >
            <RefreshCw size={17} />
            Refresh
          </button>
        </div>

        {/* ALERTS */}
        {error && (
          <div className="att-alert att-alert-danger attendance-rules-alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="att-alert att-alert-success attendance-rules-alert">
            <CheckCircle2 size={18} />
            <span>{success}</span>
          </div>
        )}

        {/* OVERVIEW */}
        <div className="attendance-rules-overview">
          <div className="attendance-rules-overview-content">
            <div className="attendance-rules-overview-icon">
              <ShieldCheck size={26} />
            </div>

            <div>
              <h2>Attendance Policy Overview</h2>
              <p>
                Manage the minimum attendance requirements and control
                which attendance features are available across your institution.
              </p>
            </div>
          </div>

          <div className="attendance-rules-overview-status">
            <span className="attendance-rules-status-dot" />
            Configuration Loaded
          </div>
        </div>

        {/* SUMMARY STATS */}
        <div className="att-stats-grid attendance-rules-stats">
          <div className="att-stat-card">
            <div className="att-stat-icon attendance-stat-percentage">
              <Percent size={21} />
            </div>

            <div className="att-stat-label">
              Minimum Attendance
            </div>

            <div className="att-stat-value">
              {rules.minimumAttendancePercentage}%
            </div>

            <div className="attendance-stat-description">
              Required attendance threshold
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon attendance-stat-correction">
              <ClipboardCheck size={21} />
            </div>

            <div className="att-stat-label">
              Correction Requests
            </div>

            <div className="att-stat-value attendance-stat-text">
              {rules.allowCorrectionRequests ? "Enabled" : "Disabled"}
            </div>

            <div className="attendance-stat-description">
              Student attendance corrections
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon attendance-stat-qr">
              <QrCode size={21} />
            </div>

            <div className="att-stat-label">
              QR Attendance
            </div>

            <div className="att-stat-value attendance-stat-text">
              {rules.qrAttendanceEnabled ? "Enabled" : "Disabled"}
            </div>

            <div className="attendance-stat-description">
              QR-based attendance sessions
            </div>
          </div>
        </div>

        {/* SETTINGS */}
        <form onSubmit={handleSave}>
          <div className="att-card attendance-rules-card">

            {/* CARD HEADER */}
            <div className="attendance-rules-card-header">
              <div className="attendance-rules-card-heading">
                <div className="attendance-rules-heading-icon">
                  <Settings size={21} />
                </div>

                <div>
                  <h2>Attendance Configuration</h2>
                  <p>
                    Configure the rules that govern your attendance system.
                  </p>
                </div>
              </div>
            </div>

            {/* SETTINGS CONTENT */}
            <div className="attendance-rules-settings">

              {/* MINIMUM ATTENDANCE */}
              <div className="attendance-rule-item">
                <div className="attendance-rule-content">
                  <div className="attendance-rule-icon">
                    <Percent size={20} />
                  </div>

                  <div className="attendance-rule-info">
                    <h3>Minimum Attendance Percentage</h3>

                    <p>
                      Define the minimum attendance percentage required
                      for students to meet attendance eligibility.
                    </p>

                    <div className="attendance-rule-info-box">
                      <Info size={16} />

                      <span>
                        Students falling below this threshold will be
                        considered attendance-short.
                      </span>
                    </div>
                  </div>
                </div>

                <div className="attendance-percentage-control">
                  <div className="attendance-percentage-input-wrapper">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={rules.minimumAttendancePercentage}
                      onChange={(e) =>
                        handlePercentageChange(e.target.value)
                      }
                      className="attendance-percentage-input"
                    />

                    <span className="attendance-percentage-symbol">
                      %
                    </span>
                  </div>

                  <div className="attendance-percentage-slider-wrapper">
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={
                        rules.minimumAttendancePercentage === ""
                          ? 0
                          : rules.minimumAttendancePercentage
                      }
                      onChange={(e) =>
                        handlePercentageChange(e.target.value)
                      }
                      className="attendance-percentage-slider"
                    />

                    <div className="attendance-slider-labels">
                      <span>0%</span>
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* CORRECTION REQUESTS */}
              <div className="attendance-rule-item">
                <div className="attendance-rule-content">
                  <div className="attendance-rule-icon attendance-rule-icon-correction">
                    <ClipboardCheck size={20} />
                  </div>

                  <div className="attendance-rule-info">
                    <h3>Attendance Correction Requests</h3>

                    <p>
                      Allow students to submit requests when their
                      attendance records have been incorrectly recorded.
                    </p>

                    <div className="attendance-rule-feature-status">
                      <span
                        className={
                          rules.allowCorrectionRequests
                            ? "attendance-feature-status-enabled"
                            : "attendance-feature-status-disabled"
                        }
                      >
                        {rules.allowCorrectionRequests
                          ? "Feature Enabled"
                          : "Feature Disabled"}
                      </span>
                    </div>
                  </div>
                </div>

                <label className="attendance-toggle">
                  <input
                    type="checkbox"
                    checked={rules.allowCorrectionRequests}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        allowCorrectionRequests: e.target.checked,
                      }))
                    }
                  />

                  <span className="attendance-toggle-slider" />
                </label>
              </div>

              {/* QR ATTENDANCE */}
              <div className="attendance-rule-item">
                <div className="attendance-rule-content">
                  <div className="attendance-rule-icon attendance-rule-icon-qr">
                    <QrCode size={20} />
                  </div>

                  <div className="attendance-rule-info">
                    <h3>QR Code Attendance</h3>

                    <p>
                      Enable teachers to start QR-based attendance
                      sessions for students to scan and mark attendance.
                    </p>

                    <div className="attendance-rule-feature-status">
                      <span
                        className={
                          rules.qrAttendanceEnabled
                            ? "attendance-feature-status-enabled"
                            : "attendance-feature-status-disabled"
                        }
                      >
                        {rules.qrAttendanceEnabled
                          ? "Feature Enabled"
                          : "Feature Disabled"}
                      </span>
                    </div>
                  </div>
                </div>

                <label className="attendance-toggle">
                  <input
                    type="checkbox"
                    checked={rules.qrAttendanceEnabled}
                    onChange={(e) =>
                      setRules((prev) => ({
                        ...prev,
                        qrAttendanceEnabled: e.target.checked,
                      }))
                    }
                  />

                  <span className="attendance-toggle-slider" />
                </label>
              </div>
            </div>

            {/* FOOTER */}
            <div className="attendance-rules-footer">
              <div className="attendance-rules-footer-info">
                <ShieldCheck size={17} />

                <span>
                  Changes will apply to the attendance system configuration.
                </span>
              </div>

              <button
                type="submit"
                className="att-btn att-btn-primary attendance-rules-save-btn"
                disabled={saving}
              >
                {saving ? (
                  <RefreshCw size={17} className="attendance-saving-icon" />
                ) : (
                  <Save size={17} />
                )}

                {saving ? "Saving Changes..." : "Save Configuration"}
              </button>
            </div>
          </div>
        </form>

      </div>
    </div>
  );
}

export default AttendanceRules;