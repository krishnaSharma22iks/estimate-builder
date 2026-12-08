import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { API_BASE_URL } from "../services/api";
import "./ExpenseManagement.css";
import "./LeaveOvertime.css";

const dateLabel = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "—";
const dateTimeLabel = (value) => value ? new Date(value).toLocaleString("en-IN") : "—";
const statusClass = (status) => String(status || "").toLowerCase();

export default function AdminLeaveOvertime({ kind }) {
  const isLeave = kind === "leave";
  const apiPath = isLeave ? "/leave-requests" : "/overtime-requests";
  const routePath = isLeave ? "/members/leave-requests" : "/members/overtime-requests";
  const { id } = useParams();
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [members, setMembers] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [detail, setDetail] = useState(null);
  const [filters, setFilters] = useState({ employeeId: "", leaveTypeId: "", status: "", period: "", fromDate: "", toDate: "", search: "" });
  const [comments, setComments] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/auth/users")
      .then((res) => setMembers((res.data.users || []).filter((user) => ["MEMBER", "ESTIMATOR"].includes(user.role))))
      .catch((err) => setError(err.response?.data?.message || "Unable to load employee list."));
    if (isLeave) {
      api.get("/leave-types")
        .then((res) => setLeaveTypes(res.data.leaveTypes || []))
        .catch((err) => setError(err.response?.data?.message || "Unable to load leave types."));
    }
  }, [isLeave]);

  useEffect(() => {
    if (id) {
      setDetail(null);
      setError("");
      setComments("");
      setLoading(true);
      api.get(`${apiPath}/${id}`)
        .then((res) => setDetail(res.data.request))
        .catch((err) => setError(err.response?.data?.message || "Unable to load request."))
        .finally(() => setLoading(false));
      return;
    }
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    setLoading(true);
    api.get(`${apiPath}/all?${params.toString()}`)
      .then((res) => setRequests(res.data.requests || []))
      .catch((err) => setError(err.response?.data?.message || "Unable to load requests."))
      .finally(() => setLoading(false));
  }, [apiPath, filters, id]);

  const review = async (decision) => {
    if (decision === "REJECTED" && !comments.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await api.post(`${apiPath}/${id}/review`, { decision, comments });
      setDetail(res.data.request);
      setComments("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to review request.");
    } finally {
      setLoading(false);
    }
  };

  if (id) {
    return <div className="expense-page">
      <div className="expense-header"><div><div className="expense-eyebrow">Members Management · Review</div><h1>{detail ? (isLeave ? `${detail.leaveTypeName} request` : "Overtime request") : "Request details"}</h1></div><button type="button" className="expense-btn" onClick={() => navigate(routePath)}>Back to requests</button></div>
      {error && <div className="expense-card expense-error" role="alert">{error}</div>}
      {loading && !detail && <div className="expense-card">Loading request...</div>}
      {detail && <AdminRequestDetail detail={detail} isLeave={isLeave} comments={comments} setComments={setComments} review={review} loading={loading} />}
    </div>;
  }

  return <div className="expense-page">
    <div className="expense-header"><div><div className="expense-eyebrow">Members Management · Approvals</div><h1>{isLeave ? "Leave Requests" : "Overtime Requests"}</h1></div>{isLeave && <button type="button" className="expense-btn" onClick={() => navigate("/members/leave-types")}>Manage Leave Types</button>}</div>
    {error && <div className="expense-card expense-error" role="alert">{error}</div>}
    <div className="expense-card">
      <div className="expense-filters">
        <div className="expense-filter"><label htmlFor="admin-request-search">Search</label><input id="admin-request-search" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Employee or request details" /></div>
        <div className="expense-filter"><label htmlFor="admin-request-employee">Employee</label><select id="admin-request-employee" value={filters.employeeId} onChange={(e) => setFilters({ ...filters, employeeId: e.target.value })}><option value="">All employees</option>{members.map((user) => <option key={user.id} value={user.id}>{user.name} · {user.role}</option>)}</select></div>
        {isLeave && <div className="expense-filter"><label htmlFor="admin-request-type">Leave type</label><select id="admin-request-type" value={filters.leaveTypeId} onChange={(e) => setFilters({ ...filters, leaveTypeId: e.target.value })}><option value="">All leave types</option>{leaveTypes.map((type) => <option key={type.id} value={type.id}>{type.name}{type.isActive ? "" : " (Inactive)"}</option>)}</select></div>}
        <div className="expense-filter"><label htmlFor="admin-request-status">Status</label><select id="admin-request-status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></div>
        <div className="expense-filter"><label htmlFor="admin-request-period">Period</label><select id="admin-request-period" value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value, fromDate: "", toDate: "" })}><option value="">All time</option><option value="week">This week</option><option value="month">This month</option></select></div>
        <div className="expense-filter"><label htmlFor="admin-request-from">From</label><input id="admin-request-from" type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value, period: "" })} /></div>
        <div className="expense-filter"><label htmlFor="admin-request-to">To</label><input id="admin-request-to" type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value, period: "" })} /></div>
      </div>
    </div>
    <div className="expense-card">
      {loading ? <p>Loading requests...</p> : <>
        <div className="expense-table-wrap"><AdminRequestTable requests={requests} isLeave={isLeave} onOpen={(requestId) => navigate(`${routePath}/${requestId}`)} /></div>
        <div className="expense-mobile-list">{requests.map((request) => <article className="expense-mobile-item" key={request.id}><div className="expense-mobile-item-row"><strong>{request.employeeName}</strong><span className={`expense-status ${statusClass(request.status)}`}>{request.status}</span></div><div className="expense-mobile-item-row"><span>{isLeave ? `${request.leaveTypeName} · ${dateLabel(request.startDate)} – ${dateLabel(request.endDate)}` : dateLabel(request.overtimeDate)}</span><strong>{isLeave ? `${request.daysRequested} day(s)` : `${request.hours} hours`}</strong></div><div className="request-mobile-submitted">Submitted {dateTimeLabel(request.submittedAt)}</div><p>{request.reason}</p><button type="button" className="expense-btn" onClick={() => navigate(`${routePath}/${request.id}`)}>View / Review</button></article>)}</div>
        {!requests.length && <p className="request-muted">No requests match these filters.</p>}
      </>}
    </div>
  </div>;
}

