import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

function ProtectedRoute({ allowedRoles = [] }) {

  const {
    user,
    loading,
  } = useAuth();

  // Wait for AuthContext to restore session
  if (loading) {
    return (
      <div className="loading-page">
        Loading...
      </div>
    );
  }

  // No authenticated user
  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  // Check role
  if (
    allowedRoles.length > 0 &&
    !allowedRoles.includes(user.role)
  ) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  return <Outlet />;
}

export default ProtectedRoute;