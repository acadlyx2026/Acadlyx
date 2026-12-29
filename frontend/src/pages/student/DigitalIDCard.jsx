import { useEffect, useState } from "react";
import {
  User,
  Calendar,
  Phone,
  Droplet,
  GraduationCap,
  Hash,
  Building2,
  Download,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  IdCard,
} from "lucide-react";

import api from "../../services/api";

function DigitalIDCard() {
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchStudentID = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/student/digital-id");

      const result = response.data;

      if (!result.success || !result.data) {
        throw new Error(result.message || "Unable to load student ID card.");
      }

      setStudent(result.data);
    } catch (err) {
      console.error("Digital ID loading error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load your digital ID card.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStudentID();
  }, []);

  const formatDate = (value) => {
    if (!value) return "Not available";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="did-state">
        <RefreshCw className="did-spin" size={30} />
        <h3>Loading your Student ID...</h3>
        <p>Fetching your information from Acadlyx.</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="did-state did-error">
        <AlertCircle size={35} />
        <h3>Unable to load ID card</h3>
        <p>{error}</p>

        <button onClick={fetchStudentID} className="did-button">
          <RefreshCw size={17} />
          Try Again
        </button>
      </div>
    );
  }

  if (!student) return null;

  return (
    <div className="did-page">
      {/* PAGE HEADER */}

      <div className="did-header">
        <div>
          <span className="did-eyebrow">STUDENT SERVICES</span>

          <h1>Digital Student ID Card</h1>

          <p>Your official digital student identity card.</p>
        </div>

        <button type="button" className="did-button" onClick={handlePrint}>
          <Download size={17} />
          Download / Print
        </button>
      </div>

      {/* ID CARD */}

      <div className="did-card-wrapper">
        <div className="did-card">
          <div className="did-card-top">
            <div className="did-brand">
              <div className="did-brand-icon">
                <GraduationCap size={27} />
              </div>

              <div>
                <h2>Acadlyx</h2>
                <span>STUDENT IDENTITY CARD</span>
              </div>
            </div>

            <div className="did-valid-badge">
              <ShieldCheck size={15} />
              STUDENT
            </div>
          </div>

          <div className="did-card-body">
            <div className="did-photo-section">
              {student.profilePhoto ? (
                <img
                  src={student.profilePhoto}
                  alt={student.name}
                  className="did-photo"
                />
              ) : (
                <div className="did-photo-placeholder">
                  <User size={55} />
                </div>
              )}

              <span>STUDENT</span>
            </div>

            <div className="did-main-details">
              <span className="did-label">STUDENT NAME</span>

              <h1>{student.name || "Not available"}</h1>

              <div className="did-identity-row">
                <div>
                  <span className="did-label">ADMISSION NUMBER</span>

                  <strong>{student.admissionNumber || "Not available"}</strong>
                </div>

                <div>
                  <span className="did-label">ROLL NUMBER</span>

                  <strong>{student.rollNumber || "Not available"}</strong>
                </div>
              </div>

              <div className="did-academic-details">
                <div>
                  <GraduationCap size={16} />
                  <span>{student.courseName || "Course not available"}</span>
                </div>

                <div>
                  <Building2 size={16} />
                  <span>
                    {student.departmentName || "Department not available"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="did-card-divider"></div>

          <div className="did-card-footer">
            <div>
              <span className="did-label">SEMESTER</span>
              <strong>{student.semesterName || "Not available"}</strong>
            </div>

            <div>
              <span className="did-label">SECTION</span>
              <strong>{student.sectionName || "Not available"}</strong>
            </div>

            <div>
              <span className="did-label">ACADEMIC YEAR</span>
              <strong>{student.academicYearName || "Not available"}</strong>
            </div>
          </div>

          <div className="did-card-bottom">
            <span>Powered by Acadlyx</span>
            <ShieldCheck size={18} />
          </div>
        </div>
      </div>

      {/* PERSONAL INFORMATION */}

      <div className="did-information">
        <div className="did-information-header">
          <div>
            <span className="did-eyebrow">PROFILE INFORMATION</span>

            <h2>Student Details</h2>
          </div>

          <IdCard size={24} />
        </div>

        <div className="did-information-grid">
          <InformationItem
            icon={Calendar}
            label="Date of Birth"
            value={formatDate(student.dateOfBirth)}
          />

          <InformationItem icon={User} label="Gender" value={student.gender} />

          <InformationItem
            icon={Droplet}
            label="Blood Group"
            value={student.bloodGroup}
          />

          <InformationItem
            icon={Phone}
            label="Contact Number"
            value={student.phone}
          />

          <InformationItem
            icon={Hash}
            label="Student ID"
            value={student.studentId}
          />
        </div>
      </div>

      <div className="did-note">
        <ShieldCheck size={19} />

        <p>
          This digital ID card displays information retrieved from your
          registered Acadlyx student profile. Contact your administrator if any
          information is incorrect.
        </p>
      </div>
    </div>
  );
}

function InformationItem({ icon: Icon, label, value }) {
  return (
    <div className="did-info-item">
      <div className="did-info-icon">
        <Icon size={19} />
      </div>

      <div>
        <span>{label}</span>
        <strong>{value || "Not available"}</strong>
      </div>
    </div>
  );
}

export default DigitalIDCard;
