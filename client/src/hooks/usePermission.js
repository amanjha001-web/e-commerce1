import { useMemo } from "react";

import useAuth from "./useAuth";
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  isAdmin,
  isVendor,
  isCustomer,
} from "../utils/permissions";

const usePermission = (portalOverride = null) => {
  const { user } = useAuth(portalOverride);

  const rawRole = user?.role || null;
  const role = rawRole === "customer" ? "user" : rawRole;

  const checkPermission = useMemo(
    () => (permission) => {
      if (!role) return false;
      return hasPermission(role, permission);
    },
    [role],
  );

  const checkAnyPermission = useMemo(
    () => (permissions) => {
      if (!role) return false;
      return hasAnyPermission(role, permissions);
    },
    [role],
  );

  const checkAllPermissions = useMemo(
    () => (permissions) => {
      if (!role) return false;
      return hasAllPermissions(role, permissions);
    },
    [role],
  );

  return {
    role: rawRole,

    hasPermission: checkPermission,
    hasAnyPermission: checkAnyPermission,
    hasAllPermissions: checkAllPermissions,

    isAdmin: isAdmin(role),
    isVendor: isVendor(role),
    isCustomer: isCustomer(role),
  };
};

export default usePermission;
