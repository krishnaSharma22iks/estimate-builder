import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import { useAuth } from "../contexts/useAuth";
import "./Clients.css";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getDateRange = (period, fromDate, toDate) => {
  const now = new Date();
  if (period === "week") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return { fromDate: localDateString(start), toDate: localDateString(end) };
  }
  if (period === "month") {
    return {
      fromDate: localDateString(new Date(now.getFullYear(), now.getMonth(), 1)),
      toDate: localDateString(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
    };
  }
  if (period === "year") {
    return { fromDate: `${now.getFullYear()}-01-01`, toDate: `${now.getFullYear()}-12-31` };
  }
  if (period === "custom" && (fromDate || toDate)) return { fromDate, toDate };
  return null;
};

const formatDate = (date) =>
  date
    ? new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "—";

const statusLabel = (status) =>
  String(status || "PENDING").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());

export default function ClientList() {
  const { isSuperAdmin } = useAuth();
  const [clients, setClients] = useState([]);
  const [options, setOptions] = useState({ products: [], categories: [] });
  const [filters, setFilters] = useState({
    search: "",
    name: "",
    company: "",
    contact: "",
    machineId: "",
    categoryId: "",
    status: "",
    period: "",
    fromDate: "",
    toDate: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const range = useMemo(
    () => getDateRange(filters.period, filters.fromDate, filters.toDate),
    [filters.fromDate, filters.period, filters.toDate]
  );
  const query = useMemo(() => {
    const params = new URLSearchParams();
    for (const key of ["search", "name", "company", "contact", "machineId", "categoryId", "status"]) {
      if (filters[key]) params.set(key, filters[key]);
    }
    if (range?.fromDate) params.set("fromDate", range.fromDate);
    if (range?.toDate) params.set("toDate", range.toDate);
    return params.toString();
  }, [filters, range]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    apiFetch(`${API_BASE_URL}/clients/filters`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load filter options.");
        if (active) setOptions(data);
      })
      .catch((loadError) => {
        if (active && loadError.name !== "AbortError") {
          setError(loadError.message || "Unable to load filter options.");
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    apiFetch(`${API_BASE_URL}/clients${query ? `?${query}` : ""}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load clients.");
        if (active) setClients(Array.isArray(data) ? data : []);
      })
      .catch((loadError) => {
        if (active && loadError.name !== "AbortError") {
          setError(loadError.message || "Unable to load clients.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [query]);

  const setFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const clearFilters = () =>
    setFilters({
      search: "",
      name: "",
      company: "",
      contact: "",
      machineId: "",
      categoryId: "",
      status: "",
      period: "",
      fromDate: "",
      toDate: "",
    });

  return (
    <main className="clients-page">
      <header className="clients-heading">
        <div>
          <span className="clients-eyebrow">ESTIMATES &amp; SALES</span>
          <h2>Clients</h2>
          <p>Find client records, review estimate activity, and track opportunities.</p>
        </div>
        <div className="client-list-header-actions">
          {isSuperAdmin && <Link className="clients-secondary-button" to="/assignments/new">＋ Assign client</Link>}
          <Link className="clients-primary-button" to="/clients/new">＋ Add client</Link>
        </div>
      </header>

      <section className="clients-panel clients-filters" aria-label="Client filters">
        <label className="client-filter-search">
          <span>Search clients</span>
          <input
            type="search"
            placeholder="Search client or company name"
            value={filters.search}
            onChange={(event) => setFilter("search", event.target.value)}
          />
        </label>
        <div className="client-filter-grid">
          <label><span>Client name</span><input value={filters.name} onChange={(event) => setFilter("name", event.target.value)} /></label>
          <label><span>Company</span><input value={filters.company} onChange={(event) => setFilter("company", event.target.value)} /></label>
          <label><span>Phone or email</span><input value={filters.contact} onChange={(event) => setFilter("contact", event.target.value)} /></label>
          <label>
            <span>Machine / product</span>
            <select value={filters.machineId} onChange={(event) => setFilter("machineId", event.target.value)}>
              <option value="">All machines</option>
              {options.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}{product.model ? ` · ${product.model}` : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Machine category</span>
            <select value={filters.categoryId} onChange={(event) => setFilter("categoryId", event.target.value)}>
              <option value="">All categories</option>
              {options.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span>Sales status</span>
            <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
              <option value="">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="WON">Won</option>
              <option value="LOST">Lost</option>
            </select>
          </label>
          <label>
            <span>Date range</span>
            <select value={filters.period} onChange={(event) => setFilter("period", event.target.value)}>
              <option value="">Any date</option>
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
          {filters.period === "custom" && (
            <>
              <label><span>From</span><input type="date" value={filters.fromDate} onChange={(event) => setFilter("fromDate", event.target.value)} /></label>
              <label><span>To</span><input type="date" value={filters.toDate} onChange={(event) => setFilter("toDate", event.target.value)} /></label>
            </>
          )}
        </div>
        <div className="clients-filter-footer">
          <span>{loading ? "Loading…" : `${clients.length} client${clients.length === 1 ? "" : "s"}`}</span>
          <button type="button" className="clients-text-button" onClick={clearFilters}>Clear filters</button>
        </div>
      </section>

      {error && <div className="clients-alert" role="alert">{error}</div>}

      {loading ? (
        <div className="clients-panel clients-message">Loading client records…</div>
      ) : clients.length === 0 ? (
        <div className="clients-panel clients-empty">
          <h3>No matching clients</h3>
          <p>Adjust your filters or add a client to get started.</p>
          <Link className="clients-primary-button" to="/clients/new">Add client</Link>
        </div>
      ) : (
        <div className="clients-panel clients-table-panel">
          <div className="clients-table-scroll">
            <table className="clients-table">
              <thead>
                <tr>
                  <th>Company / Client</th>
                  <th>Phone / Email</th>
                  <th>Machines / products</th>
                  <th>Latest estimate</th>
                  <th>Sales status summary</th>
                  <th>Last activity</th>
                  <th><span className="sr-only">Action</span></th>
                </tr>
              </thead>
              <tbody>
                {clients.map((client) => (
                  <tr key={client.id}>
                    <td data-label="Company / Client">
                      <strong>{client.company || client.name}</strong>
                      {client.company && <small>{client.name}</small>}
                    </td>
                    <td data-label="Phone / Email">
                      <span>{client.phone || "—"}</span>
                      <small>{client.email || ""}</small>
                    </td>
                    <td data-label="Machines / products">
                      {client.machines.length ? (
                        <>
                          <div className="client-list-machine-summary">
                            {client.machines.slice(0, 3).map((machine, index) => (
                              <span key={`${machine.productId || "manual"}-${machine.name}-${index}`}>
                                {[machine.category, machine.name, machine.model, `Qty ${machine.quantity}`]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            ))}
                          </div>
                          {client.machines.length > 3 && (
                            <small>
                              <Link to={`/clients/${client.id}`}>
                                +{client.machines.length - 3} more · view all
                              </Link>
                            </small>
                          )}
                        </>
                      ) : "—"}
                    </td>
                    <td data-label="Latest estimate">{formatDate(client.latestEstimateDate)}</td>
                    <td data-label="Sales status">
                      {client.salesStatuses.length
                        ? client.salesStatuses.map((status) => (
                            <span className={`client-status ${status.toLowerCase()}`} key={status}>{statusLabel(status)}</span>
                          ))
                        : "—"}
                      {filters.status && <small>Matched estimate status</small>}
                    </td>
                    <td data-label="Last activity">{formatDate(client.lastActivityDate)}</td>
                    <td data-label="Action">
                      <div className="client-list-row-actions">
                        <Link className="clients-view-link" to={`/clients/${client.id}`}>View client</Link>
                        {isSuperAdmin && <Link className="clients-view-link" to={`/assignments/new?clientId=${client.id}`}>Assign</Link>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
