import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api, { API_BASE_URL } from "../services/api";
import "./ExpenseManagement.css";
import "./LeaveOvertime.css";

const today = () => new Date().toISOString().slice(0, 10);
const statusClass = (status) => String(status || "").toLowerCase();
const dateLabel = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "—";
const dateTimeLabel = (value) => value ? new Date(value).toLocaleString("en-IN") : "—";

export default function EmployeeLeaveOvertime({ kind }) {
  const isLeave = kind === "leave";
  const apiPath = isLeave ? "/leave-requests" : "/overtime-requests";
  const routePath = isLeave ? "/member/leave-requests" : "/member/overtime-requests";
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState(location.pathname.endsWith("/new") ? "create" : "history");
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [requests, setRequests] = useState([]);
  const [detail, setDetail] = useState(null);
  const [filters, setFilters] = useState({ period: "", status: "", leaveTypeId: "", fromDate: "", toDate: "" });
  const [form, setForm] = useState({ leaveTypeId: "", startDate: today(), endDate: today(), overtimeDate: today(), hours: "", reason: "" });
  const [attachment, setAttachment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const requestedDays = useMemo(() => {
    if (!form.startDate || !form.endDate) return 0;
    const start = new Date(`${form.startDate}T00:00:00.000Z`);
    const end = new Date(`${form.endDate}T00:00:00.000Z`);
    return end >= start ? Math.floor((end - start) / 86400000) + 1 : 0;
  }, [form.startDate, form.endDate]);

  useEffect(() => {
    if (!id) setTab(location.pathname.endsWith("/new") ? "create" : "history");
  }, [id, location.pathname]);

  useEffect(() => {
    if (isLeave) {
      api.get("/leave-types?includeInactive=true")
        .then((res) => setLeaveTypes(res.data.leaveTypes || []))
        .catch((err) => setError(err.response?.data?.message || "Unable to load leave types."));
    }
  }, [isLeave]);

  useEffect(() => {
    if (!id) {
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
      setLoading(true);
      api.get(`${apiPath}/my?${params.toString()}`)
        .then((res) => setRequests(res.data.requests || []))
        .catch((err) => setError(err.response?.data?.message || "Unable to load request history."))
        .finally(() => setLoading(false));
    }
  }, [apiPath, filters, id]);

  useEffect(() => {
    if (id) {
      setDetail(null);
      setError("");
      setLoading(true);
      api.get(`${apiPath}/${id}`)
        .then((res) => setDetail(res.data.request))
        .catch((err) => setError(err.response?.data?.message || "Unable to load request details."))
        .finally(() => setLoading(false));
    } else {
      setDetail(null);
    }
  }, [apiPath, id]);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (isLeave && requestedDays <= 0) return setError("The end date must be on or after the start date.");
    if (!isLeave && (!Number.isFinite(Number(form.hours)) || Number(form.hours) <= 0)) {
      return setError("Enter the overtime hours worked.");
    }
    const body = new FormData();
    if (isLeave) {
      body.append("leaveTypeId", form.leaveTypeId);
      body.append("startDate", form.startDate);
      body.append("endDate", form.endDate);
    } else {
      body.append("overtimeDate", form.overtimeDate);
      body.append("hours", form.hours);
    }
    body.append("reason", form.reason);
    if (attachment) body.append("attachment", attachment);
    try {
      setLoading(true);
      await api.post(apiPath, body);
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
      const history = await api.get(`${apiPath}/my?${params.toString()}`);
      setRequests(history.data.requests || []);
      setSuccess(`${isLeave ? "Leave" : "Overtime"} request submitted.`);
      setForm({ leaveTypeId: "", startDate: today(), endDate: today(), overtimeDate: today(), hours: "", reason: "" });
      setAttachment(null);
      setTab("history");
    } catch (err) {
      setError(err.response?.data?.message || `Unable to submit ${isLeave ? "leave" : "overtime"} request.`);
    } finally {
      setLoading(false);
    }
  };

  const cancel = () => {
    setError("");
    setSuccess("");
    setTab("history");
  };

  if (id) {
    return (
      <div className="expense-page">
        <div className="expense-header">
          <div><div className="expense-eyebrow">My {isLeave ? "leave" : "overtime"} request</div><h1>{detail ? (isLeave ? detail.leaveTypeName : `${detail.hours} hours overtime`) : "Request details"}</h1></div>
          <button type="button" className="expense-btn" onClick={() => navigate(routePath)}>Back to history</button>
        </div>
        {error && <div className="expense-card expense-error">{error}</div>}
        {loading && !detail && <div className="expense-card">Loading request...</div>}
        {detail && <EmployeeRequestDetail detail={detail} isLeave={isLeave} />}
      </div>
    );
  }

  return (
    <div className="expense-page">
      <div className="expense-header"><div><div className="expense-eyebrow">Employee Services</div><h1>{isLeave ? "Leave Requests" : "Overtime Requests"}</h1></div></div>
      {error && <div className="expense-card expense-error" role="alert">{error}</div>}
      {success && <div className="expense-card expense-success" role="status">{success}</div>}
      <div className="expense-tabs">
        <button type="button" className={`expense-tab ${tab === "create" ? "active" : ""}`} onClick={() => setTab("create")}>New Request</button>
        <button type="button" className={`expense-tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>Request History</button>
      </div>

      {tab === "create" && (
        <form className="expense-card" onSubmit={submit}>
          <div className="expense-grid">
            {isLeave ? (
              <>
                <div className="expense-field"><label htmlFor="leave-type">Leave type</label><select id="leave-type" value={form.leaveTypeId} onChange={(e) => setForm({ ...form, leaveTypeId: e.target.value })} required><option value="">Select leave type</option>{leaveTypes.filter((type) => type.isActive).map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>{leaveTypes.filter((type) => type.isActive).length === 0 && <small className="request-muted">Leave types have not been configured yet. Contact a Super Admin.</small>}</div>
                <div className="expense-field"><label htmlFor="leave-start">Start date</label><input id="leave-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required /></div>
                <div className="expense-field"><label htmlFor="leave-end">End date</label><input id="leave-end" type="date" min={form.startDate} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} required /></div>
                <div className="expense-field request-range-summary"><label>Requested range</label><strong>{requestedDays > 0 ? `${requestedDays} calendar day${requestedDays === 1 ? "" : "s"}` : "Choose a valid date range"}</strong><small>Counted inclusively; no workday or leave-balance policy is applied.</small></div>
              </>
            ) : (
              <>
                <div className="expense-field"><label htmlFor="overtime-date">Overtime date</label><input id="overtime-date" type="date" value={form.overtimeDate} onChange={(e) => setForm({ ...form, overtimeDate: e.target.value })} required /></div>
                <div className="expense-field"><label htmlFor="overtime-hours">Overtime hours worked</label><input id="overtime-hours" type="number" min="0.01" step="0.01" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} placeholder="Enter hours" required /></div>
              </>
            )}
            <div className="expense-field full"><label htmlFor="request-reason">{isLeave ? "Reason for leave" : "Reason / work performed"}</label><textarea id="request-reason" maxLength={5000} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required /></div>
            <div className="expense-field full"><label htmlFor="request-attachment">Supporting attachment (optional)</label><input id="request-attachment" type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => setAttachment(e.target.files?.[0] || null)} />{attachment && <div className="request-selected-file"><span>{attachment.name}</span><button type="button" className="expense-btn" onClick={() => setAttachment(null)}>Remove</button></div>}<small className="request-muted">Supported documents and images, up to 10 MB.</small></div>
          </div>
          <div className="expense-actions"><button type="button" className="expense-btn" onClick={cancel}>Cancel</button><button type="submit" className="expense-btn primary" disabled={loading || (isLeave && leaveTypes.length === 0)}>{loading ? "Submitting..." : `Submit ${isLeave ? "Leave" : "Overtime"} Request`}</button></div>
        </form>
      )}

      {tab === "history" && (
        <div className="expense-card">
          <div className="expense-filters">
            <div className="expense-filter"><label htmlFor="request-period">Period</label><select id="request-period" value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value, fromDate: "", toDate: "" })}><option value="">All time</option><option value="week">This week</option><option value="month">This month</option></select></div>
            <div className="expense-filter"><label htmlFor="request-status">Status</label><select id="request-status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></div>
            {isLeave && <div className="expense-filter"><label htmlFor="request-type-filter">Leave type</label><select id="request-type-filter" value={filters.leaveTypeId} onChange={(e) => setFilters({ ...filters, leaveTypeId: e.target.value })}><option value="">All leave types</option>{leaveTypes.map((type) => <option key={type.id} value={type.id}>{type.name}{type.isActive ? "" : " (Inactive)"}</option>)}</select></div>}
            <div className="expense-filter"><label htmlFor="request-from">From</label><input id="request-from" type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, period: "", fromDate: e.target.value })} /></div>
            <div className="expense-filter"><label htmlFor="request-to">To</label><input id="request-to" type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, period: "", toDate: e.target.value })} /></div>
          </div>
          {loading ? <p>Loading requests...</p> : (
            <>
              <div className="expense-table-wrap"><RequestTable requests={requests} isLeave={isLeave} onOpen={(requestId) => navigate(`${routePath}/${requestId}`)} /></div>
              <div className="expense-mobile-list">{requests.map((request) => <RequestCard key={request.id} request={request} isLeave={isLeave} onOpen={() => navigate(`${routePath}/${request.id}`)} />)}</div>
              {!requests.length && <p className="request-muted">No requests match these filters.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function RequestTable({ requests, isLeave, onOpen }) {
  return <table className="expense-table request-table"><thead><tr>{isLeave ? <><th>Leave type</th><th>Start</th><th>End</th><th>Days</th></> : <><th>Overtime date</th><th>Hours</th></>}<th>Reason</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}>{isLeave ? <><td>{request.leaveTypeName}</td><td>{dateLabel(request.startDate)}</td><td>{dateLabel(request.endDate)}</td><td>{request.daysRequested}</td></> : <><td>{dateLabel(request.overtimeDate)}</td><td>{request.hours}</td></>}<td className="request-reason-cell">{request.reason}</td><td>{dateTimeLabel(request.submittedAt)}</td><td><span className={`expense-status ${statusClass(request.status)}`}>{request.status}</span></td><td><button type="button" className="expense-btn" onClick={() => onOpen(request.id)}>Details</button></td></tr>)}</tbody></table>;
}

function RequestCard({ request, isLeave, onOpen }) {
  return <article className="expense-mobile-item"><div className="expense-mobile-item-row"><strong>{isLeave ? request.leaveTypeName : `${request.hours} hours overtime`}</strong><span className={`expense-status ${statusClass(request.status)}`}>{request.status}</span></div><div className="expense-mobile-item-row"><span>{isLeave ? `${dateLabel(request.startDate)} – ${dateLabel(request.endDate)} · ${request.daysRequested} day(s)` : dateLabel(request.overtimeDate)}</span><span>{dateLabel(request.submittedAt)}</span></div><p>{request.reason}</p><button type="button" className="expense-btn" onClick={onOpen}>View details</button></article>;
}

function EmployeeRequestDetail({ detail, isLeave }) {
  return <>
    <div className="expense-card expense-detail-grid">
      {isLeave ? <>
        <dl><dt>Leave type</dt><dd>{detail.leaveTypeName}</dd></dl>
        <dl><dt>Requested duration</dt><dd>{detail.daysRequested} calendar day(s)</dd></dl>
        <dl><dt>Start date</dt><dd>{dateLabel(detail.startDate)}</dd></dl>
        <dl><dt>End date</dt><dd>{dateLabel(detail.endDate)}</dd></dl>
      </> : <>
        <dl><dt>Overtime date</dt><dd>{dateLabel(detail.overtimeDate)}</dd></dl>
        <dl><dt>Hours requested</dt><dd>{detail.hours}</dd></dl>
      </>}
      <dl><dt>Submitted</dt><dd>{dateTimeLabel(detail.submittedAt)}</dd></dl>
      <dl><dt>Status</dt><dd><span className={`expense-status ${statusClass(detail.status)}`}>{detail.status}</span></dd></dl>
      <dl className="request-detail-wide"><dt>{isLeave ? "Reason for leave" : "Reason / work performed"}</dt><dd>{detail.reason}</dd></dl>
    </div>
    <div className="expense-card"><h3>Supporting attachments</h3>{detail.attachments?.length ? detail.attachments.map((file) => {
      const token = localStorage.getItem("estimate-builder-session");
      const endpoint = isLeave ? "/leave-requests" : "/overtime-requests";
      return <a className="expense-attachment" key={file.id} href={`${API_BASE_URL}${endpoint}/attachments/${file.id}?token=${encodeURIComponent(token || "")}`} target="_blank" rel="noreferrer">{file.originalName}</a>;
    }) : <span className="request-muted">No attachments.</span>}</div>
    <div className="expense-card"><h3>Approval and status history</h3>{detail.actions?.map((action) => <div className="request-history-row" key={action.id}><div><strong>{action.action}</strong><span>{action.actor?.name || action.actorName} · {dateTimeLabel(action.createdAt)}</span></div>{action.comments && <p>{action.comments}</p>}</div>)}</div>
    {detail.reviewComments && <div className="expense-card"><h3>Reviewer comments</h3><p>{detail.reviewComments}</p><small>{detail.reviewer?.name ? `Reviewed by ${detail.reviewer.name}` : ""}{detail.reviewedAt ? ` · ${dateTimeLabel(detail.reviewedAt)}` : ""}</small></div>}
  </>;
}
