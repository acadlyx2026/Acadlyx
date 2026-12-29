import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import DashboardLayout from "./components/layout/DashboardLayout";
import ProtectedRoute from "./components/common/ProtectedRoute";

// =====================================================
// AUTHENTICATION
// =====================================================

import Login from "./pages/auth/Login";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";

// =====================================================
// SUPER ADMIN
// =====================================================

import SuperAdminDashboard from "./pages/superadmin/Dashboard";
import SuperAdminAdmins from "./pages/superadmin/Admins";
import SuperAdminTeachers from "./pages/superadmin/Teachers";
import SuperAdminStudents from "./pages/superadmin/Students";
import SuperAdminDepartments from "./pages/superadmin/Departments";
import SuperAdminSubjects from "./pages/superadmin/Subjects";
import SuperAdminAcademicYears from "./pages/superadmin/AcademicYears";
import SuperAdminSemesters from "./pages/superadmin/Semesters";
import SuperAdminSections from "./pages/superadmin/Sections";
import SuperAdminClassrooms from "./pages/superadmin/Classrooms";
import SuperAdminTeacherAssignments from "./pages/superadmin/TeacherAssignments";
import SuperAdminTimetable from "./pages/superadmin/Timetable";
import SuperAdminAttendanceRules from "./pages/superadmin/AttendanceRules";
import RollNumberSettings from "./pages/superadmin/RollNumberSettings";
import SuperAdminPermissions from "./pages/superadmin/Permissions";
import SuperAdminReports from "./pages/superadmin/Reports";
import SuperAdminActivityLogs from "./pages/superadmin/ActivityLogs";
import SuperAdminBackupRestore from "./pages/superadmin/BackupRestore";
import SuperAdminSubjectRegistration from "./pages/superadmin/SubjectRegistration";
import SuperAdminCredentialManagement from "./pages/superadmin/CredentialManagement";
import Courses from "./pages/superadmin/Courses";

// =====================================================
// ADMIN
// =====================================================

import AdminDashboard from "./pages/admin/Dashboard";
import AdminStudents from "./pages/admin/Students";
import AdminTeachers from "./pages/admin/Teachers";
import AdminDepartments from "./pages/admin/Departments";
import AdminSubjects from "./pages/admin/Subjects";
import AdminSections from "./pages/admin/Sections";
import AdminClassrooms from "./pages/admin/Classrooms";
import AdminTeacherAssignments from "./pages/admin/TeacherAssignments";
import AdminTimetable from "./pages/admin/Timetable";
import AdminAttendance from "./pages/admin/Attendance";
import AdminShortage from "./pages/admin/Shortage";
import AdminNotifications from "./pages/admin/Notifications";
import AdminReports from "./pages/admin/Reports";
import SubjectRegistrationConfig from "./pages/admin/SubjectRegistrationConfig";

// =====================================================
// TEACHER
// =====================================================

import TeacherDashboard from "./pages/teacher/TeacherDashboard";
import TeacherClasses from "./pages/teacher/MyClasses";
import TeacherSubjects from "./pages/teacher/MySubjects";
import TeacherTimetable from "./pages/teacher/MyTimetable";
import TeacherAttendance from "./pages/teacher/Attendance";
import TeacherAttendanceHistory from "./pages/teacher/AttendanceHistory";
import TeacherStudentAttendance from "./pages/teacher/StudentAttendance";
import TeacherCorrectionRequests from "./pages/teacher/CorrectionRequests";
import TeacherReports from "./pages/teacher/Reports";
import TeacherProfile from "./pages/teacher/Profile";

// =====================================================
// STUDENT
// =====================================================

import StudentDashboard from "./pages/student/Dashboard";
import StudentSubjects from "./pages/student/MySubjects";
import StudentTimetable from "./pages/student/MyTimetable";
import StudentScanQR from "./pages/student/ScanQR";
import StudentAttendance from "./pages/student/MyAttendance";
import StudentAttendanceHistory from "./pages/student/AttendanceHistory";
import StudentShortage from "./pages/student/Shortage";
import StudentCorrectionRequest from "./pages/student/CorrectionRequest";
import StudentNotifications from "./pages/student/Notifications";
import StudentProfile from "./pages/student/Profile";
import LeaveManagement from "./pages/student/LeaveManagement";
import ExaminationManagement from "./pages/student/ExaminationManagement";
import DigitalIDCard from "./pages/student/DigitalIDCard";
import AcademicCalendar from "./pages/student/AcademicCalendar";
import AssignmentManagement from "./pages/student/AssignmentManagement";
import FeeManagement from "./pages/student/FeeManagement";
import FeedbackSupport from "./pages/student/FeedbackSupport";
import SubjectRegistration from "./pages/student/SubjectRegistration";

// =====================================================
// APP
// =====================================================

