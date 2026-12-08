import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { API_BASE_URL } from "../services/api";
import "./ExpenseManagement.css";

const statusClass = (status) => String(status || "").toLowerCase();
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminExpenses() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ pendingClaims: 0, approvedAmount: 0, rejectedClaims: 0 });
  const [categories, setCategories] = useState([]);
  const [members, setMembers] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [comments, setComments] = useState("");
  const [filters, setFilters] = useState({ employeeId: "", categoryId: "", status: "", period: "", fromDate: "", toDate: "", search: "" });

  useEffect(() => {
    api.get("/expenses/categories").then((res) => setCategories(res.data.categories || [])).catch(() => {});
    api.get("/auth/users").then((res) => setMembers((res.data.users || []).filter((user) => user.role === "MEMBER"))).catch(() => {});
  }, []);

  useEffect(() => {
    if (id) {
      setLoading(true);
      api.get(`/expenses/${id}`).then((res) => setDetail(res.data.expense)).catch((err) => setError(err.response?.data?.message || "Unable to load expense")).finally(() => setLoading(false));
      return;
    }
    setLoading(true);
    const params = new URLSearchParams();
    ["employeeId", "categoryId", "status", "period", "fromDate", "toDate"].forEach((key) => { if (filters[key]) params.set(key, filters[key]); });
    api.get(`/expenses/all?${params.toString()}`)
      .then((res) => { setExpenses(res.data.expenses || []); setSummary(res.data.summary || summary); })
      .catch((err) => setError(err.response?.data?.message || "Unable to load expenses"))
      .finally(() => setLoading(false));
  }, [id, filters.employeeId, filters.categoryId, filters.status, filters.period, filters.fromDate, filters.toDate]);

  const visibleExpenses = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    if (!search) return expenses;
    return expenses.filter((expense) => `${expense.employeeName} ${expense.title} ${expense.categoryName}`.toLowerCase().includes(search));
  }, [expenses, filters.search]);

  const exportExcel = async () => {
    const params = new URLSearchParams();
    ["employeeId", "categoryId", "status", "period", "fromDate", "toDate"].forEach((key) => { if (filters[key]) params.set(key, filters[key]); });
    const res = await api.get(`/expenses/export-excel?${params.toString()}`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = "All-Expenses.xlsx";
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const exportEmployeeExcel = async (employeeId) => {
    const params = new URLSearchParams({ employeeId: String(employeeId) });
    const res = await api.get(`/expenses/export-excel?${params.toString()}`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Employee-Expenses.xlsx";
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const review = async (decision) => {
    if (decision === "REJECTED" && !comments.trim()) return setError("A rejection reason is required.");
    try {
      setLoading(true);
      setError("");
      const res = await api.post(`/expenses/${id}/review`, { decision, comments });
      setDetail(res.data.expense);
      setComments("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to review expense.");
    } finally {
      setLoading(false);
    }
  };

  if (id) {
    return (
      <div className="expense-page">
        <div className="expense-header"><div><div className="expense-eyebrow">Employee expense</div><h1>{detail?.title || "Loading..."}</h1></div><div className="expense-actions">{detail?.employeeId && <button className="expense-btn" onClick={() => exportEmployeeExcel(detail.employeeId)}>Export Employee History</button>}<button className="expense-btn" onClick={() => navigate("/members/expenses")}>Back to all expenses</button></div></div>
        {error && <div className="expense-card expense-error">{error}</div>}
        {loading && <div className="expense-card">Loading...</div>}
        {detail && <AdminExpenseDetail expense={detail} comments={comments} setComments={setComments} review={review} loading={loading} />}
      </div>
    );
  }

  return (
    <div className="expense-page">
      <div className="expense-header"><div><div className="expense-eyebrow">Members Management</div><h1>All Expenses</h1></div><button className="expense-btn" onClick={() => navigate("/members/expense-categories")}>Manage Categories</button></div>
      <div className="expense-summary-grid">
        <div className="expense-stat"><span>Pending Claims</span><strong>{summary.pendingClaims}</strong></div>
        <div className="expense-stat"><span>Approved Amount</span><strong>{money(summary.approvedAmount)}</strong></div>
        <div className="expense-stat"><span>Rejected Claims</span><strong>{summary.rejectedClaims}</strong></div>
      </div>
      {error && <div className="expense-card expense-error">{error}</div>}
      <div className="expense-card">
        <div className="expense-filters">
          <div className="expense-filter"><label>Search</label><input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Employee or title" /></div>
          <div className="expense-filter"><label>Employee</label><select value={filters.employeeId} onChange={(e) => setFilters({ ...filters, employeeId: e.target.value })}><option value="">All employees</option>{members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></div>
          <div className="expense-filter"><label>Category</label><select value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
          <div className="expense-filter"><label>Status</label><select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option></select></div>
          <div className="expense-filter"><label>Period</label><select value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value })}><option value="">All time</option><option value="week">This week</option><option value="month">This month</option></select></div>
          <div className="expense-filter"><label>From</label><input type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value, period: "" })} /></div>
          <div className="expense-filter"><label>To</label><input type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value, period: "" })} /></div>
          <button type="button" className="expense-btn" onClick={exportExcel}>Export Excel</button>
        </div>
      </div>
      <div className="expense-card">
        {loading ? <p>Loading...</p> : (
          <>
            <div className="expense-table-wrap"><table className="expense-table"><thead><tr><th>Employee</th><th>Date</th><th>Title</th><th>Category</th><th>Total</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>{visibleExpenses.map((expense) => <tr key={expense.id}><td>{expense.employeeName}</td><td>{new Date(expense.expenseDate).toLocaleDateString("en-IN")}</td><td>{expense.title}</td><td>{expense.categoryName}</td><td>{money(expense.totalAmount)}</td><td>{new Date(expense.submittedAt).toLocaleDateString("en-IN")}</td><td><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></td><td><button className="expense-btn" onClick={() => navigate(`/members/expenses/${expense.id}`)}>Review</button></td></tr>)}</tbody></table></div>
            <div className="expense-mobile-list">{visibleExpenses.map((expense) => <div className="expense-mobile-item" key={expense.id}><div className="expense-mobile-item-row"><strong>{expense.employeeName}</strong><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></div><div className="expense-mobile-item-row"><span>{expense.title}</span><strong>{money(expense.totalAmount)}</strong></div><button className="expense-btn" onClick={() => navigate(`/members/expenses/${expense.id}`)}>View / Review</button></div>)}</div>
          </>
        )}
      </div>
    </div>
  );
}

