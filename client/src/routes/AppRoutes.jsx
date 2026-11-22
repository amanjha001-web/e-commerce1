import { useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

import AuthRoutes from "./AuthRoutes";
import CustomerRoutes from "./CustomerRoutes";
import VendorRoutes from "./VendorRoutes";
import AdminRoutes from "./AdminRoutes";
import {
  clearPortalAuth,
  restorePortalSession,
  selectPortalSession,
} from "../store/slices/authSlice";
import {
  clearLegacyGlobalAuthKeys,
  getPortalFromPathname,
  subscribePortalAuthEvents,
} from "../utils/authSession";

const PortalAuthSynchronizer = () => {
  const dispatch = useDispatch();
  const location = useLocation();

  const activePortal = getPortalFromPathname(
    location.pathname,
    location.search,
  );
  const activeSession = useSelector((state) =>
    selectPortalSession(state, activePortal),
  );

  // Clean up any legacy shared localStorage tokens once on app startup
  useEffect(() => {
    clearLegacyGlobalAuthKeys();
  }, []);

  // Lazily hydrate/verify ONLY the active portal's session when visiting that portal
  useEffect(() => {
    if (!activeSession?.hydrated && !activeSession?.initializing) {
      dispatch(restorePortalSession(activePortal));
    }
  }, [
    dispatch,
    activePortal,
    activeSession?.hydrated,
    activeSession?.initializing,
  ]);

  // Synchronize logout/login events strictly within the SAME portal across browser tabs
  useEffect(() => {
    const unsubscribe = subscribePortalAuthEvents((event) => {
      if (event.type === "PORTAL_LOGOUT") {
        dispatch(clearPortalAuth(event.portal));
      } else if (
        event.type === "PORTAL_LOGIN" &&
        event.portal === activePortal
      ) {
        dispatch(restorePortalSession({ portal: event.portal, force: true }));
      }
    });

    return unsubscribe;
  }, [dispatch, activePortal]);

  return null;
};

const AppRoutes = () => {
  return (
    <BrowserRouter>
      <PortalAuthSynchronizer />
      <Routes>
        {/* Direct shortcuts to Auth */}
        <Route
          path="/register"
          element={<Navigate to="/login/register" replace />}
        />
        <Route
          path="/forgot-password"
          element={<Navigate to="/login/forgot-password" replace />}
        />
        <Route
          path="/reset-password"
          element={<Navigate to="/login/reset-password" replace />}
        />
        <Route
          path="/verify-email"
          element={<Navigate to="/login/verify-email" replace />}
        />
        <Route
          path="/verify-otp"
          element={<Navigate to="/login/verify-otp" replace />}
        />

        {/* Auth */}
        <Route path="/login/*" element={<AuthRoutes />} />
        <Route path="/auth/*" element={<AuthRoutes />} />

        {/* Vendor */}
        <Route path="/vendor/*" element={<VendorRoutes />} />

        {/* Admin */}
        <Route path="/admin/*" element={<AdminRoutes />} />

        {/* Customer */}
        <Route path="/*" element={<CustomerRoutes />} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
};

export default AppRoutes;