function App() {
  return (
    <BrowserRouter>
      <Routes>

        {/* =================================================
            AUTHENTICATION
        ================================================= */}

        <Route path="/login" element={<Login />} />

        <Route
          path="/forgot-password"
          element={<ForgotPassword />}
        />

        <Route
          path="/reset-password"
          element={<ResetPassword />}
        />

        {/* =================================================
            SUPER ADMIN
        ================================================= */}

        <Route element={<ProtectedRoute allowedRoles={["super_admin"]} />}>

          <Route
            path="/superadmin/dashboard"
            element={
              <DashboardLayout activeItem="Dashboard">
                <SuperAdminDashboard />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/admins"
            element={
              <DashboardLayout activeItem="Admins">
                <SuperAdminAdmins />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/teachers"
            element={
              <DashboardLayout activeItem="Teachers">
                <SuperAdminTeachers />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/students"
            element={
              <DashboardLayout activeItem="Students">
                <SuperAdminStudents />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/courses"
            element={
              <DashboardLayout activeItem="Courses">
                <Courses />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/departments"
            element={
              <DashboardLayout activeItem="Departments">
                <SuperAdminDepartments />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/subjects"
            element={
              <DashboardLayout activeItem="Subjects">
                <SuperAdminSubjects />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/academic-years"
            element={
              <DashboardLayout activeItem="Academic Years">
                <SuperAdminAcademicYears />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/semesters"
            element={
              <DashboardLayout activeItem="Semesters">
                <SuperAdminSemesters />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/sections"
            element={
              <DashboardLayout activeItem="Sections">
                <SuperAdminSections />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/classrooms"
            element={
              <DashboardLayout activeItem="Classrooms">
                <SuperAdminClassrooms />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/teacher-assignments"
            element={
              <DashboardLayout activeItem="Teacher Assignments">
                <SuperAdminTeacherAssignments />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/timetable"
            element={
              <DashboardLayout activeItem="Timetable">
                <SuperAdminTimetable />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/attendance-rules"
            element={
              <DashboardLayout activeItem="Attendance Rules">
                <SuperAdminAttendanceRules />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/roll-number-settings"
            element={
              <DashboardLayout activeItem="Roll Number Settings">
                <RollNumberSettings />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/permissions"
            element={
              <DashboardLayout activeItem="Permissions">
                <SuperAdminPermissions />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/reports"
            element={
              <DashboardLayout activeItem="Reports">
                <SuperAdminReports />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/activity-logs"
            element={
              <DashboardLayout activeItem="Activity Logs">
                <SuperAdminActivityLogs />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/backup-restore"
            element={
              <DashboardLayout activeItem="Backup & Restore">
                <SuperAdminBackupRestore />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/subject-registration"
            element={
              <DashboardLayout activeItem="Subject Registration">
                <SuperAdminSubjectRegistration />
              </DashboardLayout>
            }
          />

          <Route
            path="/superadmin/credential-management"
            element={
              <DashboardLayout activeItem="Credential Management">
                <SuperAdminCredentialManagement />
              </DashboardLayout>
            }
          />

        </Route>

        {/* =================================================
            ADMIN
        ================================================= */}

        <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>

          <Route
            path="/admin/dashboard"
            element={
              <DashboardLayout activeItem="Dashboard">
                <AdminDashboard />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/students"
            element={
              <DashboardLayout activeItem="Students">
                <AdminStudents />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/teachers"
            element={
              <DashboardLayout activeItem="Teachers">
                <AdminTeachers />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/departments"
            element={
              <DashboardLayout activeItem="Departments">
                <AdminDepartments />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/subjects"
            element={
              <DashboardLayout activeItem="Subjects">
                <AdminSubjects />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/sections"
            element={
              <DashboardLayout activeItem="Sections">
                <AdminSections />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/classrooms"
            element={
              <DashboardLayout activeItem="Classrooms">
                <AdminClassrooms />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/teacher-assignments"
            element={
              <DashboardLayout activeItem="Teacher Assignments">
                <AdminTeacherAssignments />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/timetable"
            element={
              <DashboardLayout activeItem="Timetable">
                <AdminTimetable />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/attendance"
            element={
              <DashboardLayout activeItem="Attendance">
                <AdminAttendance />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/shortage"
            element={
              <DashboardLayout activeItem="Shortage">
                <AdminShortage />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/notifications"
            element={
              <DashboardLayout activeItem="Notifications">
                <AdminNotifications />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/reports"
            element={
              <DashboardLayout activeItem="Reports">
                <AdminReports />
              </DashboardLayout>
            }
          />

          <Route
            path="/admin/subject-registration"
            element={
              <DashboardLayout activeItem="Subject Registration">
                <SubjectRegistrationConfig />
              </DashboardLayout>
            }
          />

        </Route>

        {/* =================================================
            TEACHER
        ================================================= */}

        <Route element={<ProtectedRoute allowedRoles={["teacher"]} />}>

          <Route
            path="/teacher/dashboard"
            element={
              <DashboardLayout activeItem="Dashboard">
                <TeacherDashboard />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/classes"
            element={
              <DashboardLayout activeItem="My Classes">
                <TeacherClasses />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/subjects"
            element={
              <DashboardLayout activeItem="My Subjects">
                <TeacherSubjects />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/timetable"
            element={
              <DashboardLayout activeItem="My Timetable">
                <TeacherTimetable />
              </DashboardLayout>
            }
          />

          {/* UNIFIED ATTENDANCE */}

          <Route
            path="/teacher/attendance"
            element={
              <DashboardLayout activeItem="Attendance">
                <TeacherAttendance />
              </DashboardLayout>
            }
          />

          {/* OLD QR ATTENDANCE URL REDIRECT */}

          <Route
            path="/teacher/qr-attendance"
            element={
              <Navigate
                to="/teacher/attendance"
                replace
              />
            }
          />

          {/* OLD MANUAL ATTENDANCE URL REDIRECT */}

          <Route
            path="/teacher/manual-attendance"
            element={
              <Navigate
                to="/teacher/attendance"
                replace
              />
            }
          />

          <Route
            path="/teacher/attendance-history"
            element={
              <DashboardLayout activeItem="Attendance History">
                <TeacherAttendanceHistory />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/student-attendance"
            element={
              <DashboardLayout activeItem="Student Attendance">
                <TeacherStudentAttendance />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/correction-requests"
            element={
              <DashboardLayout activeItem="Correction Requests">
                <TeacherCorrectionRequests />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/reports"
            element={
              <DashboardLayout activeItem="Reports">
                <TeacherReports />
              </DashboardLayout>
            }
          />

          <Route
            path="/teacher/profile"
            element={
              <DashboardLayout activeItem="Profile">
                <TeacherProfile />
              </DashboardLayout>
            }
          />

        </Route>

        {/* =================================================
            STUDENT
        ================================================= */}

        <Route element={<ProtectedRoute allowedRoles={["student"]} />}>

          <Route
            path="/student/dashboard"
            element={
              <DashboardLayout activeItem="Dashboard">
                <StudentDashboard />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/subjects"
            element={
              <DashboardLayout activeItem="My Subjects">
                <StudentSubjects />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/timetable"
            element={
              <DashboardLayout activeItem="My Timetable">
                <StudentTimetable />
              </DashboardLayout>
            }
          />

          {/* STUDENT QR SCANNER - KEEP THIS */}

          <Route
            path="/student/scan-qr"
            element={
              <DashboardLayout activeItem="Scan QR">
                <StudentScanQR />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/attendance"
            element={
              <DashboardLayout activeItem="My Attendance">
                <StudentAttendance />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/attendance-history"
            element={
              <DashboardLayout activeItem="Attendance History">
                <StudentAttendanceHistory />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/shortage"
            element={
              <DashboardLayout activeItem="Shortage">
                <StudentShortage />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/correction-request"
            element={
              <DashboardLayout activeItem="Correction Request">
                <StudentCorrectionRequest />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/notifications"
            element={
              <DashboardLayout activeItem="Notifications">
                <StudentNotifications />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/profile"
            element={
              <DashboardLayout activeItem="Profile">
                <StudentProfile />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/subject-registration"
            element={
              <DashboardLayout activeItem="Subject Registration">
                <SubjectRegistration />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/leave-management"
            element={
              <DashboardLayout activeItem="Leave Management">
                <LeaveManagement />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/examinations"
            element={
              <DashboardLayout activeItem="Examinations">
                <ExaminationManagement />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/digital-id"
            element={
              <DashboardLayout activeItem="Digital ID Card">
                <DigitalIDCard />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/academic-calendar"
            element={
              <DashboardLayout activeItem="Academic Calendar">
                <AcademicCalendar />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/assignments"
            element={
              <DashboardLayout activeItem="Assignments">
                <AssignmentManagement />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/fees"
            element={
              <DashboardLayout activeItem="Fee Management">
                <FeeManagement />
              </DashboardLayout>
            }
          />

          <Route
            path="/student/feedback-support"
            element={
              <DashboardLayout activeItem="Feedback & Support">
                <FeedbackSupport />
              </DashboardLayout>
            }
          />

        </Route>

        {/* =================================================
            DEFAULT
        ================================================= */}

        <Route
          path="/"
          element={<Navigate to="/login" replace />}
        />

        {/* =================================================
            INVALID ROUTES
        ================================================= */}

        <Route
          path="*"
          element={<Navigate to="/login" replace />}
        />

      </Routes>
    </BrowserRouter>
  );
}

export default App;