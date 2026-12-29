import {
  LayoutDashboard,
  Users,
  UserRound,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  ClipboardCheck,
  BarChart3,
  Bell,
  GraduationCap,
  Building2,
  School,
  Layers,
  DoorOpen,
  UserCog,
  ShieldCheck,
  FileClock,
  DatabaseBackup,
  KeyRound,
  AlertTriangle,
  ClipboardList,
  ScanLine,
  History,
  Hash,
  Send,
  UserCircle,
  LogOut,
  Settings,
  IdCard,
  Wallet,
  MessageSquare,
  ChevronDown,
  CalendarCheck,
  BriefcaseBusiness,
} from "lucide-react";

import {
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";

import { useState } from "react";

import { useAuth } from "../../hooks/useAuth";
import logo from "../../assets/logo.png";

// ======================================================
// ROLE-BASED MENU CONFIGURATION
// ======================================================

const menuConfig = {
  super_admin: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/superadmin/dashboard" },
    { label: "Admins", icon: ShieldCheck, path: "/superadmin/admins" },
    { label: "Teachers", icon: UserRound, path: "/superadmin/teachers" },
    { label: "Students", icon: Users, path: "/superadmin/students" },
    { label: "Departments", icon: Building2, path: "/superadmin/departments" },
    { label: "Courses", icon: GraduationCap, path: "/superadmin/courses" },
    { label: "Subjects", icon: BookOpen, path: "/superadmin/subjects" },
    { label: "Subject Registration", icon: BookOpenCheck, path: "/superadmin/subject-registration" },
    { label: "Academic Years", icon: CalendarDays, path: "/superadmin/academic-years" },
    { label: "Semesters", icon: Layers, path: "/superadmin/semesters" },
    { label: "Sections", icon: School, path: "/superadmin/sections" },
    { label: "Classrooms", icon: DoorOpen, path: "/superadmin/classrooms" },
    { label: "Teacher Assignments", icon: UserCog, path: "/superadmin/teacher-assignments" },
    { label: "Timetable", icon: CalendarDays, path: "/superadmin/timetable" },
    { label: "Attendance Rules", icon: ClipboardCheck, path: "/superadmin/attendance-rules" },
    { label: "Roll Number Settings", icon: Hash, path: "/superadmin/roll-number-settings" },
    { label: "Permissions", icon: KeyRound, path: "/superadmin/permissions" },
    { label: "Credential Management", icon: ShieldCheck, path: "/superadmin/credential-management" },
    { label: "Reports", icon: BarChart3, path: "/superadmin/reports" },
    { label: "Activity Logs", icon: FileClock, path: "/superadmin/activity-logs" },
    { label: "Backup & Restore", icon: DatabaseBackup, path: "/superadmin/backup-restore" },
  ],

  admin: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/admin/dashboard" },
    { label: "Students", icon: Users, path: "/admin/students" },
    { label: "Teachers", icon: UserRound, path: "/admin/teachers" },
    { label: "Departments", icon: Building2, path: "/admin/departments" },
    { label: "Subjects", icon: BookOpen, path: "/admin/subjects" },
    { label: "Subject Registration", icon: BookOpenCheck, path: "/admin/subject-registration" },
    { label: "Sections", icon: School, path: "/admin/sections" },
    { label: "Classrooms", icon: DoorOpen, path: "/admin/classrooms" },
    { label: "Teacher Assignments", icon: UserCog, path: "/admin/teacher-assignments" },
    { label: "Timetable", icon: CalendarDays, path: "/admin/timetable" },
    { label: "Attendance", icon: ClipboardCheck, path: "/admin/attendance" },
    { label: "Shortage", icon: AlertTriangle, path: "/admin/shortage" },
    { label: "Notifications", icon: Bell, path: "/admin/notifications" },
    { label: "Reports", icon: BarChart3, path: "/admin/reports" },
  ],

  teacher: [
    { label: "Dashboard", icon: LayoutDashboard, path: "/teacher/dashboard" },
    { label: "My Classes", icon: School, path: "/teacher/classes" },
    { label: "My Subjects", icon: BookOpen, path: "/teacher/subjects" },
    { label: "My Timetable", icon: CalendarDays, path: "/teacher/timetable" },
    { label: "Attendance", icon: ClipboardCheck, path: "/teacher/attendance" },
    { label: "Attendance History", icon: History, path: "/teacher/attendance-history" },
    { label: "Student Attendance", icon: Users, path: "/teacher/student-attendance" },
    { label: "Correction Requests", icon: ClipboardList, path: "/teacher/correction-requests" },
    { label: "Reports", icon: BarChart3, path: "/teacher/reports" },
    { label: "Profile", icon: UserCircle, path: "/teacher/profile" },
  ],
};

