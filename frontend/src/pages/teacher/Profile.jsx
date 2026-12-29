import { useEffect, useState } from "react";

import {
  User,
  Mail,
  Phone,
  Briefcase,
  Building2,
  ShieldCheck,
  Save,
  Lock,
  GraduationCap,
  KeyRound,
} from "lucide-react";

import api from "../../services/api";


function Profile() {

  const [profile, setProfile] = useState({
    name: "",
    email: "",
    phone: "",
    employeeId: "",
    designation: "",
    departmentName: "",
    status: "",
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [changingPassword, setChangingPassword] = useState(false);

  const [message, setMessage] = useState("");

  const [passwordMessage, setPasswordMessage] = useState("");


  // =====================================================
  // FETCH TEACHER PROFILE
  // =====================================================

  useEffect(() => {

    let mounted = true;

    const fetchProfile = async () => {

      try {

        setLoading(true);

        const response = await api.get(
          "/superadmin/teachers/profile"
        );

        if (!mounted) return;

        const data = response.data.data;

        setProfile({
          name: data.name || "",
          email: data.email || "",
          phone: data.phone || "",
          employeeId: data.employeeId || "",
          designation: data.designation || "",
          departmentName: data.departmentName || "",
          status: data.status || "",
        });

        setMessage("");

      } catch (error) {

        console.error(
          "Profile fetch error:",
          error.response?.data || error
        );

        if (mounted) {

          setMessage(
            error.response?.data?.message ||
            "Unable to fetch profile information."
          );

        }

      } finally {

        if (mounted) {
          setLoading(false);
        }

      }

    };

    fetchProfile();

    return () => {
      mounted = false;
    };

  }, []);


  // =====================================================
  // PROFILE INPUT CHANGE
  // =====================================================

  const handleProfileChange = (event) => {

    const { name, value } = event.target;

    setProfile((previous) => ({
      ...previous,
      [name]: value,
    }));

  };


  // =====================================================
  // PASSWORD INPUT CHANGE
  // =====================================================

  const handlePasswordChange = (event) => {

    const { name, value } = event.target;

    setPasswordData((previous) => ({
      ...previous,
      [name]: value,
    }));

  };


  // =====================================================
  // UPDATE PROFILE
  // =====================================================

  const handleProfileSubmit = async (event) => {

    event.preventDefault();

    try {

      setSaving(true);

      setMessage("");

      const response = await api.put(
        "/superadmin/teachers/profile",
        {
          name: profile.name,
          phone: profile.phone,
        }
      );

      const data = response.data.data;

      setProfile((previous) => ({
        ...previous,
        name: data.name ?? previous.name,
        phone: data.phone ?? previous.phone,
      }));

      setMessage(
        response.data.message ||
        "Profile updated successfully."
      );

    } catch (error) {

      console.error(
        "Profile update error:",
        error.response?.data || error
      );

      setMessage(
        error.response?.data?.message ||
        "Unable to update profile."
      );

    } finally {

      setSaving(false);

    }

  };


  // =====================================================
  // CHANGE PASSWORD
  // =====================================================

  const handlePasswordSubmit = async (event) => {

    event.preventDefault();

    setPasswordMessage("");

    if (
      passwordData.newPassword !==
      passwordData.confirmPassword
    ) {

      setPasswordMessage(
        "New password and confirmation do not match."
      );

      return;

    }

    if (passwordData.newPassword.length < 8) {

      setPasswordMessage(
        "New password must contain at least 8 characters."
      );

      return;

    }

    setChangingPassword(true);

    try {

      /*
        Connect this to your existing change-password API
        after verifying its backend route and request schema.
      */

      setPasswordMessage(
        "Password change API is not connected yet."
      );

    } catch (error) {

      setPasswordMessage(
        error.response?.data?.message ||
        "Unable to change password."
      );

    } finally {

      setChangingPassword(false);

    }

  };


  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {

    return (

      <div className="teacher-profile-page">

        <div className="tp-loading-panel">

          <div className="tp-loading-spinner" />

          <p>Loading profile...</p>

        </div>

      </div>

    );

  }


  // =====================================================
  // MAIN PAGE
  // =====================================================

  return (

    <div className="teacher-profile-page">

      {/* PAGE HEADER */}

      <div className="tp-page-header">

        <div>

          <div className="tp-eyebrow">
            FACULTY PORTAL
          </div>

          <h1>My Profile</h1>

          <p>
            Manage your personal information and account security.
          </p>

        </div>

        <div className="tp-header-icon">

          <User size={27} />

        </div>

      </div>


      {/* PROFILE SUMMARY */}

      <div className="tp-profile-summary">

        <div className="tp-profile-avatar">

          <User size={34} />

        </div>

        <div className="tp-profile-summary-info">

          <h2>
            {profile.name || "Teacher Account"}
          </h2>

          <p>
            {profile.designation || "Faculty Member"}
          </p>

          <div className="tp-summary-badges">

            <span className="tp-account-badge">

              <ShieldCheck size={14} />

              {profile.status || "Unknown"}

            </span>

            {profile.employeeId && (

              <span className="tp-employee-badge">

                ID: {profile.employeeId}

              </span>

            )}

          </div>

        </div>

      </div>


      {/* PERSONAL INFORMATION */}

      <section className="tp-panel">

        <div className="tp-panel-header">

          <div className="tp-panel-title-icon">

            <User size={20} />

          </div>

          <div>

            <h2>Personal Information</h2>

            <p>
              Update your personal contact information.
            </p>

          </div>

        </div>


        <form onSubmit={handleProfileSubmit}>

          <div className="tp-form-grid">

            {/* FULL NAME */}

            <div className="tp-form-group">

              <label>Full Name</label>

              <div className="tp-input-wrapper">

                <User size={17} />

                <input
                  type="text"
                  name="name"
                  placeholder="Enter your full name"
                  value={profile.name}
                  onChange={handleProfileChange}
                  required
                />

              </div>

            </div>


            {/* EMAIL */}

            <div className="tp-form-group">

              <label>Email Address</label>

              <div className="tp-input-wrapper tp-readonly-input">

                <Mail size={17} />

                <input
                  type="email"
                  value={profile.email}
                  placeholder="Email address"
                  readOnly
                />

                <span className="tp-readonly-label">
                  Verified
                </span>

              </div>

            </div>


            {/* PHONE */}

            <div className="tp-form-group">

              <label>Phone Number</label>

              <div className="tp-input-wrapper">

                <Phone size={17} />

                <input
                  type="tel"
                  name="phone"
                  placeholder="Enter phone number"
                  value={profile.phone}
                  onChange={handleProfileChange}
                />

              </div>

            </div>


            {/* EMPLOYEE ID */}

            <div className="tp-form-group">

              <label>Employee ID</label>

              <div className="tp-input-wrapper tp-readonly-input">

                <Briefcase size={17} />

                <input
                  type="text"
                  value={profile.employeeId}
                  placeholder="Employee ID"
                  readOnly
                />

              </div>

            </div>


            {/* DESIGNATION */}

            <div className="tp-form-group">

              <label>Designation</label>

              <div className="tp-input-wrapper tp-readonly-input">

                <GraduationCap size={17} />

                <input
                  type="text"
                  value={profile.designation}
                  placeholder="Designation"
                  readOnly
                />

              </div>

            </div>


            {/* DEPARTMENT */}

            <div className="tp-form-group">

              <label>Department</label>

              <div className="tp-input-wrapper tp-readonly-input">

                <Building2 size={17} />

                <input
                  type="text"
                  value={profile.departmentName}
                  placeholder="Department"
                  readOnly
                />

              </div>

            </div>

          </div>


          {/* ACCOUNT STATUS */}

          <div className="tp-account-status">

            <div className="tp-status-icon">

              <ShieldCheck size={19} />

            </div>

            <div className="tp-status-content">

              <span>Account Status</span>

              <strong>
                {profile.status || "Unknown"}
              </strong>

            </div>

            <span className="tp-status-indicator">

              ● {profile.status || "Unknown"}

            </span>

          </div>


          {/* MESSAGE */}

          {message && (

            <div className="tp-message">

              {message}

            </div>

          )}


          {/* SAVE */}

          <div className="tp-form-actions">

            <button
              type="submit"
              className="tp-primary-button"
              disabled={saving}
            >

              <Save size={17} />

              {saving ? "Saving..." : "Save Changes"}

            </button>

          </div>

        </form>

      </section>


      {/* ACCOUNT SECURITY */}

      <section className="tp-panel tp-security-panel">

        <div className="tp-panel-header">

          <div className="tp-panel-title-icon security-icon">

            <Lock size={20} />

          </div>

          <div>

            <h2>Account Security</h2>

            <p>
              Keep your account secure by regularly updating your password.
            </p>

          </div>

        </div>


        <form onSubmit={handlePasswordSubmit}>

          {/* CURRENT PASSWORD */}

          <div className="tp-form-group">

            <label>Current Password</label>

            <div className="tp-input-wrapper">

              <KeyRound size={17} />

              <input
                type="password"
                name="currentPassword"
                placeholder="Enter current password"
                value={passwordData.currentPassword}
                onChange={handlePasswordChange}
                autoComplete="current-password"
                required
              />

            </div>

          </div>


          <div className="tp-form-grid">

            {/* NEW PASSWORD */}

            <div className="tp-form-group">

              <label>New Password</label>

              <div className="tp-input-wrapper">

                <Lock size={17} />

                <input
                  type="password"
                  name="newPassword"
                  placeholder="Enter new password"
                  value={passwordData.newPassword}
                  onChange={handlePasswordChange}
                  minLength={8}
                  autoComplete="new-password"
                  required
                />

              </div>

              <small className="tp-input-hint">
                Minimum 8 characters.
              </small>

            </div>


            {/* CONFIRM PASSWORD */}

            <div className="tp-form-group">

              <label>Confirm New Password</label>

              <div className="tp-input-wrapper">

                <Lock size={17} />

                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="Confirm new password"
                  value={passwordData.confirmPassword}
                  onChange={handlePasswordChange}
                  minLength={8}
                  autoComplete="new-password"
                  required
                />

              </div>

            </div>

          </div>


          {passwordMessage && (

            <div className="tp-message">

              {passwordMessage}

            </div>

          )}


          <div className="tp-form-actions">

            <button
              type="submit"
              className="tp-primary-button security-button"
              disabled={changingPassword}
            >

              <Lock size={17} />

              {changingPassword
                ? "Changing Password..."
                : "Change Password"}

            </button>

          </div>

        </form>

      </section>

    </div>

  );

}

export default Profile;