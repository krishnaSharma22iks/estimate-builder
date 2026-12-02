import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./SalesEstimates.css";
import { apiFetch as fetch } from "../services/api";

const API_BASE = "http://localhost:5000/api";

function SalesEstimates() {
  const { salespersonId } = useParams();
  const [salespeople, setSalespeople] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("all");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [specificDate, setSpecificDate] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");

  const dateRange = useMemo(() => {
    if (dateFilter === "monthly" && /^\d{4}-\d{2}$/.test(month)) {
      const [selectedYear, selectedMonth] = month.split("-").map(Number);
      const lastDay = new Date(
        Date.UTC(selectedYear, selectedMonth, 0)
      ).getUTCDate();
      return {
        fromDate: `${month}-01`,
        toDate: `${month}-${String(lastDay).padStart(2, "0")}`,
      };
    }

    if (dateFilter === "yearly" && /^\d{4}$/.test(year)) {
      return {
        fromDate: `${year}-01-01`,
        toDate: `${year}-12-31`,
      };
    }

    if (dateFilter === "specific" && specificDate) {
      return { fromDate: specificDate, toDate: specificDate };
    }

    if (dateFilter === "range" && fromDate && toDate) {
      return { fromDate, toDate };
    }

    return null;
  }, [dateFilter, fromDate, month, specificDate, toDate, year]);

  const dateFilterReady =
    dateFilter === "all" || dateRange !== null;

  useEffect(() => {
    let cancelled = false;

    const loadSalesEstimates = async () => {
      try {
        setLoading(true);
        setError("");
        const requests = [fetch(`${API_BASE}/sales-team`)];
        if (salespersonId && dateFilterReady) {
          const query = new URLSearchParams();
          if (dateRange) {
            query.set("fromDate", dateRange.fromDate);
            query.set("toDate", dateRange.toDate);
          }
          const queryString = query.toString();
          requests.push(
            fetch(
              `${API_BASE}/sales-team/${encodeURIComponent(salespersonId)}/quotations${queryString ? `?${queryString}` : ""}`
            )
          );
        }
        const responses = await Promise.all(requests);
        const [peopleResponse, quotationsResponse] = responses;
        const peopleData = await peopleResponse.json();
        const quotationsData = quotationsResponse
          ? await quotationsResponse.json()
          : [];

        if (!peopleResponse.ok) {
          throw new Error(
            peopleData.message || "Unable to load the sales team."
          );
        }
        if (quotationsResponse && !quotationsResponse.ok) {
          throw new Error(
            quotationsData.message || "Unable to load assigned estimates."
          );
        }

        if (!cancelled) {
          setSalespeople(Array.isArray(peopleData) ? peopleData : []);
          setQuotations(
            Array.isArray(quotationsData) ? quotationsData : []
          );
        }
      } catch (fetchError) {
        if (!cancelled) {
          setError(fetchError.message || "Unable to load sales estimates.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadSalesEstimates();
    return () => {
      cancelled = true;
    };
  }, [dateFilterReady, dateRange, salespersonId]);

  const selectedSalesperson = salespeople.find(
    (person) => String(person.id) === String(salespersonId)
  );

  const filteredQuotations = useMemo(() => {
    if (!dateFilterReady) return [];
    const query = search.trim().toLowerCase();
    if (!query) return quotations;
    return quotations.filter((quotation) =>
      [
        quotation.quotationNumber,
        quotation.customer?.name,
        quotation.customer?.company,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [dateFilterReady, quotations, search]);

  const formatDate = (date) =>
    date
      ? new Date(date).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "-";

  const formatCurrency = (amount) =>
    `₹ ${Number(amount || 0).toLocaleString("en-IN")}`;

  const clearFilters = () => {
    setDateFilter("all");
    setMonth("");
    setYear("");
    setSpecificDate("");
    setFromDate("");
    setToDate("");
    setSearch("");
    setExportMessage("");
  };

  const exportEstimates = async () => {
    if (!filteredQuotations.length) {
      setExportMessage("No matching estimates to export.");
      return;
    }

    try {
      setExporting(true);
      setExportMessage("");
      const query = new URLSearchParams();
      if (dateRange) {
        query.set("fromDate", dateRange.fromDate);
        query.set("toDate", dateRange.toDate);
      }
      if (search.trim()) query.set("search", search.trim());

      const response = await fetch(
        `${API_BASE}/sales-team/${encodeURIComponent(salespersonId)}/quotations/export?${query.toString()}`
      );
      if (!response.ok) {
        const responseData = await response.json().catch(() => ({}));
        throw new Error(
          responseData.message || "Unable to export matching estimates."
        );
      }

      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") || "";
      const filename =
        disposition.match(/filename="([^"]+)"/)?.[1] ||
        "Sales_Estimates.xlsx";
      const downloadUrl = URL.createObjectURL(blob);
      const downloadLink = document.createElement("a");
      downloadLink.href = downloadUrl;
      downloadLink.download = filename;
      document.body.appendChild(downloadLink);
      downloadLink.click();
      downloadLink.remove();
      URL.revokeObjectURL(downloadUrl);
      setExportMessage(
        `${filteredQuotations.length} matching estimate${filteredQuotations.length === 1 ? "" : "s"} exported.`
      );
    } catch (exportError) {
      setExportMessage(
        exportError.message || "Unable to export matching estimates."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="sales-estimates-page">
      <header className="sales-estimates-header">
        <div>
          <span className="sales-estimates-eyebrow">ESTIMATE TRACKING</span>
          <h1>{selectedSalesperson ? `${selectedSalesperson.name}'s Estimates` : "Sales Estimates"}</h1>
          <p>
            {selectedSalesperson
              ? `Assigned estimates for ${selectedSalesperson.name}.`
              : "Track saved quotations by their assigned sales team member."}
          </p>
        </div>
        {selectedSalesperson && (
          <Link className="sales-estimates-back" to="/sales-estimates">
            All Salespeople
          </Link>
        )}
      </header>

      {error && (
        <div className="sales-estimates-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()}>
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="sales-estimates-state">Loading sales estimates...</div>
      )}

      {!loading && !error && !salespersonId && (
        salespeople.length ? (
          <section className="sales-estimates-cards" aria-label="Salespeople">
            {salespeople.map((person) => (
              <article className="sales-estimate-person-card" key={person.id}>
                <div className="sales-estimate-person-heading">
                  <span className="sales-estimate-avatar">
                    {person.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <h2>{person.name}</h2>
                    <p>{person.mobile}</p>
                  </div>
                </div>
                <div className="sales-estimate-count">
                  <span>Total Estimates</span>
                  <strong>{person.estimateCount ?? 0}</strong>
                </div>
                <Link
                  className="sales-estimates-primary-action"
                  to={`/sales-estimates/${person.id}`}
                >
                  View Estimates
                </Link>
              </article>
            ))}
          </section>
        ) : (
          <div className="sales-estimates-state">
            <h2>No salespeople registered</h2>
            <p>Add sales team members to see their assigned estimates.</p>
            <Link to="/sales-team">Manage Sales Team</Link>
          </div>
        )
      )}

      {!loading && !error && salespersonId && (
        <section className="sales-estimates-table-card">
          <div className="sales-estimates-filters">
            <label>
              <span>Date filter</span>
              <select
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
                aria-label="Estimate date filter"
              >
                <option value="all">All Dates</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="specific">Specific Date</option>
                <option value="range">Custom Date Range</option>
              </select>
            </label>
            {dateFilter === "monthly" && (
              <label>
                <span>Month and year</span>
                <input
                  type="month"
                  value={month}
                  onChange={(event) => setMonth(event.target.value)}
                  aria-label="Select month and year"
                />
              </label>
            )}
            {dateFilter === "yearly" && (
              <label>
                <span>Year</span>
                <input
                  type="number"
                  min="1000"
                  max="9999"
                  step="1"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                  placeholder="2026"
                  aria-label="Select year"
                />
              </label>
            )}
            {dateFilter === "specific" && (
              <label>
                <span>Estimate date</span>
                <input
                  type="date"
                  value={specificDate}
                  onChange={(event) => setSpecificDate(event.target.value)}
                  aria-label="Select estimate date"
                />
              </label>
            )}
            {dateFilter === "range" && (
              <>
                <label>
                  <span>From date</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(event) => setFromDate(event.target.value)}
                    aria-label="From date"
                  />
                </label>
                <label>
                  <span>To date</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(event) => setToDate(event.target.value)}
                    aria-label="To date"
                  />
                </label>
              </>
            )}
            <button
              className="sales-estimates-clear-filters"
              type="button"
              onClick={clearFilters}
              disabled={dateFilter === "all" && !search}
            >
              Clear Filters
            </button>
            <button
              className="sales-estimates-export-button"
              type="button"
              onClick={exportEstimates}
              disabled={exporting || !dateFilterReady}
            >
              {exporting ? "Preparing Excel..." : "Export to Excel"}
            </button>
          </div>
          {exportMessage && (
            <p className="sales-estimates-export-message" role="status">
              {exportMessage}
            </p>
          )}
          <div className="sales-estimates-table-heading">
            <div>
              <h2>Assigned Estimates</h2>
              <p>
                Showing {filteredQuotations.length} estimate{filteredQuotations.length === 1 ? "" : "s"}
                {selectedSalesperson ? ` for ${selectedSalesperson.name}` : ""}
                {selectedSalesperson && (
                  <span className="sales-estimates-lifetime-count">
                    Lifetime total: {selectedSalesperson.estimateCount ?? 0}
                  </span>
                )}
              </p>
            </div>
            <label className="sales-estimates-search">
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search buyer, company or quotation number"
                aria-label="Search estimates"
              />
            </label>
          </div>
          <div className="sales-estimates-table-wrap">
            <table className="sales-estimates-table">
              <thead>
                <tr>
                  <th>Quotation Number</th>
                  <th>Buyer / Company</th>
                  <th>Estimate Date</th>
                  <th>Salesperson</th>
                  <th>Total Amount</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredQuotations.map((quotation) => (
                  <tr key={quotation.id}>
                    <td className="sales-estimates-number">{quotation.quotationNumber}</td>
                    <td>
                      <strong>{quotation.customer?.company || quotation.customer?.name || "-"}</strong>
                      {quotation.customer?.company && quotation.customer?.name && (
                        <small>{quotation.customer.name}</small>
                      )}
                    </td>
                    <td>{formatDate(quotation.date)}</td>
                    <td>
                      <strong>{quotation.salespersonName || selectedSalesperson?.name || "-"}</strong>
                      <small>{quotation.salespersonMobile || selectedSalesperson?.mobile || "-"}</small>
                    </td>
                    <td>{formatCurrency(quotation.grandTotal)}</td>
                    <td>
                      <div className="sales-estimates-actions">
                        <Link to={`/quotations/${quotation.id}`}>View</Link>
                        <Link to={`/quotations/${quotation.id}/edit`}>Edit</Link>
                        <a
                          href={`${API_BASE}/quotations/${quotation.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          PDF
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
                {!filteredQuotations.length && (
                  <tr>
                    <td className="sales-estimates-empty" colSpan="6">
                      {!dateFilterReady
                        ? "Select the required date values to view estimates."
                        : quotations.length
                          ? "No estimates match the selected filters or search."
                          : selectedSalesperson?.estimateCount
                            ? "No estimates match the selected date filters."
                            : "No estimates are assigned to this salesperson yet."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

export default SalesEstimates;