// ======================================================
// STUDENT MENU GROUPS
// ======================================================

const studentMenuGroups = [
  {
    title: "Academics",
    icon: GraduationCap,
    items: [
      { label: "My Subjects", icon: BookOpen, path: "/student/subjects" },
      { label: "Subject Registration", icon: BookOpenCheck, path: "/student/subject-registration" },
      { label: "My Timetable", icon: CalendarDays, path: "/student/timetable" },
      { label: "Assignments", icon: ClipboardList, path: "/student/assignments" },
      { label: "Examinations", icon: GraduationCap, path: "/student/examinations" },
      { label: "Academic Calendar", icon: CalendarDays, path: "/student/academic-calendar" },
    ],
  },
  {
    title: "Attendance",
    icon: CalendarCheck,
    items: [
      { label: "Scan QR", icon: ScanLine, path: "/student/scan-qr" },
      { label: "My Attendance", icon: ClipboardCheck, path: "/student/attendance" },
      { label: "Attendance History", icon: History, path: "/student/attendance-history" },
      { label: "Shortage", icon: AlertTriangle, path: "/student/shortage" },
      { label: "Correction Request", icon: Send, path: "/student/correction-request" },
      { label: "Leave Management", icon: CalendarDays, path: "/student/leave-management" },
    ],
  },
  {
    title: "Student Services",
    icon: BriefcaseBusiness,
    items: [
      { label: "Digital ID Card", icon: IdCard, path: "/student/digital-id" },
      { label: "Fee Management", icon: Wallet, path: "/student/fees" },
      { label: "Notifications", icon: Bell, path: "/student/notifications" },
      { label: "Feedback & Support", icon: MessageSquare, path: "/student/feedback-support" },
      { label: "Profile", icon: UserCircle, path: "/student/profile" },
    ],
  },
];

// ======================================================
// SIDEBAR COMPONENT
// ======================================================

