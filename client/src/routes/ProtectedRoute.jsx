import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import Loader from "../components/common/Loader";
import useAuth from "../hooks/useAuth";
import {
  getPortalFromPathname,
  getPortalLoginPath,
  normalizePortal,
} from "../utils/authSession";

const normalizeRole = (role) => {
  const r = String(role || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  if (r === "user") return "customer";
  if (r === "seller") return "vendor";
  return r;
};

const resolveRoutePortal = (allowedRoles = [], pathname = "", search = "") => {
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const inferred = normalizePortal(allowedRoles[0]);
    if (inferred) return inferred;
  }
  return getPortalFromPathname(pathname, search);
};

const ProtectedRoute = ({ allowedRoles = [], children }) => {
  const location = useLocation();
  const targetPortal = resolveRoutePortal(
    allowedRoles,
    location.pathname,
    location.search,
  );

  const {
    user,
    loading,
    initializing,
    hydrated,
    isAuthenticated,
    restoreSession,
  } = useAuth(targetPortal);

  useEffect(() => {
    if (!hydrated && !initializing) {
      restoreSession(targetPortal);
    }
  }, [hydrated, initializing, restoreSession, targetPortal]);

  if ((!hydrated && !isAuthenticated) || initializing || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to={getPortalLoginPath(targetPortal)}
        replace
        state={{ from: location }}
      />
    );
  }

  const userRole = normalizeRole(user.role);
  const permittedRoles = allowedRoles.map(normalizeRole);

  if (permittedRoles.length > 0 && !permittedRoles.includes(userRole)) {
    let redirectPath = "/";

    if (["admin", "super_admin"].includes(userRole)) {
      redirectPath = "/admin";
    } else if (["vendor", "seller"].includes(userRole)) {
      redirectPath = "/vendor";
    }

    return <Navigate to={redirectPath} replace />;
  }

  if (children) {
    return children;
  }

  return <Outlet />;
};

export default ProtectedRoute;