function AdminExpenseDetail({ expense, comments, setComments, review, loading }) {
  return (
    <>
      <div className="expense-card expense-detail-grid">
        <dl><dt>Employee</dt><dd>{expense.employeeName}</dd></dl>
        <dl><dt>Account email</dt><dd>{expense.employee?.email || expense.employeeEmail}</dd></dl>
        <dl><dt>Phone / designation</dt><dd>{expense.employee?.phone || "—"} · {expense.employee?.designation || "—"}</dd></dl>
        <dl><dt>Expense date</dt><dd>{new Date(expense.expenseDate).toLocaleDateString("en-IN")}</dd></dl>
        <dl><dt>Submission date</dt><dd>{new Date(expense.submittedAt).toLocaleString("en-IN")}</dd></dl>
        <dl><dt>Category</dt><dd>{expense.categoryName}</dd></dl>
        <dl><dt>Status</dt><dd><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></dd></dl>
      </div>
      <div className="expense-card"><h3>Claim</h3><p>{expense.description || "—"}</p><div className="expense-table-wrap"><table className="expense-table"><thead><tr><th>Description</th><th>Amount</th><th>Tax</th><th>Total</th></tr></thead><tbody>{expense.lineItems.map((item) => <tr key={item.id}><td>{item.description}</td><td>{money(item.amount)}</td><td>{item.taxRate}% ({money(item.taxAmount)})</td><td>{money(item.totalAmount)}</td></tr>)}</tbody></table></div><div className="expense-total">Subtotal {money(expense.subtotal)} · Tax {money(expense.taxAmount)} · <strong>{money(expense.totalAmount)}</strong></div></div>
      <div className="expense-card"><h3>Receipts / bills</h3>{expense.attachments?.length ? expense.attachments.map((item) => {
        const token = localStorage.getItem("estimate-builder-session");
        return <a className="expense-attachment" key={item.id} href={`${API_BASE_URL}/expenses/attachments/${item.id}?token=${encodeURIComponent(token || "")}`} target="_blank" rel="noreferrer">{item.originalName}</a>;
      }) : "No attachments"}</div>
      {expense.status === "PENDING" ? (
        <div className="expense-card expense-review-box"><h3>Review decision</h3><label>Comments or rejection reason</label><textarea value={comments} onChange={(e) => setComments(e.target.value)} /><div className="expense-actions"><button className="expense-btn danger" disabled={loading} onClick={() => review("REJECTED")}>Reject</button><button className="expense-btn primary" disabled={loading} onClick={() => review("APPROVED")}>Approve</button></div></div>
      ) : (
        <div className="expense-card"><h3>Review result</h3><p>{expense.reviewComments || "No review comments."}</p>{expense.reviewer && <small>By {expense.reviewer.name} · {expense.reviewedAt ? new Date(expense.reviewedAt).toLocaleString("en-IN") : ""}</small>}</div>
      )}
    </>
  );
}
