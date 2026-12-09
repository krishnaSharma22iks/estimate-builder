import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import "./ClientAssignments.css";

const TASK_TYPES = [
  ["FOLLOW_UP_ESTIMATE", "Follow up on estimate"],
  ["DISCUSS_REQUIREMENT", "Discuss machine requirement"],
  ["VISIT_CLIENT", "Visit client"],
  ["COLLECT_PAYMENT", "Collect payment"],
  ["DISCUSS_DELIVERY_INSTALLATION", "Discuss delivery or installation"],
  ["OTHER", "Other"],
];
const STATUSES = [
  ["ASSIGNED", "Assigned"],
  ["IN_PROGRESS", "In progress"],
  ["COMPLETED", "Completed"],
  ["UNABLE_TO_COMPLETE", "Unable to complete"],
  ["CANCELLED", "Cancelled"],
];

const dateLabel = (value) => value
  ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
  : "—";

const queryFromFilters = (filters) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return params.toString();
};

export default function ClientAssignments({ isAdmin = false, clientId = "" }) {
  const [filters, setFilters] = useState({
    employeeId: "",
    client: "",
    category: "",
    machineModel: "",
    taskType: "",
    status: "",
    assignedFrom: "",
    assignedTo: "",
    dueFrom: "",
    dueTo: "",
  });
  const [assignments, setAssignments] = useState([]);
  const [summary, setSummary] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoryError, setCategoryError] = useState("");

  const query = useMemo(() => {
    const activeFilters = { ...filters };
    if (clientId) activeFilters.clientId = clientId;
    return queryFromFilters(activeFilters);
  }, [clientId, filters]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const [response, employeeResponse] = await Promise.all([
          apiFetch(`${API_BASE_URL}/assignments${query ? `?${query}` : ""}`),
          isAdmin ? apiFetch(`${API_BASE_URL}/assignments/employees?includeInactive=1`) : Promise.resolve(null),
        ]);
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load assignments.");
        let employeeData = null;
        if (employeeResponse) {
          employeeData = await employeeResponse.json();
          if (!employeeResponse.ok) throw new Error(employeeData.message || "Unable to load employees.");
        }
        if (active) {
          setAssignments(data.assignments || []);
          setSummary(data.summary || null);
          if (employeeData) setEmployees(employeeData.users || []);
        }
      } catch (loadError) {
        if (active) setError(loadError.message || "Unable to load assignments.");
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [isAdmin, query]);

  useEffect(() => {
    let active = true;
    const loadCategories = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/categories`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.message || "Unable to load machine categories.");
        }
        if (!Array.isArray(data)) {
          throw new Error("Machine categories returned an invalid response.");
        }
        if (active) setCategories(data);
      } catch (loadError) {
        if (active) {
          setCategoryError(loadError.message || "Unable to load machine categories.");
        }
      }
    };
    loadCategories();
    return () => { active = false; };
  }, []);

  const setFilter = (key, value) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const clearFilters = () => setFilters({
    employeeId: "",
    client: "",
    category: "",
    machineModel: "",
    taskType: "",
    status: "",
    assignedFrom: "",
    assignedTo: "",
    dueFrom: "",
    dueTo: "",
  });

  const detailsPath = (assignmentId) =>
    `${isAdmin ? "/assignments" : "/my-assignments"}/${assignmentId}`;

  return (
    <main className="clients-page assignment-page">
      <header className="clients-heading assignment-heading">
        <div>
          <span className="clients-eyebrow">{isAdmin ? "ESTIMATES & SALES" : "EMPLOYEE WORKSPACE"}</span>
          <h2>{isAdmin ? "Client Assignments" : "My Assignments"}</h2>
          <p>
            {isAdmin
              ? "Assign client follow-ups with an explicit machine, estimate, and task scope."
              : "Review and update only the client work assigned to your account."}
          </p>
        </div>
        {isAdmin && <Link className="clients-primary-button" to="/assignments/new">＋ Assign client</Link>}
      </header>

      {isAdmin && summary && (
        <section className="assignment-summary-grid" aria-label="Assignment summary">
          <article className="clients-panel assignment-summary-card"><span>Active assignments</span><strong>{summary.active}</strong></article>
          <article className="clients-panel assignment-summary-card"><span>Follow-ups pending</span><strong>{summary.pendingFollowUps}</strong></article>
          <article className="clients-panel assignment-summary-card"><span>Payment tasks pending</span><strong>{summary.pendingPayments}</strong></article>
          <article className="clients-panel assignment-summary-card"><span>Completed</span><strong>{summary.completed}</strong></article>
          <article className="clients-panel assignment-summary-card assignment-summary-wide">
            <span>Active assignments by employee</span>
            {summary.byEmployee?.length
              ? <div className="assignment-employee-counts">{summary.byEmployee.map((employee) => (
                  <span key={employee.id || employee.name}>{employee.name}<b>{employee.count}</b></span>
                ))}</div>
              : <small>No active assignments</small>}
          </article>
        </section>
      )}

      <section className="clients-panel assignment-filter-panel" aria-label="Assignment filters">
        <div className="assignment-filter-grid">
          {isAdmin && (
            <label>
              <span>Assigned employee</span>
              <select value={filters.employeeId} onChange={(event) => setFilter("employeeId", event.target.value)}>
                <option value="">All employees</option>
                {employees.map((employee) => (
                  <option value={employee.id} key={employee.id}>{employee.name} · {employee.role}</option>
                ))}
              </select>
            </label>
          )}
          {isAdmin && (
            <label><span>Client / company</span><input value={filters.client} onChange={(event) => setFilter("client", event.target.value)} placeholder="Search client" /></label>
          )}
          <label>
            <span>Machine category</span>
            <select value={filters.category} onChange={(event) => setFilter("category", event.target.value)}>
              <option value="">All Categories</option>
              {categories.map((category) => (
                <option value={category.name} key={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <label><span>Machine / model</span><input value={filters.machineModel} onChange={(event) => setFilter("machineModel", event.target.value)} placeholder="Machine or model" /></label>
          <label>
            <span>Task type</span>
            <select value={filters.taskType} onChange={(event) => setFilter("taskType", event.target.value)}>
              <option value="">All tasks</option>
              {TASK_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Assignment status</span>
            <select value={filters.status} onChange={(event) => setFilter("status", event.target.value)}>
              <option value="">All statuses</option>
              {STATUSES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <label><span>Assigned from</span><input type="date" value={filters.assignedFrom} onChange={(event) => setFilter("assignedFrom", event.target.value)} /></label>
          <label><span>Assigned to</span><input type="date" value={filters.assignedTo} onChange={(event) => setFilter("assignedTo", event.target.value)} /></label>
          <label><span>Due from</span><input type="date" value={filters.dueFrom} onChange={(event) => setFilter("dueFrom", event.target.value)} /></label>
          <label><span>Due to</span><input type="date" value={filters.dueTo} onChange={(event) => setFilter("dueTo", event.target.value)} /></label>
        </div>
        <div className="assignment-filter-footer">
          <span>{loading ? "Loading…" : `${assignments.length} assignment${assignments.length === 1 ? "" : "s"}`}</span>
          <button type="button" className="clients-text-button" onClick={clearFilters}>Clear filters</button>
        </div>
      </section>

      {error && <div className="clients-alert" role="alert">{error}</div>}
      {categoryError && <div className="clients-alert" role="alert">{categoryError}</div>}
      {loading ? (
        <div className="clients-panel clients-message">Loading assignments…</div>
      ) : assignments.length === 0 ? (
        <section className="clients-panel clients-empty">
          <h3>No matching assignments</h3>
          <p>{isAdmin ? "Create an assignment or adjust the filters." : "Assignments made to your account will appear here."}</p>
          {isAdmin && <Link className="clients-primary-button" to="/assignments/new">Assign client</Link>}
        </section>
      ) : (
        <section className="assignment-card-list" aria-label="Assignments">
          {assignments.map((assignment) => (
            <article className="clients-panel assignment-card" key={assignment.id}>
              <header className="assignment-card-header">
                <div>
                  <span className="clients-eyebrow">ASSIGNMENT #{assignment.id}</span>
                  <h3>{assignment.client.company || assignment.client.name}</h3>
                  {assignment.client.company && <p>{assignment.client.name}</p>}
                </div>
                <span className={`assignment-status ${assignment.status.toLowerCase().replaceAll("_", "-")}`}>
                  {assignment.status.replaceAll("_", " ")}
                </span>
              </header>
              <div className="assignment-card-grid">
                <div><span>Assigned employee</span><strong>{assignment.assignedTo?.name || "Unassigned"}{assignment.assignedTo?.role ? ` · ${assignment.assignedTo.role}` : ""}</strong></div>
                <div><span>Assigned / due</span><strong>{dateLabel(assignment.assignedDate)} · {dateLabel(assignment.dueDate)}</strong></div>
                <div><span>Reason</span><strong>{assignment.reason?.name || "—"}</strong></div>
                <div><span>Tasks</span><strong>{assignment.tasks.map((task) => task.label).join(" + ")}</strong></div>
                <div className="assignment-card-machines">
                  <span>Selected machines</span>
                  <strong>{assignment.machines.map((machine) =>
                    `${machine.machineName}${machine.model ? ` · ${machine.model}` : ""} · Qty ${machine.quantity}`
                  ).join("; ")}</strong>
                </div>
              </div>
              <footer className="assignment-card-actions">
                <Link className="clients-secondary-button" to={detailsPath(assignment.id)}>View details</Link>
                {isAdmin && <Link className="clients-text-button" to={`/assignments/${assignment.id}/edit`}>Edit assignment</Link>}
              </footer>
            </article>
          ))}
        </section>
      )}
    </main>
  );
}
