import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/useAuth";
import MimiAssistant from "./MimiAssistant";
import "./AdminLayout.css";

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isSuperAdmin, signOut } = useAuth();
  const isMembersManagementRoute =
    location.pathname === "/members-management" ||
    location.pathname.startsWith("/member/") ||
    location.pathname.startsWith("/members/");
  const superAdminNavView = isMembersManagementRoute ? "members" : "estimates";

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (error) {
      console.error("Sign out failed:", error);
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const isMember = user?.role === "MEMBER";
  const isEstimator = user?.role === "ESTIMATOR";

  const getPageTitle = () => {
    if (location.pathname === "/") return isMember ? "Attendance" : "Dashboard";
    if (location.pathname === "/dashboard") return isMember ? "Attendance" : "Dashboard";

    if (location.pathname.includes("members-management")) {
      return "Members Management";
    }

    if (location.pathname.includes("/members/activity/today")) {
      return "Today’s Live Activity";
    }

    if (location.pathname.includes("/members/activity/history")) {
      return "Employee Activity History";
    }

    if (location.pathname.includes("member/attendance")) {
      return "Attendance & Clock In/Out";
    }

    if (location.pathname.includes("member/daily-reports")) {
      return "Daily Work Reports";
    }

    if (location.pathname.includes("member/visit-reports")) {
      return "Customer Visit Reports";
    }

    if (location.pathname.includes("leave-requests")) {
      return "Leave Requests";
    }

    if (location.pathname.includes("overtime-requests")) {
      return "Overtime Requests";
    }

    if (location.pathname.includes("leave-types")) {
      return "Leave Types";
    }

    if (location.pathname.includes("/expenses")) {
      return "Expense Management";
    }

    if (location.pathname.includes("expense-categories")) {
      return "Expense Categories";
    }

    if (location.pathname.includes("create-quotation")) {
      return "Create Quotation";
    }

    if (location.pathname.includes("my-assignments")) return "My Assignments";
    if (location.pathname.includes("/assignments/new")) return "Assign Client";
    if (location.pathname.includes("/assignments/") && location.pathname.endsWith("/edit")) return "Edit Assignment";
    if (location.pathname.startsWith("/assignments/")) return "Assignment Details";
    if (location.pathname === "/assignments") return "Client Assignments";

    if (location.pathname === "/clients/new") return "Add Client";
    if (location.pathname.match(/^\/clients\/[^/]+\/edit$/)) return "Edit Client";
    if (location.pathname.match(/^\/clients\/[^/]+$/)) return "Client Profile";
    if (location.pathname.startsWith("/clients")) return "Clients";

    if (location.pathname.includes("quotations")) {
      if (location.pathname.includes("/edit")) {
        return "Edit Quotation";
      }
      return "Quotations";
    }

    if (location.pathname.includes("product-list")) {
      return "Product Catalog";
    }

    if (location.pathname.includes("attach-products")) {
      return "Attach Products Master";
    }

    if (location.pathname.includes("attach-product-categories")) {
      return "Attach Product Categories";
    }

    if (location.pathname.includes("categories")) {
      return "Machine Categories";
    }

    if (location.pathname.includes("products")) {
      return "Add / Edit Machine";
    }

    if (location.pathname.includes("settings")) {
      return "Company Settings";
    }

    if (location.pathname.includes("sales-team")) {
      return "Sales Representatives";
    }

    if (location.pathname.includes("sales-estimates")) {
      return "Sales Estimates & Exports";
    }

    return "Dashboard";
  };

  let navGroups = [];

  if (isMember) {
    navGroups = [
      {
        groupLabel: "Employee Services",
        items: [
          { name: "Attendance & Punch", path: "/member/attendance", icon: "⏱" },
          { name: "Daily Work Reports", path: "/member/daily-reports", icon: "📋" },
          { name: "Customer Visit Reports", path: "/member/visit-reports", icon: "📍" },
          { name: "My Assignments", path: "/my-assignments", icon: "☑" },
          { name: "Create Expense", path: "/member/expenses/create", icon: "＋" },
          { name: "My Expenses", path: "/member/expenses/history", icon: "₹" },
          { name: "Leave Requests", path: "/member/leave-requests", icon: "◷" },
          { name: "Overtime Requests", path: "/member/overtime-requests", icon: "⏱" },
        ],
      },
    ];
  } else if (isEstimator) {
    navGroups = [
      {
        groupLabel: "Overview",
        items: [{ name: "Dashboard", path: "/dashboard", icon: "⌂" }],
      },
      {
        groupLabel: "Attendance & Reporting",
        items: [
          { name: "Attendance & Punch", path: "/member/attendance", icon: "⏱" },
          { name: "Daily Work Reports", path: "/member/daily-reports", icon: "📋" },
          { name: "Customer Visit Reports", path: "/member/visit-reports", icon: "📍" },
          { name: "My Assignments", path: "/my-assignments", icon: "☑" },
        ],
      },
      {
        groupLabel: "Expense Management",
        items: [
          { name: "Create Expense", path: "/member/expenses/create", icon: "＋" },
          { name: "My Expenses", path: "/member/expenses/history", icon: "₹" },
        ],
      },
      {
        groupLabel: "Leave & Overtime",
        items: [
          { name: "Leave Requests", path: "/member/leave-requests", icon: "◷" },
          { name: "Overtime Requests", path: "/member/overtime-requests", icon: "⏱" },
        ],
      },
      {
        groupLabel: "Estimates & Proposals",
        items: [
          { name: "Clients", path: "/clients", icon: "♙" },
          { name: "Add Client", path: "/clients/new", icon: "＋" },
          { name: "Create Quotation", path: "/create-quotation", icon: "＋" },
          { name: "Quotations", path: "/quotations", icon: "▤" },
          { name: "Sales Estimates", path: "/sales-estimates", icon: "📊" },
          { name: "Product List", path: "/product-list", icon: "▦" },
          { name: "Attach Products", path: "/attach-products", icon: "＋" },
        ],
      },
    ];
  } else {
    // Super Admin
    const estimatesAndSalesGroups = [
      {
        groupLabel: "Administration",
        items: [
          { name: "Dashboard", path: "/dashboard", icon: "⌂" },
          { name: "Settings", path: "/settings", icon: "⚙" },
        ],
      },
      {
        groupLabel: "Estimates & Proposals",
        items: [
          { name: "Clients", path: "/clients", icon: "♙" },
          { name: "Add Client", path: "/clients/new", icon: "＋" },
          { name: "Client Assignments", path: "/assignments", icon: "☷" },
          { name: "Create Quotation", path: "/create-quotation", icon: "＋" },
          { name: "Quotations", path: "/quotations", icon: "▤" },
          { name: "Sales Estimates", path: "/sales-estimates", icon: "📊" },
        ],
      },
      {
        groupLabel: "Catalog & Sales Team",
        items: [
          { name: "New Machine Form", path: "/products", icon: "＋" },
          { name: "Product List", path: "/product-list", icon: "▦" },
          { name: "Attach Products Master", path: "/attach-products", icon: "＋" },
          { name: "Attach Product Categories", path: "/attach-product-categories", icon: "◫" },
          { name: "Categories", path: "/categories", icon: "◫" },
          { name: "Sales Team", path: "/sales-team", icon: "♙" },
        ],
      },
    ];

    const membersManagementGroups = [
      {
        groupLabel: "Members Management",
        items: [
          { name: "Members Management", path: "/members-management", icon: "👥" },
        ],
      },
      {
        groupLabel: "Employee Activity",
        items: [
          { name: "Today’s Live Activity", path: "/members/activity/today", icon: "◉" },
          { name: "Employee Activity History", path: "/members/activity/history", icon: "▤" },
        ],
      },
      {
        groupLabel: "Employee Activity & Portal",
        items: [
          { name: "Expenses", path: "/members/expenses", icon: "₹" },
          { name: "Expense Categories", path: "/members/expense-categories", icon: "◫" },
          { name: "Leave Requests", path: "/members/leave-requests", icon: "◷" },
          { name: "Overtime Requests", path: "/members/overtime-requests", icon: "⏱" },
          { name: "Leave Types", path: "/members/leave-types", icon: "◫" },
        ],
      },
    ];

    navGroups =
      superAdminNavView === "members"
        ? membersManagementGroups
        : estimatesAndSalesGroups;
  }

  const roleClass = isSuperAdmin ? "admin" : isMember ? "member" : "estimator";
  const roleDisplay = isSuperAdmin
    ? "Super Admin"
    : isMember
    ? user?.designation || "Member"
    : "Estimator";

  return (
    <div className="app-shell">
      {/* Mobile Drawer Overlay */}
      <div
        className={`mobile-drawer-overlay ${sidebarOpen ? "visible" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar Navigation */}
      <aside className={`app-sidebar ${sidebarOpen ? "drawer-open" : ""}`}>
        {/* Brand Header */}
        <div className="sidebar-header">
          <div className="brand-badge">N</div>
          <div className="brand-details">
            <span className="brand-title">Nijiko</span>
            <span className="brand-tagline">Estimate Builder</span>
          </div>
        </div>

        {/* Scrollable Nav Area */}
        <div className="sidebar-nav-container">
          {isSuperAdmin && (
            <div className="sidebar-view-toggle" role="group" aria-label="Super Admin navigation">
              <button
                type="button"
                className={`sidebar-view-toggle-option ${superAdminNavView === "estimates" ? "active" : ""}`}
                aria-pressed={superAdminNavView === "estimates"}
                onClick={() => navigate("/dashboard")}
              >
                Estimates &amp; Sales
              </button>
              <button
                type="button"
                className={`sidebar-view-toggle-option ${superAdminNavView === "members" ? "active" : ""}`}
                aria-pressed={superAdminNavView === "members"}
                onClick={() => navigate("/members-management")}
              >
                Members Management
              </button>
            </div>
          )}
          {navGroups.map((group, groupIdx) => (
            <div key={groupIdx} className="sidebar-group">
              <div className="sidebar-group-label">{group.groupLabel}</div>
              <nav className="sidebar-nav-links">
                {group.items.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span>{item.name}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
          ))}
        </div>

        {/* Sidebar Footer User Card */}
        <div className="sidebar-footer">
          <div className="user-profile-widget">
            <div className="user-profile-left">
              <div className="user-avatar-circle">
                {user?.name?.charAt(0)?.toUpperCase() || "U"}
              </div>
              <div className="user-meta">
                <span className="user-meta-name" title={user?.name}>
                  {user?.name || "User"}
                </span>
                <span className="user-meta-role" title={roleDisplay}>
                  {roleDisplay}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn-signout-icon"
              title="Sign Out"
              onClick={handleSignOut}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <main className="app-main">
        {/* Top Header Bar */}
        <header className="app-topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-toggle-btn"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle menu"
            >
              ☰
            </button>
            <div className="topbar-heading">
              <h1>{getPageTitle()}</h1>
            </div>
          </div>

          <div className="topbar-right">
            <div className="system-status-indicator">
              <span className="status-pulse-dot" />
              <span>System Online</span>
            </div>

            <span className={`role-badge-pill ${roleClass}`}>
              {roleDisplay}
            </span>
          </div>
        </header>

        {/* Page Viewport */}
        <section className="app-content-viewport animate-fade-in">
          <Outlet />
        </section>
      </main>

      {isSuperAdmin && <MimiAssistant />}
    </div>
  );
}
