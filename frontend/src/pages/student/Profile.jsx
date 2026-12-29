import { useEffect, useState } from "react";

import {
  User,
  Mail,
  Phone,
  GraduationCap,
  Building2,
  CalendarDays,
  Hash,
  Layers3,
  AlertCircle,
  ShieldCheck,
  BookOpen,
  RefreshCw,
  MapPin,
  Heart,
  Users,
  Contact,
  Globe,
  Droplets,
  CalendarCheck,
  Info,
} from "lucide-react";

import api from "../../services/api";

function StudentProfile() {
  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // ========================================================
  // FETCH STUDENT PROFILE
  // ========================================================

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/profile");

      const data = response.data?.user;

      if (!data) {
        throw new Error("Student profile was not returned by the server.");
      }

      setProfile(data);
    } catch (err) {
      console.error("Failed to load student profile:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to load student profile.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  // ========================================================
  // FORMAT DATE
  // ========================================================

  const formatDate = (value) => {
    if (!value) {
      return "—";
    }

    try {
      const date = new Date(value);

      if (Number.isNaN(date.getTime())) {
        return value;
      }

      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });
    } catch {
      return value;
    }
  };

  // ========================================================
  // REUSABLE INFORMATION FIELD
  // ========================================================

  const ProfileField = ({ label, value, icon: Icon, fullWidth = false }) => {
    const displayValue =
      value !== undefined && value !== null && String(value).trim() !== ""
        ? value
        : "—";

    return (
      <div
        className={`profile-form-group ${
          fullWidth ? "profile-field-full" : ""
        }`}
      >
        <label>{label}</label>

        <div className="profile-input-wrapper disabled">
          {Icon && <Icon size={17} />}

          <input type="text" value={displayValue} readOnly disabled />
        </div>
      </div>
    );
  };

  // ========================================================
  // REUSABLE SECTION HEADER
  // ========================================================

  const SectionHeader = ({ icon: Icon, title, description }) => (
    <div className="profile-section-header">
      <div className="profile-section-title-icon">
        <Icon size={20} />
      </div>

      <div>
        <h2>{title}</h2>

        <p>{description}</p>
      </div>
    </div>
  );

  // ========================================================
  // LOADING
  // ========================================================

  if (loading) {
    return (
      <div className="student-page student-profile-page">
        <div className="profile-loading-container">
          <div className="profile-loading-spinner" />

          <h3>Loading your profile</h3>

          <p>Please wait while we retrieve your information.</p>
        </div>
      </div>
    );
  }

  // ========================================================
  // ERROR
  // ========================================================

  if (!profile) {
    return (
      <div className="student-page student-profile-page">
        <div className="profile-error-card">
          <div className="profile-error-icon">
            <AlertCircle size={25} />
          </div>

          <h2>Profile unavailable</h2>

          <p>{error || "Your profile could not be loaded at this time."}</p>

          <button
            type="button"
            className="profile-retry-button"
            onClick={fetchProfile}
          >
            <RefreshCw size={16} />
            Try Again
          </button>
        </div>
      </div>
    );
  }

  // ========================================================
  // MAIN
  // ========================================================

  return (
    <div className="student-page student-profile-page">
      {/* ==================================================
          PROFILE HEADER
      ================================================== */}

      <div className="profile-page-header">
        <div className="profile-header-content">
          <div className="profile-avatar">
            {profile.name?.trim()?.charAt(0)?.toUpperCase() || "S"}
          </div>

          <div className="profile-header-text">
            <span className="profile-eyebrow">STUDENT ACCOUNT</span>

            <h1>{profile.name || "Student"}</h1>

            <p>View your registered personal and academic information.</p>

            <div className="profile-header-badges">
              <span className="profile-status-badge">
                <span className="profile-status-dot" />

                {profile.status || "Active"}
              </span>

              {profile.rollNumber && (
                <span className="profile-roll-badge">
                  <Hash size={13} />
                  Roll No. {profile.rollNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="profile-header-decoration">
          <User size={50} />
        </div>
      </div>

      {/* ==================================================
          ERROR MESSAGE
      ================================================== */}

      {error && (
        <div className="profile-alert profile-alert-error">
          <AlertCircle size={19} />

          <span>{error}</span>
        </div>
      )}

      {/* ==================================================
          READ-ONLY INFORMATION NOTICE
      ================================================== */}

      <div className="profile-alert profile-alert-success">
        <ShieldCheck size={19} />

        <span>
          Your profile information is managed by the administrator. Contact your
          administrator if any information needs correction.
        </span>
      </div>

      {/* ==================================================
          BASIC INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={User}
          title="Basic Information"
          description="Your registered student account information."
        />

        <div className="profile-form-grid">
          <ProfileField label="Full Name" value={profile.name} icon={User} />

          <ProfileField
            label="Email Address"
            value={profile.email}
            icon={Mail}
          />

          <ProfileField
            label="Phone Number"
            value={profile.phone}
            icon={Phone}
          />

          <ProfileField
            label="Admission Number"
            value={profile.admissionNumber}
            icon={Hash}
          />

          <ProfileField
            label="Roll Number"
            value={profile.rollNumber}
            icon={Hash}
          />

          <ProfileField
            label="Student ID"
            value={profile.studentId}
            icon={Contact}
          />
        </div>
      </div>

      {/* ==================================================
          PERSONAL INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={CalendarDays}
          title="Personal Information"
          description="Personal details registered by the administrator."
        />

        <div className="profile-form-grid">
          <ProfileField
            label="Date of Birth"
            value={formatDate(profile.dateOfBirth)}
            icon={CalendarDays}
          />

          <ProfileField label="Gender" value={profile.gender} icon={User} />

          <ProfileField
            label="Blood Group"
            value={profile.bloodGroup}
            icon={Droplets}
          />

          <ProfileField
            label="Nationality"
            value={profile.nationality}
            icon={Globe}
          />
        </div>
      </div>

      {/* ==================================================
          ADDRESS INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={MapPin}
          title="Address Information"
          description="Your registered residential address."
        />

        <div className="profile-form-grid">
          <ProfileField
            label="Address Line 1"
            value={profile.addressLine1}
            icon={MapPin}
            fullWidth
          />

          <ProfileField
            label="Address Line 2"
            value={profile.addressLine2}
            icon={MapPin}
            fullWidth
          />

          <ProfileField label="City" value={profile.city} icon={Building2} />

          <ProfileField label="State" value={profile.state} icon={MapPin} />

          <ProfileField label="PIN Code" value={profile.pinCode} icon={Hash} />

          <ProfileField label="Country" value={profile.country} icon={Globe} />
        </div>
      </div>

      {/* ==================================================
          GUARDIAN INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={Users}
          title="Guardian Information"
          description="Registered parent or guardian details."
        />

        <div className="profile-form-grid">
          <ProfileField
            label="Guardian Name"
            value={profile.guardianName}
            icon={User}
          />

          <ProfileField
            label="Relationship"
            value={profile.guardianRelationship}
            icon={Users}
          />

          <ProfileField
            label="Guardian Phone"
            value={profile.guardianPhone}
            icon={Phone}
          />

          <ProfileField
            label="Guardian Email"
            value={profile.guardianEmail}
            icon={Mail}
          />
        </div>
      </div>

      {/* ==================================================
          EMERGENCY INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={Contact}
          title="Emergency Information"
          description="Emergency contact details registered with Acadlyx."
        />

        <div className="profile-form-grid">
          <ProfileField
            label="Emergency Contact"
            value={profile.emergencyContact}
            icon={Phone}
            fullWidth
          />
        </div>
      </div>

      {/* ==================================================
          ADDITIONAL INFORMATION
      ================================================== */}

      <div className="student-card profile-information-card">
        <SectionHeader
          icon={Info}
          title="Additional Information"
          description="Additional details maintained by the administrator."
        />

        <div className="profile-form-grid">
          <ProfileField
            label="Admission Date"
            value={formatDate(profile.admissionDate)}
            icon={CalendarCheck}
          />

          <ProfileField
            label="Student Category"
            value={profile.studentCategory}
            icon={GraduationCap}
          />

          <ProfileField
            label="Allergies"
            value={profile.allergies}
            icon={Heart}
            fullWidth
          />

          <ProfileField
            label="Medical Information"
            value={profile.medicalInformation}
            icon={Info}
            fullWidth
          />
        </div>
      </div>

      {/* ==================================================
          ACADEMIC INFORMATION
      ================================================== */}

      <div className="student-card profile-academic-card">
        <SectionHeader
          icon={GraduationCap}
          title="Academic Information"
          description="Your academic details assigned by the administrator."
        />

        <div className="profile-academic-grid">
          {/* DEPARTMENT */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon">
              <Building2 size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Department</span>

              <strong>{profile.department?.name || "—"}</strong>

              {profile.department?.code && (
                <small>{profile.department.code}</small>
              )}
            </div>
          </div>

          {/* COURSE */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon">
              <GraduationCap size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Course</span>

              <strong>{profile.course?.name || "—"}</strong>

              {profile.course?.code && <small>{profile.course.code}</small>}
            </div>
          </div>

          {/* SECTION */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon">
              <Layers3 size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Section</span>

              <strong>{profile.section?.name || "—"}</strong>

              {profile.section?.code && <small>{profile.section.code}</small>}
            </div>
          </div>

          {/* ACADEMIC YEAR */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon">
              <CalendarDays size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Academic Year</span>

              <strong>{profile.academicYear?.name || "—"}</strong>
            </div>
          </div>

          {/* SEMESTER */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon">
              <BookOpen size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Semester</span>

              <strong>{profile.semester?.name || "—"}</strong>
            </div>
          </div>

          {/* STATUS */}

          <div className="profile-academic-item">
            <div className="profile-academic-icon status">
              <ShieldCheck size={19} />
            </div>

            <div className="profile-academic-content">
              <span>Account Status</span>

              <strong>
                <span
                  className={`profile-account-status ${
                    profile.status === "active" ? "active" : "inactive"
                  }`}
                >
                  <span className="profile-account-dot" />

                  {profile.status || "Unknown"}
                </span>
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* ==================================================
          REFRESH PROFILE
      ================================================== */}

      <div className="profile-form-footer">
        <div className="profile-save-information">
          <ShieldCheck size={16} />

          <span>Profile information is managed securely by Acadlyx.</span>
        </div>

        <button
          type="button"
          className="profile-save-button"
          onClick={fetchProfile}
          disabled={loading}
        >
          <RefreshCw size={16} />
          Refresh Profile
        </button>
      </div>
    </div>
  );
}

export default StudentProfile;
