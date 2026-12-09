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
import ClientList from "./pages/ClientList";
import ClientForm from "./pages/ClientForm";
import ClientProfile from "./pages/ClientProfile";
import ClientAssignments from "./pages/ClientAssignments";
import ClientAssignmentForm from "./pages/ClientAssignmentForm";
import ClientAssignmentDetails from "./pages/ClientAssignmentDetails";
import ViewQuotation from "./pages/ViewQuotation";
import EditQuotation from "./pages/EditQuotation";
import Settings from "./pages/Settings";
import SalesTeam from "./pages/SalesTeam";
import SalesEstimates from "./pages/SalesEstimates";
import MembersManagement from "./pages/MembersManagement";
import MemberAttendance from "./pages/MemberAttendance";
import MemberDailyReports from "./pages/MemberDailyReports";
import MemberVisitReports from "./pages/MemberVisitReports";
import SuperAdminActivityToday from "./pages/SuperAdminActivityToday";
import EmployeeActivityHistory from "./pages/EmployeeActivityHistory";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import EmployeeExpenses from "./pages/EmployeeExpenses";
import AdminExpenses from "./pages/AdminExpenses";
import ExpenseCategories from "./pages/ExpenseCategories";
import EmployeeLeaveOvertime from "./pages/EmployeeLeaveOvertime";
import AdminLeaveOvertime from "./pages/AdminLeaveOvertime";
import LeaveTypes from "./pages/LeaveTypes";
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

function RequireMemberOrEstimator({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ padding: 32 }}>Checking your session...</div>;
  return user?.role === "MEMBER" || user?.role === "ESTIMATOR"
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
          <Route
            path="/members/activity/today"
            element={<RequireSuperAdmin><SuperAdminActivityToday /></RequireSuperAdmin>}
          />
          <Route
            path="/members/activity/history"
            element={<RequireSuperAdmin><EmployeeActivityHistory /></RequireSuperAdmin>}
          />

          {/* ==================================
              MEMBER EMPLOYEE PORTAL
          ================================== */}

          <Route
            path="/member/attendance"
            element={<RequireMemberOrEstimator><MemberAttendance /></RequireMemberOrEstimator>}
          />

          <Route
            path="/member/daily-reports"
            element={<RequireMemberOrEstimator><MemberDailyReports /></RequireMemberOrEstimator>}
          />

          <Route
            path="/member/visit-reports"
            element={<RequireMemberOrEstimator><MemberVisitReports /></RequireMemberOrEstimator>}
          />

          <Route path="/member/expenses" element={<EmployeeExpenses />} />
          <Route path="/member/expenses/create" element={<EmployeeExpenses />} />
          <Route path="/member/expenses/history" element={<EmployeeExpenses />} />
          <Route path="/member/expenses/:id" element={<EmployeeExpenses />} />

          <Route path="/member/leave-requests" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="leave" /></RequireMemberOrEstimator>} />
          <Route path="/member/leave-requests/new" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="leave" /></RequireMemberOrEstimator>} />
          <Route path="/member/leave-requests/:id" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="leave" /></RequireMemberOrEstimator>} />
          <Route path="/member/overtime-requests" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="overtime" /></RequireMemberOrEstimator>} />
          <Route path="/member/overtime-requests/new" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="overtime" /></RequireMemberOrEstimator>} />
          <Route path="/member/overtime-requests/:id" element={<RequireMemberOrEstimator><EmployeeLeaveOvertime kind="overtime" /></RequireMemberOrEstimator>} />

          <Route
            path="/members/expenses"
            element={<RequireSuperAdmin><AdminExpenses /></RequireSuperAdmin>}
          />
          <Route
            path="/members/expenses/:id"
            element={<RequireSuperAdmin><AdminExpenses /></RequireSuperAdmin>}
          />
          <Route
            path="/members/expense-categories"
            element={<RequireSuperAdmin><ExpenseCategories /></RequireSuperAdmin>}
          />
          <Route path="/members/leave-requests" element={<RequireSuperAdmin><AdminLeaveOvertime kind="leave" /></RequireSuperAdmin>} />
          <Route path="/members/leave-requests/:id" element={<RequireSuperAdmin><AdminLeaveOvertime kind="leave" /></RequireSuperAdmin>} />
          <Route path="/members/overtime-requests" element={<RequireSuperAdmin><AdminLeaveOvertime kind="overtime" /></RequireSuperAdmin>} />
          <Route path="/members/overtime-requests/:id" element={<RequireSuperAdmin><AdminLeaveOvertime kind="overtime" /></RequireSuperAdmin>} />
          <Route path="/members/leave-types" element={<RequireSuperAdmin><LeaveTypes /></RequireSuperAdmin>} />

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

          <Route
            path="/clients"
            element={
              <RequireEstimatorOrAdmin>
                <ClientList />
              </RequireEstimatorOrAdmin>
            }
          />
          <Route
            path="/assignments"
            element={<RequireSuperAdmin><ClientAssignments isAdmin /></RequireSuperAdmin>}
          />
          <Route
            path="/assignments/new"
            element={<RequireSuperAdmin><ClientAssignmentForm /></RequireSuperAdmin>}
          />
          <Route
            path="/assignments/:id/edit"
            element={<RequireSuperAdmin><ClientAssignmentForm /></RequireSuperAdmin>}
          />
          <Route
            path="/assignments/:id"
            element={<RequireSuperAdmin><ClientAssignmentDetails /></RequireSuperAdmin>}
          />
          <Route
            path="/my-assignments"
            element={<RequireMemberOrEstimator><ClientAssignments /></RequireMemberOrEstimator>}
          />
          <Route
            path="/my-assignments/:id"
            element={<RequireMemberOrEstimator><ClientAssignmentDetails /></RequireMemberOrEstimator>}
          />
          <Route
            path="/clients/new"
            element={
              <RequireEstimatorOrAdmin>
                <ClientForm />
              </RequireEstimatorOrAdmin>
            }
          />
          <Route
            path="/clients/:id/edit"
            element={
              <RequireEstimatorOrAdmin>
                <ClientForm />
              </RequireEstimatorOrAdmin>
            }
          />
          <Route
            path="/clients/:id"
            element={
              <RequireEstimatorOrAdmin>
                <ClientProfile />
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
