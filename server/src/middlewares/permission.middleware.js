import { ApiError } from '../utils/apiError.js';
import { DEFAULT_ROLE_PERMISSIONS } from '../constants/permissions.constant.js';
import { ROLES } from '../constants/roles.constant.js';

export const requirePermission = (...requiredPermissions) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required.'));
    }

    const normalizedRole =
      req.user.role === 'customer' ? ROLES.USER : req.user.role;

    // Super Admin has all permissions automatically
    if (normalizedRole === ROLES.SUPER_ADMIN) {
      return next();
    }

    const basePermissions = DEFAULT_ROLE_PERMISSIONS[normalizedRole] || [];
    const customRolePermissions = Array.isArray(req.user.roles)
      ? req.user.roles.flatMap((roleDoc) =>
          Array.isArray(roleDoc?.permissions) ? roleDoc.permissions : []
        )
      : [];

    const effectivePermissions = new Set([
      ...basePermissions,
      ...customRolePermissions,
    ]);

    const hasAll = requiredPermissions.every((perm) =>
      effectivePermissions.has(perm)
    );

    if (!hasAll) {
      return next(
        ApiError.forbidden(
          `Access denied. Missing required permission(s): ${requiredPermissions.join(', ')}`
        )
      );
    }

    next();
  };
};

export default requirePermission;
