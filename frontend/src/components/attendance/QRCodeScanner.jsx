import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import api from "../../services/api";

function QRCodeScanner({ onSuccess }) {
  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const mountedRef = useRef(false);

  const [message, setMessage] = useState("");
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);

  // --------------------------------------------------
  // COMPONENT CLEANUP
  // --------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      const scanner = scannerRef.current;
      scannerRef.current = null;

      if (scanner) {
        const cleanup = async () => {
          try {
            if (scanner.isScanning) {
              await scanner.stop();
            }

            await scanner.clear();
          } catch (error) {
            console.error("Scanner cleanup error:", error);
          }
        };

        cleanup();
      }
    };
  }, []);

  // --------------------------------------------------
  // STOP SCANNER
  // --------------------------------------------------

  const stopScanner = async () => {
    const scanner = scannerRef.current;

    if (!scanner) return;

    scannerRef.current = null;

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }

      await scanner.clear();
    } catch (error) {
      console.error("Scanner stop error:", error);
    }

    if (mountedRef.current) {
      setScanning(false);
    }
  };

  // --------------------------------------------------
  // START SCANNER
  // --------------------------------------------------

  const startScanner = async () => {
    try {
      if (scannerRef.current) return;

      processingRef.current = false;

      setMessage("");
      setLoading(false);

      const scanner = new Html5Qrcode("qr-reader");

      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: {
            width: 250,
            height: 250,
          },
          aspectRatio: 1,
        },
        async (decodedText) => {
          if (processingRef.current) return;

          processingRef.current = true;

          await handleScan(decodedText);
        },
        () => {
          // Ignore normal QR decoding errors.
        }
      );

      if (mountedRef.current) {
        setScanning(true);
      }
    } catch (error) {
      console.error("Camera error:", error);

      await stopScanner();

      if (mountedRef.current) {
        setMessage(
          "Unable to access camera. Please allow camera permission and try again."
        );

        setScanning(false);
      }
    }
  };

  // --------------------------------------------------
  // VERIFY AND MARK ATTENDANCE
  // --------------------------------------------------

  const handleScan = async (qrToken) => {
    try {
      if (!qrToken || typeof qrToken !== "string") {
        throw new Error("Invalid QR code.");
      }

      await stopScanner();

      if (mountedRef.current) {
        setLoading(true);
        setMessage("Verifying attendance...");
      }

      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Please log in again to mark attendance.");
      }

      const response = await api.post(
        "/student/attendance/qr-scan",
        {
          qrToken: qrToken.trim(),
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message || "Unable to mark attendance."
        );
      }

      if (mountedRef.current) {
        setMessage("Attendance marked successfully!");
        setLoading(false);

        if (onSuccess) {
          onSuccess(response.data);
        }
      }
    } catch (error) {
      console.error("Attendance scan error:", error);

      if (mountedRef.current) {
        setMessage(
          error.response?.data?.message ||
            error.message ||
            "Unable to mark attendance. Please try again."
        );

        setLoading(false);
      }
    }
  };

  // --------------------------------------------------
  // RETRY SCANNING
  // --------------------------------------------------

  const handleRetry = () => {
    processingRef.current = false;
    setMessage("");
    startScanner();
  };

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="qr-scanner-widget">

      <div
        id="qr-reader"
        style={{
          width: "100%",
          maxWidth: "400px",
          margin: "20px auto",
        }}
      />

      <div className="qr-scanner-controls">

        {!scanning && !loading && (
          <button
            type="button"
            onClick={startScanner}
            className="qr-start-button"
          >
            Start Scanner
          </button>
        )}

        {scanning && (
          <button
            type="button"
            onClick={stopScanner}
            className="qr-stop-button"
          >
            Stop Scanner
          </button>
        )}

        {loading && (
          <p className="scanner-message">
            Verifying attendance...
          </p>
        )}

        {message && !loading && (
          <div className="scanner-message">
            {message}
          </div>
        )}

        {!scanning &&
          !loading &&
          message &&
          !message.toLowerCase().includes("successfully") && (
            <button
              type="button"
              onClick={handleRetry}
              className="qr-start-button"
            >
              Scan Again
            </button>
          )}

      </div>
    </div>
  );
}

export default QRCodeScanner;