function Sidebar({
  activeItem = "Dashboard",
  onItemClick,
}) {
  const { user, logout } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const role = user?.role;
  const menuItems = menuConfig[role] || [];

  const isStudent = role === "student";

  // ====================================================
  // STUDENT GROUP AUTO-OPEN
  // ====================================================

  const activeGroup = studentMenuGroups.find((group) =>
    group.items.some(
      (item) => location.pathname === item.path
    )
  )?.title;

  const [groupOverride, setGroupOverride] = useState(null);

  const openGroup =
    groupOverride?.pathname === location.pathname
      ? groupOverride.value
      : activeGroup;

  // ====================================================
  // LOGOUT
  // ====================================================

  const handleLogout = () => {
    logout();

    if (onItemClick) {
      onItemClick();
    }

    navigate("/login", {
      replace: true,
    });
  };

  // ====================================================
  // NAVIGATION HANDLER
  // ====================================================

  const handleNavigation = () => {
    if (onItemClick) {
      onItemClick();
    }
  };

  // ====================================================
  // STUDENT NAVIGATION
  // ====================================================

  const renderStudentMenu = () => (
    <>
      <p className="sidebar-section-title">
        OVERVIEW
      </p>

      <NavLink
        to="/student/dashboard"
        end
        onClick={handleNavigation}
        className={({ isActive }) =>
          `sidebar-link ${
            isActive || activeItem === "Dashboard"
              ? "active"
              : ""
          }`
        }
      >
        <LayoutDashboard size={18} />
        <span>Dashboard</span>
      </NavLink>

      {studentMenuGroups.map((group) => {
        const GroupIcon = group.icon;

        const isOpen = openGroup === group.title;

        const groupIsActive = group.items.some(
          (item) => location.pathname === item.path
        );

        return (
          <div
            className={`sidebar-group ${
              groupIsActive ? "sidebar-group-active" : ""
            }`}
            key={group.title}
          >
            <button
              type="button"
              className={`sidebar-group-toggle ${
                isOpen ? "open" : ""
              } ${groupIsActive ? "active" : ""}`}
              onClick={() =>
                setGroupOverride({
                  pathname: location.pathname,
                  value: isOpen ? null : group.title,
                })
              }
              aria-expanded={isOpen}
            >
              <GroupIcon size={18} />

              <span>{group.title}</span>

              <ChevronDown
                size={16}
                className={`sidebar-group-chevron ${
                  isOpen ? "rotate" : ""
                }`}
              />
            </button>

            <div
              className={`sidebar-group-content ${
                isOpen ? "expanded" : ""
              }`}
            >
              <div className="sidebar-group-items">
                {group.items.map((item) => {
                  const ItemIcon = item.icon;

                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      onClick={handleNavigation}
                      className={({ isActive }) =>
                        `sidebar-link sidebar-sub-link ${
                          isActive ||
                          activeItem === item.label
                            ? "active"
                            : ""
                        }`
                      }
                    >
                      <ItemIcon size={16} />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })}
    </>
  );

  // ====================================================
  // COMPONENT
  // ====================================================

  return (
    <div className="sidebar-inner">

      {/* BRAND */}

      <div className="sidebar-header">
        <div className="sidebar-logo-mark">
          <img
            src={logo}
            alt="Acadlyx Logo"
          />
        </div>

        <div className="sidebar-logo-content">
          <h2>Acadlyx</h2>
          <span>Attendance Portal</span>
        </div>
      </div>

      {/* USER INFORMATION */}

      <div className="sidebar-user">
        <div className="user-avatar">
          {user?.name
            ? user.name.charAt(0).toUpperCase()
            : "U"}
        </div>

        <div className="sidebar-user-info">
          <strong>
            {user?.name || "User"}
          </strong>

          <span>
            {role === "super_admin"
              ? "Super Admin"
              : role
                ? role.charAt(0).toUpperCase() +
                  role.slice(1)
                : "User"}
          </span>
        </div>
      </div>

      {/* NAVIGATION */}

      <nav
        className="sidebar-menu"
        aria-label="Main navigation"
      >
        {isStudent ? (
          renderStudentMenu()
        ) : (
          <>
            <p className="sidebar-section-title">
              MENU
            </p>

            {menuItems.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end
                  onClick={handleNavigation}
                  className={({ isActive }) =>
                    `sidebar-link ${
                      isActive ||
                      activeItem === item.label
                        ? "active"
                        : ""
                    }`
                  }
                >
                  <Icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </>
        )}
      </nav>

      {/* BOTTOM ACTIONS */}

      <div className="sidebar-bottom">

        {/* SETTINGS */}

        <button
          type="button"
          className="sidebar-link"
          onClick={() => {
            if (role === "teacher") {
              navigate("/teacher/profile");
            } else if (role === "student") {
              navigate("/student/profile");
            } else {
              return;
            }

            handleNavigation();
          }}
        >
          <Settings size={18} />
          <span>Settings</span>
        </button>

        {/* LOGOUT */}

        <button
          type="button"
          className="sidebar-link logout"
          onClick={handleLogout}
        >
          <LogOut size={18} />
          <span>Logout</span>
        </button>

      </div>
    </div>
  );
}

export default Sidebar;