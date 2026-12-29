import { useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  Building2,
} from "lucide-react";

import api from "../../services/api";

function Classrooms() {
  const [classrooms, setClassrooms] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // ============================================================
  // FETCH CLASSROOMS
  // ============================================================

  const fetchClassrooms = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get(
        "/admin/classrooms"
      );

      const data = response.data;

      setClassrooms(
        data.classrooms ||
          data.data ||
          []
      );
    } catch (err) {
      console.error(
        "Failed to load classrooms:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to load classrooms."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // ============================================================
  // INITIAL LOAD
  // ============================================================

  useEffect(() => {
    fetchClassrooms();
  }, []);

  // ============================================================
  // FILTER CLASSROOMS
  // ============================================================

  const filteredClassrooms = useMemo(() => {
    const query =
      search.trim().toLowerCase();

    return classrooms.filter(
      (classroom) => {
        const matchesSearch =
          !query ||
          [
            classroom.roomNumber,
            classroom.name,
            classroom.building,
            classroom.classroomId,
            classroom.type,
          ]
            .filter(Boolean)
            .some((value) =>
              String(value)
                .toLowerCase()
                .includes(query)
            );

        const matchesType =
          !typeFilter ||
          String(classroom.type || "")
            .toLowerCase() ===
            typeFilter.toLowerCase();

        const status = String(
          classroom.status || "active"
        ).toLowerCase();

        const matchesStatus =
          statusFilter === "all" ||
          status === statusFilter;

        return (
          matchesSearch &&
          matchesType &&
          matchesStatus
        );
      }
    );
  }, [
    classrooms,
    search,
    typeFilter,
    statusFilter,
  ]);

  // ============================================================
  // STATISTICS
  // ============================================================

  const activeCount = classrooms.filter(
    (classroom) =>
      String(
        classroom.status || "active"
      ).toLowerCase() === "active"
  ).length;

  const inactiveCount =
    classrooms.length - activeCount;

  // ============================================================
  // FORMAT ROOM TYPE
  // ============================================================

  const formatType = (type) => {
    if (!type) return "—";

    return String(type)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) =>
        char.toUpperCase()
      );
  };

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="management-page">

      {/* ======================================================
          HEADER
      ======================================================= */}

      <div className="page-header">
        <div>
          <h1>Classrooms</h1>

          <p>
            View classrooms and learning spaces
            available in the portal.
          </p>
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={() =>
            fetchClassrooms(true)
          }
          disabled={refreshing}
        >
          <RefreshCw
            size={17}
            className={
              refreshing ? "spin" : ""
            }
          />

          {refreshing
            ? "Refreshing..."
            : "Refresh"}
        </button>
      </div>

      {/* ======================================================
          STATISTICS
      ======================================================= */}

      <div className="stats-grid">

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Total Classrooms</span>
              <h2>{classrooms.length}</h2>
            </div>

            <div className="stat-icon">
              <Building2 size={21} />
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Active</span>
              <h2>{activeCount}</h2>
            </div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-card-top">
            <div>
              <span>Inactive</span>
              <h2>{inactiveCount}</h2>
            </div>
          </div>
        </div>

      </div>

      {/* ======================================================
          FILTERS
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="teachers-filters">

          <div className="search-box">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search room number, name or building..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />
          </div>

          <select
            value={typeFilter}
            onChange={(event) =>
              setTypeFilter(
                event.target.value
              )
            }
          >
            <option value="">
              All Types
            </option>

            <option value="classroom">
              Classroom
            </option>

            <option value="laboratory">
              Laboratory
            </option>

            <option value="seminar_hall">
              Seminar Hall
            </option>

            <option value="lecture_hall">
              Lecture Hall
            </option>
          </select>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value
              )
            }
          >
            <option value="all">
              All Status
            </option>

            <option value="active">
              Active
            </option>

            <option value="inactive">
              Inactive
            </option>
          </select>

        </div>

      </section>

      {/* ======================================================
          ERROR
      ======================================================= */}

      {error && (
        <div className="page-error">
          {error}
        </div>
      )}

      {/* ======================================================
          CLASSROOM TABLE
      ======================================================= */}

      <section className="dashboard-panel">

        <div className="panel-header">
          <div>
            <h3>Classroom List</h3>

            <p>
              {filteredClassrooms.length} classroom
              {filteredClassrooms.length !== 1
                ? "s"
                : ""}{" "}
              found.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="table-loading">
            Loading classrooms...
          </div>
        ) : filteredClassrooms.length ===
          0 ? (
          <div className="empty-dashboard-state">
            <Building2 size={35} />

            <h4>No classrooms found</h4>

            <p>
              Classrooms created by Super Admin
              will appear here.
            </p>
          </div>
        ) : (
          <div className="table-wrapper">

            <table className="data-table">

              <thead>
                <tr>
                  <th>Room No.</th>
                  <th>Room Name</th>
                  <th>Building</th>
                  <th>Floor</th>
                  <th>Capacity</th>
                  <th>Type</th>
                  <th>Facilities</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredClassrooms.map(
                  (classroom) => {
                    const status =
                      String(
                        classroom.status ||
                          "active"
                      ).toLowerCase();

                    return (
                      <tr
                        key={
                          classroom.classroomId
                        }
                      >

                        <td>
                          <strong>
                            {classroom.roomNumber ||
                              "—"}
                          </strong>
                        </td>

                        <td>
                          {classroom.name ||
                            "—"}
                        </td>

                        <td>
                          {classroom.building ||
                            "—"}
                        </td>

                        <td>
                          {classroom.floor ??
                            "—"}
                        </td>

                        <td>
                          {classroom.capacity ??
                            "—"}
                        </td>

                        <td>
                          {formatType(
                            classroom.type
                          )}
                        </td>

                        <td>
                          {classroom.facilities ||
                            "—"}
                        </td>

                        <td>
                          <span
                            className={`status-badge ${
                              status ===
                              "active"
                                ? "active"
                                : "inactive"
                            }`}
                          >
                            {status ===
                            "active"
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </td>

                      </tr>
                    );
                  }
                )}
              </tbody>

            </table>

          </div>
        )}

      </section>

    </div>
  );
}

export default Classrooms;