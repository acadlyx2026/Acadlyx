import { useState } from "react";
import {
  Database,
  Download,
  Upload,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  FileArchive,
  ShieldCheck,
  HardDrive,
  FileJson,
  Clock,
  Trash2,
} from "lucide-react";
import api from "../../services/api";


function BackupRestore() {
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  const clearMessages = () => {
    setError("");
    setSuccess("");
  };

  // ==========================
  // CREATE BACKUP
  // ==========================

  const handleBackup = async () => {
    clearMessages();

    try {
      setLoading(true);

      const response = await api.get("/superadmin/backup", {
        responseType: "blob",
      });

      const blob = new Blob([response.data], {
        type: response.headers["content-type"] || "application/octet-stream",
      });

      if (!blob || blob.size === 0) {
        throw new Error("The backup file is empty.");
      }

      const url = window.URL.createObjectURL(blob);

      const link = document.createElement("a");

      link.href = url;

      link.download = `Acadlyx-backup-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      setSuccess("Backup created and downloaded successfully.");
    } catch (err) {
      console.error("Backup error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to create backup. Make sure the backup API is available.",
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================
  // FILE SELECTION
  // ==========================

  const handleFileChange = (e) => {
    clearMessages();

    const file = e.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".json")) {
      setError("Please select a valid JSON backup file.");
      setSelectedFile(null);
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
  };

  // ==========================
  // REMOVE SELECTED FILE
  // ==========================

  const removeSelectedFile = () => {
    setSelectedFile(null);

    const fileInput = document.getElementById("backup-file");

    if (fileInput) {
      fileInput.value = "";
    }

    clearMessages();
  };

  // ==========================
  // RESTORE BACKUP
  // ==========================

  const handleRestore = async () => {
    clearMessages();

    if (!selectedFile) {
      setError("Please select a backup file first.");
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to restore this backup? Existing data may be affected.",
    );

    if (!confirmed) {
      return;
    }

    try {
      setRestoring(true);

      const formData = new FormData();

      formData.append("backup", selectedFile);

      const response = await api.post("/superadmin/restore", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      const data = response.data;

      if (!data.success) {
        setError(data.message || "Restore operation failed.");
        return;
      }

      setSuccess("Backup restored successfully.");

      setSelectedFile(null);

      const fileInput = document.getElementById("backup-file");

      if (fileInput) {
        fileInput.value = "";
      }
    } catch (err) {
      console.error("Restore error:", err);

      setError(err.response?.data?.message || "Unable to restore backup.");
    } finally {
      setRestoring(false);
    }
  };

  // ==========================
  // FORMAT FILE SIZE
  // ==========================

  const formatFileSize = (size) => {
    if (size < 1024) {
      return `${size} Bytes`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(2)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  // ==========================
  // UI
  // ==========================

  return (
    <div className="att-page backup-page">
      <div className="att-container">
        {/* PAGE HEADER */}

        <div className="att-page-header backup-page-header">
          <div>
            <span className="att-eyebrow">SYSTEM MANAGEMENT</span>

            <h1 className="att-page-title">Backup & Restore</h1>

            <p className="att-page-description">
              Protect your institution's attendance data by creating backups and
              restoring previous records.
            </p>
          </div>

          <button
            type="button"
            className="att-btn att-btn-secondary"
            onClick={clearMessages}
          >
            <RefreshCw size={17} />
            Clear Messages
          </button>
        </div>

        {/* ALERTS */}

        {error && (
          <div className="att-alert att-alert-danger backup-alert">
            <AlertCircle size={18} />

            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="att-alert att-alert-success backup-alert">
            <CheckCircle size={18} />

            <span>{success}</span>
          </div>
        )}

        {/* STATUS CARDS */}

        <div className="att-stats-grid backup-stats-grid">
          <div className="att-stat-card">
            <div className="att-stat-icon backup-icon-blue">
              <Database size={22} />
            </div>

            <div>
              <div className="att-stat-label">Backup System</div>

              <div className="att-stat-value backup-stat-text">Available</div>

              <div className="backup-stat-caption">Manual backup enabled</div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon backup-icon-green">
              <ShieldCheck size={22} />
            </div>

            <div>
              <div className="att-stat-label">Data Protection</div>

              <div className="att-stat-value backup-stat-text">Secure</div>

              <div className="backup-stat-caption">Backup before changes</div>
            </div>
          </div>

          <div className="att-stat-card">
            <div className="att-stat-icon backup-icon-purple">
              <FileJson size={22} />
            </div>

            <div>
              <div className="att-stat-label">Backup Format</div>

              <div className="att-stat-value backup-stat-text">JSON</div>

              <div className="backup-stat-caption">Portable backup file</div>
            </div>
          </div>
        </div>

        {/* BACKUP & RESTORE CARDS */}

        <div className="backup-actions-grid">
          {/* CREATE BACKUP */}

          <div className="att-card backup-action-card">
            <div className="backup-card-header">
              <div className="backup-card-icon backup-icon-blue">
                <Database size={23} />
              </div>

              <div className="backup-card-status backup-status-available">
                <span className="backup-status-dot" />
                Available
              </div>
            </div>

            <h2 className="backup-card-title">Create Backup</h2>

            <p className="backup-card-description">
              Export your current portal database into a downloadable JSON
              backup file.
            </p>

            <div className="backup-feature-list">
              <div className="backup-feature-item">
                <CheckCircle size={16} />

                <span>Export portal data</span>
              </div>

              <div className="backup-feature-item">
                <CheckCircle size={16} />

                <span>JSON backup format</span>
              </div>

              <div className="backup-feature-item">
                <CheckCircle size={16} />

                <span>Download locally</span>
              </div>
            </div>

            <div className="backup-card-bottom">
              <div className="backup-format-info">
                <FileJson size={16} />

                <span>JSON File</span>
              </div>

              <button
                type="button"
                className="att-btn att-btn-primary backup-action-button"
                onClick={handleBackup}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <RefreshCw size={17} className="backup-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Download size={17} />
                    Create Backup
                  </>
                )}
              </button>
            </div>
          </div>

          {/* RESTORE BACKUP */}

          <div className="att-card backup-action-card">
            <div className="backup-card-header">
              <div className="backup-card-icon backup-icon-orange">
                <Upload size={23} />
              </div>

              <div className="backup-card-status backup-status-warning">
                <span className="backup-status-dot" />
                Requires Verification
              </div>
            </div>

            <h2 className="backup-card-title">Restore Backup</h2>

            <p className="backup-card-description">
              Upload a previously created JSON backup file to restore portal
              data.
            </p>

            {/* UPLOAD AREA */}

            <label
              htmlFor="backup-file"
              className={`backup-upload-area ${
                selectedFile ? "backup-upload-selected" : ""
              }`}
            >
              <div className="backup-upload-icon">
                {selectedFile ? (
                  <FileCheck size={27} />
                ) : (
                  <FileArchive size={27} />
                )}
              </div>

              <div className="backup-upload-title">
                {selectedFile
                  ? "Backup file selected"
                  : "Select your backup file"}
              </div>

              <div className="backup-upload-description">
                {selectedFile
                  ? "Your file is ready to restore"
                  : "Choose a JSON backup file from your device"}
              </div>

              <span className="backup-browse-button">Browse Files</span>

              <span className="backup-upload-limit">JSON files only</span>

              <input
                id="backup-file"
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                hidden
              />
            </label>

            {/* SELECTED FILE */}

            {selectedFile && (
              <div className="backup-selected-file">
                <div className="backup-selected-file-icon">
                  <FileJson size={20} />
                </div>

                <div className="backup-selected-file-details">
                  <div className="backup-selected-file-name">
                    {selectedFile.name}
                  </div>

                  <div className="backup-selected-file-size">
                    {formatFileSize(selectedFile.size)}
                  </div>
                </div>

                <button
                  type="button"
                  className="att-icon-btn backup-remove-file"
                  onClick={removeSelectedFile}
                  title="Remove selected file"
                >
                  <Trash2 size={17} />
                </button>
              </div>
            )}

            {/* RESTORE BUTTON */}

            <div className="backup-card-bottom backup-restore-bottom">
              <div className="backup-format-info">
                <ShieldCheck size={16} />

                <span>Data restoration</span>
              </div>

              <button
                type="button"
                className="att-btn att-btn-primary backup-action-button"
                onClick={handleRestore}
                disabled={restoring || !selectedFile}
              >
                {restoring ? (
                  <>
                    <RefreshCw size={17} className="backup-spin" />
                    Restoring...
                  </>
                ) : (
                  <>
                    <Upload size={17} />
                    Restore Backup
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* IMPORTANT WARNING */}

        <div className="att-card backup-warning-card">
          <div className="backup-warning-icon">
            <AlertCircle size={22} />
          </div>

          <div className="backup-warning-content">
            <h3>Important — Before Restoring</h3>

            <p>
              Restoring a backup may modify or replace existing portal data.
              Always create a fresh backup before performing a restore
              operation. Ensure that the selected JSON file is valid and belongs
              to the correct institution or portal.
            </p>
          </div>
        </div>

        {/* INFORMATION */}

        <div className="backup-info-grid">
          <div className="backup-info-card">
            <div className="backup-info-icon">
              <HardDrive size={19} />
            </div>

            <div>
              <h4>Keep backups safe</h4>

              <p>
                Store downloaded backups in a secure location to prevent
                accidental loss.
              </p>
            </div>
          </div>

          <div className="backup-info-card">
            <div className="backup-info-icon">
              <Clock size={19} />
            </div>

            <div>
              <h4>Backup regularly</h4>

              <p>
                Create backups regularly to protect important attendance records
                and system information.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BackupRestore;
