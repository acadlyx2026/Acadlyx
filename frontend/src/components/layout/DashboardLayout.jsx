import { useEffect, useState } from "react";

import Sidebar from "./Sidebar";
import Navbar from "./Navbar";

function DashboardLayout({
  children,
  activeItem = "Dashboard",
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  const openSidebar = () => {
    setSidebarOpen(true);
  };

  // Close mobile sidebar when Escape is pressed.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        closeSidebar();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="app-container acadlyx-app">

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="sidebar-overlay show"
          onClick={closeSidebar}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              closeSidebar();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Close navigation sidebar"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`sidebar ${sidebarOpen ? "open" : ""}`}
        aria-label="Main navigation"
      >
        <Sidebar
          activeItem={activeItem}
          onItemClick={closeSidebar}
        />
      </aside>

      {/* Main Application */}
      <div className="main-container">

        {/* Navbar */}
        <Navbar onMenuClick={openSidebar} />

        {/* Page Content */}
        <main className="main-content">
          <div className="dashboard-page-wrapper">
            {children}
          </div>
        </main>

      </div>

    </div>
  );
}

export default DashboardLayout;