function AdminRequestTable({ requests, isLeave, onOpen }) {
  return <table className="expense-table request-table"><thead><tr><th>Employee</th>{isLeave ? <><th>Leave type</th><th>Start</th><th>End</th><th>Days</th></> : <><th>Overtime date</th><th>Hours</th></>}<th>Reason</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>{requests.map((request) => <tr key={request.id}><td>{request.employeeName}</td>{isLeave ? <><td>{request.leaveTypeName}</td><td>{dateLabel(request.startDate)}</td><td>{dateLabel(request.endDate)}</td><td>{request.daysRequested}</td></> : <><td>{dateLabel(request.overtimeDate)}</td><td>{request.hours}</td></>}<td className="request-reason-cell">{request.reason}</td><td>{dateTimeLabel(request.submittedAt)}</td><td><span className={`expense-status ${statusClass(request.status)}`}>{request.status}</span></td><td><button type="button" className="expense-btn" onClick={() => onOpen(request.id)}>Review</button></td></tr>)}</tbody></table>;
}

function AdminRequestDetail({ detail, isLeave, comments, setComments, review, loading }) {
  const requestPath = isLeave ? "/leave-requests" : "/overtime-requests";
  return <>
    <div className="expense-card expense-detail-grid">
      <dl><dt>Employee</dt><dd>{detail.employeeName}</dd></dl>
      <dl><dt>Account</dt><dd>{detail.employee?.email || detail.employeeEmail}</dd></dl>
      <dl><dt>Role / designation</dt><dd>{detail.employee?.role || "Employee"} · {detail.employee?.designation || "—"}</dd></dl>
      {isLeave ? <>
        <dl><dt>Leave type</dt><dd>{detail.leaveTypeName}</dd></dl>
        <dl><dt>Date range</dt><dd>{dateLabel(detail.startDate)} – {dateLabel(detail.endDate)}</dd></dl>
        <dl><dt>Days requested</dt><dd>{detail.daysRequested} calendar day(s)</dd></dl>
      </> : <>
        <dl><dt>Overtime date</dt><dd>{dateLabel(detail.overtimeDate)}</dd></dl>
        <dl><dt>Hours requested</dt><dd>{detail.hours}</dd></dl>
      </>}
      <dl><dt>Submitted</dt><dd>{dateTimeLabel(detail.submittedAt)}</dd></dl>
      <dl><dt>Status</dt><dd><span className={`expense-status ${statusClass(detail.status)}`}>{detail.status}</span></dd></dl>
      <dl className="request-detail-wide"><dt>{isLeave ? "Reason" : "Reason / work performed"}</dt><dd>{detail.reason}</dd></dl>
    </div>
    <div className="expense-card"><h3>Supporting attachments</h3>{detail.attachments?.length ? detail.attachments.map((file) => {
      const token = localStorage.getItem("estimate-builder-session");
      return <a className="expense-attachment" key={file.id} href={`${API_BASE_URL}${requestPath}/attachments/${file.id}?token=${encodeURIComponent(token || "")}`} target="_blank" rel="noreferrer">{file.originalName}</a>;
    }) : <span className="request-muted">No attachments.</span>}</div>
    {detail.status === "PENDING" && <div className="expense-card expense-review-box">
      <h3>Review request</h3><label htmlFor="request-review-comments">Comments (required for rejection)</label><textarea id="request-review-comments" value={comments} onChange={(e) => setComments(e.target.value)} />
      <div className="expense-actions"><button type="button" className="expense-btn danger" disabled={loading} onClick={() => review("REJECTED")}>Reject</button><button type="button" className="expense-btn primary" disabled={loading} onClick={() => review("APPROVED")}>Approve</button></div>
    </div>}
    <div className="expense-card"><h3>Approval and status history</h3>{detail.actions?.map((action) => <div className="request-history-row" key={action.id}><div><strong>{action.action}</strong><span>{action.actor?.name || action.actorName} · {dateTimeLabel(action.createdAt)}</span></div>{action.comments && <p>{action.comments}</p>}</div>)}</div>
    {detail.reviewComments && <div className="expense-card"><h3>Review comments</h3><p>{detail.reviewComments}</p><small>{detail.reviewer?.name ? `Reviewed by ${detail.reviewer.name}` : ""}{detail.reviewedAt ? ` · ${dateTimeLabel(detail.reviewedAt)}` : ""}</small></div>}
  </>;
}
