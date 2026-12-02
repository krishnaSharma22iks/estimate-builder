import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../contexts/useAuth";
import "./Dashboard.css";

export default function Dashboard({ backendMessage }) {
  const { user } = useAuth();
  const [quotations, setQuotations] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // ========================================
  // LOAD DASHBOARD DATA
  // ========================================

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        const [quotationResponse, productResponse] = await Promise.all([
          api.get("/quotations"),
          api.get("/products"),
        ]);

        setQuotations(
          quotationResponse.data?.quotations ||
          quotationResponse.data ||
          []
        );

        setProducts(
          productResponse.data?.products ||
          productResponse.data ||
          []
        );
      } catch (error) {
        console.error("Dashboard data loading failed:", error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  // ========================================
  // CALCULATIONS
  // ========================================

  const totalQuotations = quotations.length;
  const totalProducts = products.length;

  const totalValue = quotations.reduce(
    (total, quotation) => total + Number(quotation.grandTotal || 0),
    0
  );

  const recentQuotations = [...quotations]
    .sort(
      (a, b) =>
        new Date(b.createdAt || b.date) -
        new Date(a.createdAt || a.date)
    )
    .slice(0, 5);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(amount || 0);
  };

  const formatDate = (date) => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="dashboard-page animate-fade-in">
      {/* Intro Header */}
      <div className="dashboard-intro">
        <div className="dashboard-greeting">
          <h2>Welcome back, {user?.name || "there"} 👋</h2>
          <p>Here is what's happening with your quotation and estimation system today.</p>
        </div>

        <Link to="/create-quotation" className="dashboard-create-btn">
          <span>＋</span>
          Create Quotation
        </Link>
      </div>

      {/* Backend Status Notice */}
      {backendMessage && (
        <div className="dashboard-status">
          <span className="dashboard-status-dot" />
          <span>{backendMessage}</span>
        </div>
      )}

      {/* 4 Stat Cards */}
      <div className="dashboard-stats">
        {/* Total Quotations */}
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-icon">▤</div>
            <span className="stat-label">TOTAL QUOTATIONS</span>
          </div>
          <div className="stat-value">{loading ? "—" : totalQuotations}</div>
          <div className="stat-footer">All generated estimates</div>
        </div>

        {/* Total Products */}
        <div className="stat-card">
          <div className="stat-card-top">
            <div className="stat-icon">▦</div>
            <span className="stat-label">CATALOG PRODUCTS</span>
          </div>
          <div className="stat-value">{loading ? "—" : totalProducts}</div>
          <div className="stat-footer">Industrial machines active</div>
        </div>

        {/* Total Value */}
        <div className="stat-card stat-card-red">
          <div className="stat-card-top">
            <div className="stat-icon">₹</div>
            <span className="stat-label">TOTAL ESTIMATE VALUE</span>
          </div>
          <div className="stat-value">
            {loading ? "—" : formatCurrency(totalValue)}
          </div>
          <div className="stat-footer">Cumulative pipeline value</div>
        </div>

        {/* System Online */}
        <div className="stat-card stat-card-green">
          <div className="stat-card-top">
            <div className="stat-icon">✓</div>
            <span className="stat-label">SYSTEM HEALTH</span>
          </div>
          <div className="stat-value system-online">Online</div>
          <div className="stat-footer">Secure API operational</div>
        </div>
      </div>

      {/* Lower Section: Recent Quotations & Quick Actions */}
      <div className="dashboard-grid">
        {/* Recent Quotations Table Card */}
        <div className="dashboard-card recent-card">
          <div className="dashboard-card-header">
            <div>
              <h3>Recent Quotations</h3>
              <p>Latest estimates and customer proposals</p>
            </div>
            <Link to="/quotations">View All →</Link>
          </div>

          <div className="quotation-table-wrapper">
            {loading ? (
              <div className="empty-dashboard">Loading quotations...</div>
            ) : recentQuotations.length === 0 ? (
              <div className="empty-dashboard">
                <div className="empty-icon">▤</div>
                <strong>No quotations yet</strong>
                <span>Create your first customer quotation to see it appear here.</span>
                <Link to="/create-quotation" className="empty-create-btn">
                  Create Quotation
                </Link>
              </div>
            ) : (
              <table className="dashboard-table">
                <thead>
                  <tr>
                    <th>Quotation No.</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentQuotations.map((quotation) => (
                    <tr key={quotation.id}>
                      <td>
                        <Link
                          to={`/quotations/${quotation.id}`}
                          className="quotation-number"
                        >
                          {quotation.quotationNumber ||
                            `QTN-${String(quotation.id).padStart(4, "0")}`}
                        </Link>
                      </td>
                      <td>
                        <div className="customer-cell">
                          <div className="customer-avatar">
                            {(quotation.customer?.name || "C")
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                          <span style={{ fontWeight: 600 }}>
                            {quotation.customer?.name || "Unknown Customer"}
                          </span>
                        </div>
                      </td>
                      <td style={{ color: "var(--text-secondary)" }}>
                        {formatDate(quotation.date)}
                      </td>
                      <td className="amount-cell">
                        {formatCurrency(quotation.grandTotal)}
                      </td>
                      <td>
                        <span className="status-badge status-badge-success">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Quick Actions Card */}
        <div className="dashboard-card quick-card">
          <div className="dashboard-card-header">
            <div>
              <h3>Quick Actions</h3>
              <p>Common operational workflows</p>
            </div>
          </div>

          <div className="quick-actions">
            <Link to="/create-quotation" className="quick-action primary">
              <div className="quick-action-icon">＋</div>
              <div>
                <strong>New Quotation</strong>
                <span>Build an estimate with specs & pricing</span>
              </div>
              <b>→</b>
            </Link>

            <Link to="/quotations" className="quick-action">
              <div className="quick-action-icon">▤</div>
              <div>
                <strong>Browse Quotations</strong>
                <span>Search, edit, or download PDFs</span>
              </div>
              <b>→</b>
            </Link>

            <Link to="/product-list" className="quick-action">
              <div className="quick-action-icon">▦</div>
              <div>
                <strong>Machine Catalog</strong>
                <span>View machines, models & dimensions</span>
              </div>
              <b>→</b>
            </Link>

            <Link to="/sales-estimates" className="quick-action">
              <div className="quick-action-icon">📊</div>
              <div>
                <strong>Sales Reports</strong>
                <span>Track team estimates and export Excel</span>
              </div>
              <b>→</b>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
