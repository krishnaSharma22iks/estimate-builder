import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import "./QuotationList.css";

export default function QuotationList() {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  // ========================================
  // FETCH QUOTATIONS
  // ========================================

  useEffect(() => {
    const fetchQuotations = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${API_BASE_URL}/quotations`);

        if (!response.ok) {
          throw new Error("Failed to fetch quotations");
        }

        const data = await response.json();
        setQuotations(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Quotation fetch error:", err);
        setError("Unable to load quotations.");
      } finally {
        setLoading(false);
      }
    };

    fetchQuotations();
  }, []);

  // ========================================
  // FILTERED QUOTATIONS
  // ========================================

  const filteredQuotations = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return quotations;

    return quotations.filter((q) => {
      const qNum = String(q.quotationNumber || "").toLowerCase();
      const cName = String(q.customer?.name || "").toLowerCase();
      const cComp = String(q.customer?.company || "").toLowerCase();
      const cPhone = String(q.customer?.phone || "").toLowerCase();
      return (
        qNum.includes(query) ||
        cName.includes(query) ||
        cComp.includes(query) ||
        cPhone.includes(query)
      );
    });
  }, [quotations, search]);

  // ========================================
  // FORMAT CURRENCY
  // ========================================

  const formatCurrency = (amount) => {
    return `₹ ${Number(amount || 0).toLocaleString("en-IN")}`;
  };

  // ========================================
  // FORMAT DATE
  // ========================================

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div className="quotation-page">
        <div className="quotation-header">
          <div>
            <h1>Quotations</h1>
            <p>Manage and view all quotations</p>
          </div>
        </div>

        <div className="quotation-card">
          <div className="quotation-loading">
            <div className="loading-spinner"></div>
            <p>Loading quotations...</p>
          </div>
        </div>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (error) {
    return (
      <div className="quotation-page">
        <div className="quotation-header">
          <div>
            <h1>Quotations</h1>
            <p>Manage and view all quotations</p>
          </div>
        </div>

        <div className="quotation-card">
          <div className="quotation-error">
            <div className="error-icon">!</div>
            <h3>Unable to load quotations</h3>
            <p>{error}</p>
            <button
              onClick={() => window.location.reload()}
              className="retry-btn"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ========================================
  // PAGE
  // ========================================

  const totalValue = quotations.reduce(
    (total, q) => total + Number(q.grandTotal || 0),
    0
  );

  return (
    <div className="quotation-page animate-fade-in">
      {/* Header */}
      <div className="quotation-header">
        <div>
          <h1>Quotations</h1>
          <p>Create, manage and track your customer estimates and commercial proposals</p>
        </div>

        <Link to="/create-quotation" className="create-btn">
          <span>＋</span>
          Create Quotation
        </Link>
      </div>

      {/* Stats Cards */}
      <div className="quotation-stats">
        <div className="stat-card">
          <div className="stat-icon">Q</div>
          <div>
            <span>Total Estimates</span>
            <strong>{quotations.length}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon">₹</div>
          <div>
            <span>Cumulative Value</span>
            <strong>{formatCurrency(totalValue)}</strong>
          </div>
        </div>
      </div>

      {/* Table Card */}
      <div className="quotation-card">
        <div className="table-header">
          <div>
            <h2>Quotation Records</h2>
            <p>
              Showing {filteredQuotations.length} of {quotations.length} estimate
              {quotations.length !== 1 ? "s" : ""}
            </p>
          </div>

          <input
            type="search"
            className="table-search-input"
            placeholder="Search by quote #, client, company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredQuotations.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">Q</div>
            <h3>No quotations found</h3>
            <p>
              {search
                ? "No estimates match your search criteria."
                : "You haven't created any quotations yet."}
            </p>
            {!search && (
              <Link to="/create-quotation" className="empty-create-btn">
                Create Your First Quotation
              </Link>
            )}
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Quotation</th>
                  <th>Customer</th>
                  <th>Company</th>
                  <th>Date</th>
                  <th>Amount</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuotations.map((quotation) => (
                  <tr key={quotation.id}>
                    {/* QUOTATION */}
                    <td>
                      <div className="quotation-number">
                        <span className="quotation-badge">Q</span>
                        <div>
                          <strong>
                            {quotation.quotationNumber || `QTN-${String(quotation.id).padStart(4, "0")}`}
                          </strong>
                          <small>ID #{quotation.id}</small>
                        </div>
                      </div>
                    </td>

                    {/* CUSTOMER */}
                    <td>
                      <div className="customer-info">
                        <div className="customer-avatar">
                          {quotation.customer?.name?.charAt(0)?.toUpperCase() || "C"}
                        </div>
                        <div>
                          <strong>{quotation.customer?.name || "-"}</strong>
                          <small>{quotation.customer?.phone || ""}</small>
                        </div>
                      </div>
                    </td>

                    {/* COMPANY */}
                    <td>
                      <span className="company-name">
                        {quotation.customer?.company || "-"}
                      </span>
                    </td>

                    {/* DATE */}
                    <td>
                      <span className="date-text">
                        {formatDate(quotation.date)}
                      </span>
                    </td>

                    {/* TOTAL */}
                    <td>
                      <strong className="amount">
                        {formatCurrency(quotation.grandTotal)}
                      </strong>
                    </td>

                    {/* ACTIONS */}
                    <td>
                      <div className="action-buttons" style={{ justifyContent: "flex-end" }}>
                        <Link
                          to={`/quotations/${quotation.id}`}
                          className="action-btn view-btn"
                          title="View quotation"
                        >
                          👁 View
                        </Link>

                        {quotation.canEdit && (
                          <Link
                            to={`/quotations/${quotation.id}/edit`}
                            className="action-btn edit-btn"
                            title="Edit quotation (within 12h)"
                          >
                            ✎ Edit
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
