import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";

import {
  QrCode,
  RefreshCw,
  Download,
  Clock,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";

import { QRCodeCanvas } from "qrcode.react";



const API_URL = "http://127.0.0.1:5000";

function QRCodeDisplay({ sessionId }) {
  const [qrToken, setQrToken] = useState("");
  const [expiresAt, setExpiresAt] = useState(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [remainingTime, setRemainingTime] = useState(0);

  const qrRef = useRef(null);

  // =====================================================
  // GENERATE QR CODE
  // =====================================================

 const generateQRCode = useCallback(
  async (silent = false) => {
    if (!sessionId) {
      setError("Attendance session is required.");
      return;
    }

    try {
      if (!silent) {
        setLoading(true);
      }

      setError("");

      const token = localStorage.getItem("token");

      const response = await axios.post(
        `${API_URL}/teacher/attendance-sessions/${sessionId}/qr`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.data.success) {
        throw new Error(
          response.data.message || "Unable to generate QR code."
        );
      }

      const generatedToken = response.data.qrToken;
      const sessionExpiry = response.data.session?.expiresAt;

      if (!generatedToken || !sessionExpiry) {
        throw new Error("Invalid QR response from the server.");
      }

      const expiryDate = new Date(sessionExpiry);

      if (
        Number.isNaN(expiryDate.getTime()) ||
        Date.now() >= expiryDate.getTime()
      ) {
        throw new Error("This attendance session has expired.");
      }

      setQrToken(generatedToken);
      setExpiresAt(expiryDate);

    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to generate QR code."
      );
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  },
  [sessionId]
);

  // =====================================================
  // GENERATE QR WHEN SESSION CHANGES
  // =====================================================

 // ================================================
// AUTOMATIC QR REFRESH EVERY 10 SECONDS
// ================================================

useEffect(() => {
  if (!sessionId || !expiresAt) return;

  const refreshInterval = setInterval(() => {
    if (Date.now() < expiresAt.getTime()) {
      generateQRCode(true);
    }
  }, 10000);

  return () => clearInterval(refreshInterval);
}, [sessionId, expiresAt, generateQRCode]);

  // =====================================================
  // COUNTDOWN TIMER
  // =====================================================

  useEffect(() => {
    if (!expiresAt) {
      setRemainingTime(0);
      return;
    }

    const updateTimer = () => {
      const remaining = Math.max(
        0,
        Math.floor(
          (expiresAt.getTime() - Date.now()) / 1000
        )
      );

      setRemainingTime(remaining);
    };

    updateTimer();

    const interval = setInterval(
      updateTimer,
      1000
    );

    return () => clearInterval(interval);
  }, [expiresAt]);

  // =====================================================
  // FORMAT TIME
  // =====================================================

  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);

    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  };

  // =====================================================
  // DOWNLOAD QR CODE
  // =====================================================

  const downloadQRCode = () => {
    if (!qrRef.current) return;

    const canvas = qrRef.current.querySelector("canvas");

    if (!canvas) {
      setError("QR code is not available for download.");
      return;
    }

    const imageUrl = canvas.toDataURL("image/png");

    const link = document.createElement("a");

    link.href = imageUrl;

    link.download = `acadlyx-qr-${sessionId}.png`;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="qr-display-container">

      {/* HEADER */}

      <div className="qr-display-header">
        <div className="qr-display-header-icon">
          <QrCode size={21} />
        </div>

        <div>
          <h3>Acadlyx QR Attendance</h3>

          <p>
            Students can scan this QR code using their
            Acadlyx student portal.
          </p>
        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="qr-display-error">
          <AlertCircle size={18} />

          <span>{error}</span>
        </div>
      )}

      {/* LOADING */}

      {loading ? (
        <div className="qr-display-loading">
          <RefreshCw
            size={32}
            className="qr-spin"
          />

          <h3>Generating QR Code</h3>

          <p>Please wait...</p>
        </div>
      ) : qrToken && remainingTime > 0 ? (

        <>
          {/* QR CODE */}

          <div
            className="qr-display-code-wrapper"
            ref={qrRef}
          >
            <div className="qr-display-code">
              <QRCodeCanvas
                value={qrToken}
                size={260}
                level="H"
                includeMargin={true}
                imageSettings={{
                  src: "/acadlyx-logo.png",
                  height: 42,
                  width: 42,
                  excavate: true,
                }}
              />
            </div>
          </div>

          {/* SESSION INFORMATION */}

          <div className="qr-display-session-info">
            <div className="qr-display-info-item">
              <Clock size={17} />

              <span>QR expires in</span>

              <strong
                className={
                  remainingTime <= 60
                    ? "qr-time-warning"
                    : ""
                }
              >
                {formatTime(remainingTime)}
              </strong>
            </div>

            <div className="qr-display-info-item">
              <ShieldCheck size={17} />

              <span>Session</span>

              <strong>Active</strong>
            </div>
          </div>

          {/* INSTRUCTIONS */}

          <div className="qr-display-instructions">
            <h4>How students mark attendance</h4>

            <ol>
              <li>Open the Acadlyx student portal.</li>

              <li>Navigate to Scan QR.</li>

              <li>Allow camera access when requested.</li>

              <li>Scan the QR code displayed above.</li>

              <li>
                Attendance is recorded automatically
                after successful verification.
              </li>
            </ol>
          </div>

          {/* ACTIONS */}

          <div className="qr-display-actions">
            <button
              type="button"
              className="qr-download-button"
              onClick={downloadQRCode}
            >
              <Download size={17} />

              Download QR
            </button>

            <button
              type="button"
              className="qr-refresh-button"
              onClick={generateQRCode}
              disabled={loading || remainingTime <= 0}
              title={
                remainingTime <= 0
                  ? "Attendance session has expired"
                  : "Generate another QR token"
              }
            >
              <RefreshCw size={17} />

              Refresh QR
            </button>
          </div>

          <div className="qr-display-security">
            <ShieldCheck size={17} />

            <span>
              Only authenticated students assigned to
              this class can mark attendance.
            </span>
          </div>
        </>

      ) : (

        /* EXPIRED OR UNAVAILABLE */

        <div className="qr-display-expired">
          <div className="qr-expired-icon">
            <AlertCircle size={30} />
          </div>

          <h3>QR Code Unavailable</h3>

          <p>
            {error ||
              "The attendance session has expired or the QR code is unavailable."}
          </p>

          <button
            type="button"
            className="qr-refresh-button"
            onClick={generateQRCode}
            disabled={loading}
          >
            <RefreshCw size={17} />

            Try Again
          </button>
        </div>
      )}

    </div>
  );
}

export default QRCodeDisplay;