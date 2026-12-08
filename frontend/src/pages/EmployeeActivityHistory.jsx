import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../services/api";
import ActivityAttachments from "../components/ActivityAttachments";
import {
  activityDateTime,
  activityTime,
  roleLabel,
  todayInOfficeTimeZone,
} from "../utils/employeeActivity";
import "./EmployeeActivity.css";

const getPresetRange = (preset) => {
  const todayString = todayInOfficeTimeZone();
  const today = new Date();
  if (preset === "month") return { fromDate: `${todayString.slice(0, 7)}-01`, toDate: todayString };
  if (preset === "week") {
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
    }).format(today);
    const daysSinceMonday = ({ Sun: 6, Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5 })[weekday] ?? 0;
    const start = new Date(`${todayString}T00:00:00+05:30`);
    start.setTime(start.getTime() - daysSinceMonday * 86_400_000);
    return {
      fromDate: new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(start),
      toDate: todayString,
    };
  }
  return { fromDate: "", toDate: "" };
};

const activityTypeLabel = (type) => ({
  ATTENDANCE: "Attendance",
  DAILY: "Daily work report",
  VISIT: "Customer visit",
})[type] || type;

export default function EmployeeActivityHistory() {
  const location = useLocation();
  const [employees, setEmployees] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(
    location.state?.employeeId ? String(location.state.employeeId) : ""
  );
  const [employeeDetails, setEmployeeDetails] = useState(null);
  const [filters, setFilters] = useState({
    userId: location.state?.employeeId ? String(location.state.employeeId) : "",
    role: "ALL",
    type: "all",
    fromDate: "",
    toDate: "",
  });
  const [preset, setPreset] = useState("");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/auth/users")
      .then((response) => setEmployees((response.data?.users || []).filter((user) => ["MEMBER", "ESTIMATOR"].includes(user.role))))
      .catch((requestError) => setError(requestError.response?.data?.message || "Employee list could not be loaded."));
  }, []);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.userId) params.set("userId", filters.userId);
    if (filters.role !== "ALL") params.set("role", filters.role);
    if (filters.type !== "all") params.set("type", filters.type);
    if (filters.fromDate) params.set("fromDate", filters.fromDate);
    if (filters.toDate) params.set("toDate", filters.toDate);
    return params.toString();
  }, [filters]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.get(`/members/activity/history${queryString ? `?${queryString}` : ""}`)
      .then((response) => {
        if (active) setRecords(response.data?.records || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Activity history could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [queryString]);

  useEffect(() => {
    if (!selectedEmployeeId) {
      setEmployeeDetails(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    const params = new URLSearchParams();
    if (filters.fromDate) params.set("fromDate", filters.fromDate);
    if (filters.toDate) params.set("toDate", filters.toDate);
    const suffix = params.toString() ? `?${params}` : "";
    api.get(`/members/activity/employees/${selectedEmployeeId}${suffix}`)
      .then((response) => {
        if (active) setEmployeeDetails(response.data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Employee activity details could not be loaded.");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selectedEmployeeId, filters.fromDate, filters.toDate]);

  const selectPreset = (value) => {
    setPreset(value);
    setFilters((current) => ({ ...current, ...getPresetRange(value) }));
  };

  const exportActivity = async () => {
    try {
      setExporting(true);
      const params = new URLSearchParams(queryString);
      params.set("type", filters.type === "all" ? "all" : filters.type.toLowerCase());
      const userId = filters.userId || selectedEmployeeId;
      if (userId) params.set("userId", userId);
      const response = await api.get(`/members/reports/export-excel?${params}`, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `Employee_Activity_${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "The Excel export could not be created.");
    } finally {
      setExporting(false);
    }
  };

  const selectedEmployee = employeeDetails?.employee;
  const openEmployeeActivity = (employeeId) => {
    const id = String(employeeId);
    setFilters((current) => ({ ...current, userId: id }));
    setSelectedEmployeeId(id);
  };

  return (
    <main className="employee-activity-page">
      <header className="activity-page-header">
        <div>
          <p className="activity-eyebrow">Members Management / Employee Activity</p>
          <h2>Employee Activity History</h2>
          <p>Filter attendance, daily work reports, and customer visits. Select an employee to review their structured activity history.</p>
        </div>
        <button type="button" className="activity-export-button" onClick={exportActivity} disabled={exporting}>
          {exporting ? "Preparing Excel…" : "Export filtered Excel"}
        </button>
      </header>

      {error && <div className="activity-alert">{error}</div>}

      <section className="activity-filter-panel" aria-label="Activity history filters">
        <label>
          Employee
          <select value={filters.userId} onChange={(event) => setFilters({ ...filters, userId: event.target.value })}>
            <option value="">All employees</option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>{employee.name} · {roleLabel(employee.role)}</option>
            ))}
          </select>
        </label>
        <label>
          Role
          <select value={filters.role} onChange={(event) => setFilters({ ...filters, role: event.target.value })}>
            <option value="ALL">All roles</option>
            <option value="MEMBER">Member</option>
            <option value="ESTIMATOR">Estimator</option>
          </select>
        </label>
        <label>
          Activity type
          <select value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
            <option value="all">All activity</option>
            <option value="attendance">Attendance</option>
            <option value="daily">Daily work report</option>
            <option value="visit">Customer visit</option>
          </select>
        </label>
        <div className="activity-range-picker">
          <span>Date range</span>
          <div className="activity-preset-buttons">
            <button type="button" className={preset === "week" ? "selected" : ""} onClick={() => selectPreset("week")}>This week</button>
            <button type="button" className={preset === "month" ? "selected" : ""} onClick={() => selectPreset("month")}>This month</button>
            <button type="button" className={preset === "custom" ? "selected" : ""} onClick={() => { setPreset("custom"); setFilters({ ...filters, fromDate: "", toDate: "" }); }}>Custom</button>
          </div>
        </div>
        {preset === "custom" && (
          <div className="activity-custom-range">
            <label>From <input type="date" value={filters.fromDate} onChange={(event) => setFilters({ ...filters, fromDate: event.target.value })} /></label>
            <label>To <input type="date" value={filters.toDate} onChange={(event) => setFilters({ ...filters, toDate: event.target.value })} /></label>
          </div>
        )}
      </section>

      {selectedEmployeeId ? (
        <section className="activity-detail-view">
          <div className="activity-detail-title">
            <div>
              <button type="button" className="activity-back-button" onClick={() => setSelectedEmployeeId("")}>← Back to history</button>
              <h3>{selectedEmployee?.name || "Employee activity"}</h3>
              {selectedEmployee && <p>{selectedEmployee.designation || roleLabel(selectedEmployee.role)} · {selectedEmployee.email}</p>}
            </div>
          </div>
          {detailLoading && <div className="activity-empty">Loading employee details…</div>}
          {employeeDetails && !detailLoading && (
            <div className="activity-detail-sections">
              <section className="activity-detail-section">
                <h4>Attendance summary</h4>
                {employeeDetails.attendances.map((record) => (
                  <article className="activity-record-card" key={record.id}>
                    <div className="activity-record-heading"><strong>{record.date}</strong><span className={`activity-status ${record.status === "CLOCKED_OUT" ? "status-complete" : "status-active"}`}>{record.status === "CLOCKED_OUT" ? "Clocked Out" : "Clocked In"}</span></div>
                    <div className="activity-detail-grid">
                      <span>Clock-in <b>{activityDateTime(record.clockIn)}</b></span>
                      <span>Clock-out <b>{record.clockOut ? activityDateTime(record.clockOut) : "In progress"}</b></span>
                      <span>Total working duration <b>{record.workingHours} hrs</b></span>
                      <span>Overtime after 6 PM <b>{record.overtimeHours} hrs</b></span>
                      <span>Clock-out status <b>{record.clockOutSource === "AUTO" ? "Automatically closed at 7 PM" : record.clockOutSource === "EMPLOYEE" ? "Employee clock-out" : record.clockOut ? "Clocked out (source not recorded)" : "Active"}</b></span>
                      <span>Clock-in location <b>{record.clockInLocation || "—"}</b></span>
                      {record.clockInLatitude != null && <span>Captured coordinates <b>{record.clockInLatitude}, {record.clockInLongitude} · accuracy ±{record.clockInLocationAccuracy} m</b></span>}
                      <span>Notes <b>{[record.clockInNotes, record.clockOutNotes].filter(Boolean).join(" · ") || "—"}</b></span>
                    </div>
                    <ActivityAttachments attachments={record.attachments} />
                  </article>
                ))}
                {!employeeDetails.attendances.length && <p className="activity-muted">No attendance records in this range.</p>}
              </section>

              <section className="activity-detail-section">
                <h4>Daily work report summary</h4>
                {employeeDetails.dailyReports.map((report) => (
                  <article className="activity-record-card" key={report.id}>
                    <div className="activity-record-heading"><strong>{report.date}</strong><span>Submitted {activityDateTime(report.createdAt)}</span></div>
                    <div className="activity-detail-grid">
                      <span>Tasks completed <b>{report.tasksCompleted}</b></span>
                      <span>Hours worked <b>{report.hoursWorked == null ? "—" : `${report.hoursWorked} hrs`}</b></span>
                      <span>Next-day plan <b>{report.tasksPlanned || "—"}</b></span>
                      <span>Blockers / challenges <b>{report.challenges || "—"}</b></span>
                    </div>
                    <ActivityAttachments attachments={report.attachments} />
                  </article>
                ))}
                {!employeeDetails.dailyReports.length && <p className="activity-muted">No daily work reports in this range.</p>}
              </section>

              <section className="activity-detail-section">
                <h4>Customer visit summary</h4>
                {employeeDetails.visitReports.map((visit) => (
                  <article className="activity-record-card" key={visit.id}>
                    <div className="activity-record-heading"><strong>{visit.companyName || visit.customerName}</strong><span>{visit.visitDate} {visit.visitTime || ""}</span></div>
                    <div className="activity-detail-grid">
                      <span>Customer <b>{visit.customerName}</b></span>
                      <span>Visit location <b>{visit.location || "—"}</b></span>
                      <span>Reason <b>{visit.purpose}</b></span>
                      <span>Discussion <b>{visit.discussionSummary}</b></span>
                      <span>Outcome <b>{visit.outcome || "—"}</b></span>
                      <span>Follow-up date <b>{visit.nextFollowUpDate || "—"}</b></span>
                    </div>
                    <ActivityAttachments attachments={visit.attachments} />
                  </article>
                ))}
                {!employeeDetails.visitReports.length && <p className="activity-muted">No customer visits in this range.</p>}
              </section>
            </div>
          )}
        </section>
      ) : (
        <section className="activity-history-list">
          <div className="activity-list-heading">{loading ? "Loading activity…" : `${records.length} matching record${records.length === 1 ? "" : "s"}`}</div>
          {records.map((item) => (
            <article className="activity-history-row" key={`${item.activityType}-${item.record.id}`}>
              <span className={`activity-type-icon type-${item.activityType.toLowerCase()}`}>{activityTypeLabel(item.activityType)}</span>
              <div className="activity-history-main">
                <button type="button" className="activity-employee-name" onClick={() => openEmployeeActivity(item.user.id)}>{item.user.name}</button>
                <span>{roleLabel(item.user.role)} · {item.activityDate}</span>
                {item.activityType === "ATTENDANCE" && <p>{activityTime(item.record.clockIn)} → {item.record.clockOut ? activityTime(item.record.clockOut) : "In progress"} · {item.record.workingHours} hrs</p>}
                {item.activityType === "DAILY" && <p>{item.record.tasksCompleted}</p>}
                {item.activityType === "VISIT" && <p>{item.record.companyName || item.record.customerName} · {item.record.purpose}</p>}
              </div>
              <button type="button" className="activity-open-button" onClick={() => openEmployeeActivity(item.user.id)}>View employee activity</button>
            </article>
          ))}
          {!loading && !records.length && <div className="activity-empty">No activity matches the selected filters.</div>}
        </section>
      )}
    </main>
  );
}
