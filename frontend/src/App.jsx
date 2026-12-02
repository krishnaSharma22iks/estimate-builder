import { useEffect, useState } from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";

import api from "./services/api";

import AdminLayout from "./components/AdminLayout";

import Dashboard from "./pages/Dashboard";
import CreateQuotation from "./pages/CreateQuotation";
import Products from "./pages/Products";
import AttachProductForm from "./pages/AttachProductForm";
import AttachProductList from "./pages/AttachProductList";
import AttachProductCategories from "./pages/AttachProductCategories";
import ProductList from "./pages/ProductList";
import Category from "./pages/Category";
import QuotationList from "./pages/QuotationList";
import ViewQuotation from "./pages/ViewQuotation";
import EditQuotation from "./pages/EditQuotation";
import Settings from "./pages/Settings";
import SalesTeam from "./pages/SalesTeam";
import SalesEstimates from "./pages/SalesEstimates";
import MembersManagement from "./pages/MembersManagement";
import MemberAttendance from "./pages/MemberAttendance";
import MemberDailyReports from "./pages/MemberDailyReports";
import MemberVisitReports from "./pages/MemberVisitReports";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import { AuthProvider } from "./contexts/AuthContext.jsx";
import { useAuth } from "./contexts/useAuth";

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <div style={{ padding: 32 }}>Checking your session...</div>;
  return user ? children : <Navigate to="/login" replace state={{ from: location }} />;
}

function RequireSuperAdmin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 32 }}>Checking your session...</div>;
  return user?.role === "SUPER_ADMIN"
    ? children
    : <Navigate to="/dashboard" replace />;
}

function RequireEstimatorOrAdmin({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 32 }}>Checking your session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "MEMBER") {
    return <Navigate to="/member/attendance" replace />;
  }
  return children;
}

function DashboardRoute({ backendMessage }) {
  const { user } = useAuth();
  if (user?.role === "MEMBER") {
    return <Navigate to="/member/attendance" replace />;
  }
  return <Dashboard backendMessage={backendMessage} />;
}

function App() {
  const [message, setMessage] = useState("");

  // ========================================
  // BACKEND CONNECTION
  // ========================================

  useEffect(() => {
    api
      .get("/")
      .then((response) => {
        setMessage(response.data.message);
      })
      .catch((error) => {
        console.error(
          "Backend connection failed:",
          error
        );
      });
  }, []);

  return (
    <AuthProvider>
    <BrowserRouter>

      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />

        {/* ==================================
            ADMIN LAYOUT
        ================================== */}

        <Route element={<RequireAuth><AdminLayout /></RequireAuth>}>

          {/* ==================================
              DASHBOARD
          ================================== */}

          <Route
            path="/"
            element={<DashboardRoute backendMessage={message} />}
          />

          <Route
            path="/dashboard"
            element={<DashboardRoute backendMessage={message} />}
          />

          {/* ==================================
              MEMBERS MANAGEMENT (SUPER ADMIN ONLY)
          ================================== */}

          <Route
            path="/members-management"
            element={
              <RequireSuperAdmin>
                <MembersManagement />
              </RequireSuperAdmin>
            }
          />

          {/* ==================================
              MEMBER EMPLOYEE PORTAL
          ================================== */}

          <Route
            path="/member/attendance"
            element={<MemberAttendance />}
          />

          <Route
            path="/member/daily-reports"
            element={<MemberDailyReports />}
          />

          <Route
            path="/member/visit-reports"
            element={<MemberVisitReports />}
          />

          {/* ==================================
              CREATE QUOTATION
          ================================== */}

          <Route
            path="/create-quotation"
            element={
              <RequireEstimatorOrAdmin>
                <CreateQuotation />
              </RequireEstimatorOrAdmin>
            }
          />

          {/* ==================================
              QUOTATIONS
          ================================== */}

          <Route
            path="/quotations"
            element={
              <RequireEstimatorOrAdmin>
                <QuotationList />
              </RequireEstimatorOrAdmin>
            }
          />

          {/* ==================================
              VIEW QUOTATION
          ================================== */}

          <Route
            path="/quotations/:id"
            element={
              <RequireEstimatorOrAdmin>
                <ViewQuotation />
              </RequireEstimatorOrAdmin>
            }
          />

          {/* ==================================
              EDIT QUOTATION
          ================================== */}

          <Route
            path="/quotations/:id/edit"
            element={
              <RequireEstimatorOrAdmin>
                <EditQuotation />
              </RequireEstimatorOrAdmin>
            }
          />

          {/* ==================================
              PRODUCT FORM
          ================================== */}

          <Route
            path="/products"
            element={<RequireSuperAdmin><Products /></RequireSuperAdmin>}
          />

          {/* ==================================
              PRODUCT LIST
          ================================== */}

          <Route
            path="/product-list"
            element={
              <RequireEstimatorOrAdmin>
                <ProductList />
              </RequireEstimatorOrAdmin>
            }
          />

          <Route
            path="/attach-products"
            element={
              <RequireEstimatorOrAdmin>
                <AttachProductList />
              </RequireEstimatorOrAdmin>
            }
          />

          <Route
            path="/attach-products/new"
            element={
              <RequireSuperAdmin>
                <AttachProductForm />
              </RequireSuperAdmin>
            }
          />

          <Route
            path="/attach-products/:productId/edit"
            element={
              <RequireSuperAdmin>
                <AttachProductForm />
              </RequireSuperAdmin>
            }
          />

          <Route
            path="/attach-products/:productId/duplicate"
            element={
              <RequireSuperAdmin>
                <AttachProductForm />
              </RequireSuperAdmin>
            }
          />

          {/* ==================================
              CATEGORIES
          ================================== */}

          <Route
            path="/categories"
            element={
              <RequireEstimatorOrAdmin>
                <Category />
              </RequireEstimatorOrAdmin>
            }
          />

          <Route
            path="/attach-product-categories"
            element={
              <RequireSuperAdmin>
                <AttachProductCategories />
              </RequireSuperAdmin>
            }
          />

          <Route
            path="/sales-team"
            element={
              <RequireEstimatorOrAdmin>
                <SalesTeam />
              </RequireEstimatorOrAdmin>
            }
          />

          <Route
            path="/sales-estimates"
            element={
              <RequireEstimatorOrAdmin>
                <SalesEstimates />
              </RequireEstimatorOrAdmin>
            }
          />

          <Route
            path="/sales-estimates/:salespersonId"
            element={
              <RequireEstimatorOrAdmin>
                <SalesEstimates />
              </RequireEstimatorOrAdmin>
            }
          />

          {/* ==================================
              SETTINGS
          ================================== */}

          <Route
            path="/settings"
            element={<RequireSuperAdmin><Settings /></RequireSuperAdmin>}
          />

        </Route>

        {/* ==================================
            UNKNOWN URL
        ================================== */}

        <Route
          path="*"
          element={
            <Navigate
              to="/dashboard"
              replace
            />
          }
        />

      </Routes>

    </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
