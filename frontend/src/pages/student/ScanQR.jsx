import { useState } from "react";
import {
  ScanLine,
  ShieldCheck,
  QrCode,
  CheckCircle2,
  CalendarDays,
  Info,
} from "lucide-react";

import QRCodeScanner from "../../components/attendance/QRCodeScanner";

function ScanQR() {
  const [attendance, setAttendance] = useState(null);

  return (
    <div className="student-page student-qr-page">

      {/* PAGE HEADER */}
      <div className="student-page-header qr-page-header">
        <div>
          <div className="qr-eyebrow">
            SMART ATTENDANCE
          </div>

          <h1>Scan QR Attendance</h1>

          <p>
            Scan the classroom QR code to record your attendance
            securely and instantly.
          </p>
        </div>

        <div className="qr-header-icon">
          <ScanLine size={28} />
        </div>
      </div>

      {/* INSTRUCTIONS */}
      <div className="qr-instructions-card">

        <div className="qr-instructions-icon">
          <Info size={20} />
        </div>

        <div>
          <h3>How to mark attendance</h3>

          <p>
            Open the scanner, allow camera access, and scan the QR
            code displayed by your teacher. Make sure you scan the
            correct classroom attendance QR code.
          </p>
        </div>

      </div>

      {/* MAIN SCANNER */}
      <div className="qr-main-grid">

        <div className="student-card qr-scanner-card">

          <div className="qr-scanner-heading">

            <div>
              <h2>QR Scanner</h2>

              <p>
                Position the QR code inside the scanning area.
              </p>
            </div>

            <div className="qr-scanner-badge">
              <ShieldCheck size={16} />
              Secure
            </div>

          </div>

          <div className="qr-scanner-container">
            <QRCodeScanner
              onSuccess={(data) => {
                setAttendance(data.attendance);
              }}
            />
          </div>

        </div>

        {/* SIDE INFORMATION */}
        <div className="qr-side-panel">

          <div className="student-card qr-info-card">

            <div className="qr-info-icon">
              <QrCode size={22} />
            </div>

            <h3>Attendance Guidelines</h3>

            <ul>
              <li>Scan only the QR code provided by your teacher.</li>
              <li>Ensure your camera permission is enabled.</li>
              <li>Check your attendance status after scanning.</li>
              <li>Do not share attendance QR codes.</li>
            </ul>

          </div>

          <div className="qr-info-highlight">

            <ShieldCheck size={22} />

            <div>
              <h3>Secure Attendance</h3>

              <p>
                Your attendance is recorded through the Acadlyx
                attendance system.
              </p>
            </div>

          </div>

        </div>

      </div>

      {/* SUCCESS */}
      {attendance && (
        <div className="qr-success-card">

          <div className="qr-success-header">

            <div className="qr-success-icon">
              <CheckCircle2 size={26} />
            </div>

            <div>
              <h2>Attendance Marked Successfully!</h2>

              <p>
                Your attendance record has been received.
              </p>
            </div>

          </div>

          <div className="qr-success-details">

            <div className="qr-success-detail">

              <CalendarDays size={18} />

              <div>
                <span>Date</span>

                <strong>
                  {attendance.date || "—"}
                </strong>
              </div>

            </div>

            <div className="qr-success-detail">

              <CheckCircle2 size={18} />

              <div>
                <span>Status</span>

                <strong className="qr-success-status">
                  {attendance.status || "Recorded"}
                </strong>
              </div>

            </div>

            <div className="qr-success-detail">

              <ScanLine size={18} />

              <div>
                <span>Source</span>

                <strong>
                  {attendance.source || "QR Code"}
                </strong>
              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}

export default ScanQR;