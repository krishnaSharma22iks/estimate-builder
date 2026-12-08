import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import api, { API_BASE_URL } from "../services/api";
import "./ExpenseManagement.css";

const emptyItem = () => ({ description: "", amount: "", taxRate: "0" });
const statusClass = (status) => String(status || "").toLowerCase();
const money = (value) => `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EmployeeExpenses() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState(location.pathname.endsWith("/create") ? "create" : "history");
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filters, setFilters] = useState({ period: "", status: "", categoryId: "", fromDate: "", toDate: "" });
  const [form, setForm] = useState({
    title: "",
    categoryId: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    description: "",
    items: [emptyItem()],
  });
  const [files, setFiles] = useState([]);

  useEffect(() => {
    if (!id) setTab(location.pathname.endsWith("/create") ? "create" : "history");
  }, [id, location.pathname]);

  const totals = useMemo(() => form.items.reduce((sum, item) => {
    const amount = Number(item.amount || 0);
    const tax = amount * Number(item.taxRate || 0) / 100;
    return { subtotal: sum.subtotal + amount, tax: sum.tax + tax };
  }, { subtotal: 0, tax: 0 }), [form.items]);

  useEffect(() => {
    api.get("/expenses/categories?activeOnly=true")
      .then((res) => setCategories(res.data.categories || []))
      .catch(() => setError("Unable to load expense categories."));
  }, []);

  useEffect(() => {
    if (id) {
      setLoading(true);
      api.get(`/expenses/${id}`)
        .then((res) => setDetail(res.data.expense))
        .catch((err) => setError(err.response?.data?.message || "Unable to load expense."))
        .finally(() => setLoading(false));
    }
  }, [id]);

  useEffect(() => {
    if (!id) {
      setLoading(true);
      const params = new URLSearchParams();
      Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
      api.get(`/expenses/my?${params.toString()}`)
        .then((res) => setExpenses(res.data.expenses || []))
        .catch((err) => setError(err.response?.data?.message || "Unable to load expenses."))
        .finally(() => setLoading(false));
    }
  }, [filters, id]);

  const updateItem = (index, field, value) => {
    setForm((prev) => ({ ...prev, items: prev.items.map((item, i) => i === index ? { ...item, [field]: value } : item) }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!form.categoryId) return setError("Select an expense category.");
    if (!form.items.every((item) => item.description.trim() && Number(item.amount) > 0)) return setError("Complete each line item with a description and positive amount.");
    const formData = new FormData();
    formData.append("title", form.title);
    formData.append("categoryId", form.categoryId);
    formData.append("expenseDate", form.expenseDate);
    formData.append("description", form.description);
    formData.append("items", JSON.stringify(form.items.map((item) => ({
      description: item.description,
      amount: Number(item.amount),
      taxRate: Number(item.taxRate || 0),
    }))));
    files.forEach((file) => formData.append("attachments", file));
    try {
      setLoading(true);
      await api.post("/expenses", formData);
      setSuccess("Expense submitted for review.");
      setForm({ title: "", categoryId: "", expenseDate: new Date().toISOString().slice(0, 10), description: "", items: [emptyItem()] });
      setFiles([]);
      setTab("history");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to submit expense.");
    } finally {
      setLoading(false);
    }
  };

  const exportExcel = async () => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    const res = await api.get(`/expenses/export-excel?${params.toString()}`, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.download = "My-Expenses.xlsx";
    link.click();
    window.URL.revokeObjectURL(url);
  };

  if (id) {
    return (
      <div className="expense-page">
        <div className="expense-header">
          <div><div className="expense-eyebrow">Expense details</div><h1>{detail?.title || "Loading..."}</h1></div>
          <button className="expense-btn" onClick={() => navigate("/member/expenses")}>Back to expenses</button>
        </div>
        {loading && <div className="expense-card">Loading...</div>}
        {detail && <ExpenseDetail expense={detail} />}
      </div>
    );
  }

  return (
    <div className="expense-page">
      <div className="expense-header">
        <div><div className="expense-eyebrow">Employee Services</div><h1>Expense Management</h1></div>
      </div>
      {error && <div className="expense-card expense-error">{error}</div>}
      {success && <div className="expense-card expense-success">{success}</div>}
      <div className="expense-tabs">
        <button type="button" className={`expense-tab ${tab === "create" ? "active" : ""}`} onClick={() => setTab("create")}>Create Expense</button>
        <button type="button" className={`expense-tab ${tab === "history" ? "active" : ""}`} onClick={() => setTab("history")}>My Expenses</button>
      </div>

      {tab === "create" && (
        <form className="expense-card" onSubmit={submit}>
          <div className="expense-grid">
            <div className="expense-field"><label>Expense title / purpose</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></div>
            <div className="expense-field"><label>Expense category</label><select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} required><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
            <div className="expense-field"><label>Expense date</label><input type="date" value={form.expenseDate} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} required /></div>
            <div className="expense-field full"><label>Description / notes</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </div>
          <div className="expense-field full" style={{ marginTop: 14 }}>
            <label>Expense line items</label>
            {form.items.map((item, index) => (
              <div className="expense-line" key={index}>
                <input aria-label="Item description" placeholder="Description" value={item.description} onChange={(e) => updateItem(index, "description", e.target.value)} required />
                <input aria-label="Amount" type="number" min="0.01" step="0.01" placeholder="Amount" value={item.amount} onChange={(e) => updateItem(index, "amount", e.target.value)} required />
                <input aria-label="Tax rate" type="number" min="0" max="100" step="0.01" placeholder="Tax %" value={item.taxRate} onChange={(e) => updateItem(index, "taxRate", e.target.value)} />
                <input aria-label="Line total" readOnly value={money((Number(item.amount || 0) * (1 + Number(item.taxRate || 0) / 100)))} />
                <button type="button" className="expense-remove" aria-label="Remove line" onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== index) })} disabled={form.items.length === 1}>−</button>
              </div>
            ))}
            <button type="button" className="expense-btn" onClick={() => setForm({ ...form, items: [...form.items, emptyItem()] })}>＋ Add Item</button>
          </div>
          <div className="expense-field full" style={{ marginTop: 14 }}>
            <label>Receipt or bill attachment</label>
            <input type="file" accept=".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx" multiple onChange={(e) => setFiles(Array.from(e.target.files || []))} />
            {files.map((file) => <div key={`${file.name}-${file.size}`}><span>{file.name}</span> <button type="button" className="expense-btn" onClick={() => setFiles((prev) => prev.filter((item) => item !== file))}>Remove</button></div>)}
          </div>
          <div className="expense-total">Subtotal {money(totals.subtotal)} · Tax {money(totals.tax)} · <strong>{money(totals.subtotal + totals.tax)}</strong></div>
          <div className="expense-actions"><button type="button" className="expense-btn" onClick={() => setTab("history")}>Cancel</button><button type="submit" className="expense-btn primary" disabled={loading}>{loading ? "Submitting..." : "Submit Expense"}</button></div>
        </form>
      )}

      {tab === "history" && (
        <div className="expense-card">
          <div className="expense-filters">
            <div className="expense-filter"><label>Period</label><select value={filters.period} onChange={(e) => setFilters({ ...filters, period: e.target.value })}><option value="">All time</option><option value="week">This week</option><option value="month">This month</option></select></div>
            <div className="expense-filter"><label>Status</label><select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option><option>PENDING</option><option>APPROVED</option><option>REJECTED</option></select></div>
            <div className="expense-filter"><label>Category</label><select value={filters.categoryId} onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></div>
            <div className="expense-filter"><label>From</label><input type="date" value={filters.fromDate} onChange={(e) => setFilters({ ...filters, fromDate: e.target.value, period: "" })} /></div>
            <div className="expense-filter"><label>To</label><input type="date" value={filters.toDate} onChange={(e) => setFilters({ ...filters, toDate: e.target.value, period: "" })} /></div>
            <button type="button" className="expense-btn" onClick={exportExcel}>Export Excel</button>
          </div>
          {loading ? <p>Loading...</p> : (
            <>
              <div className="expense-table-wrap">
                <table className="expense-table"><thead><tr><th>Date</th><th>Title</th><th>Category</th><th>Total</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>{expenses.map((expense) => <tr key={expense.id}><td>{new Date(expense.expenseDate).toLocaleDateString("en-IN")}</td><td>{expense.title}</td><td>{expense.categoryName}</td><td>{money(expense.totalAmount)}</td><td>{new Date(expense.submittedAt).toLocaleDateString("en-IN")}</td><td><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></td><td><button className="expense-btn" onClick={() => navigate(`/member/expenses/${expense.id}`)}>View</button></td></tr>)}</tbody></table>
              </div>
              <div className="expense-mobile-list">{expenses.map((expense) => <div className="expense-mobile-item" key={expense.id}><div className="expense-mobile-item-row"><strong>{expense.title}</strong><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></div><div className="expense-mobile-item-row"><span>{expense.categoryName}</span><strong>{money(expense.totalAmount)}</strong></div><div className="expense-mobile-item-row"><span>{new Date(expense.expenseDate).toLocaleDateString("en-IN")}</span><button className="expense-btn" onClick={() => navigate(`/member/expenses/${expense.id}`)}>View details</button></div></div>)}</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ExpenseDetail({ expense }) {
  return (
    <>
      <div className="expense-card expense-detail-grid">
        <dl><dt>Employee</dt><dd>{expense.employeeName}</dd></dl>
        <dl><dt>Expense date</dt><dd>{new Date(expense.expenseDate).toLocaleDateString("en-IN")}</dd></dl>
        <dl><dt>Category</dt><dd>{expense.categoryName}</dd></dl>
        <dl><dt>Submitted</dt><dd>{new Date(expense.submittedAt).toLocaleString("en-IN")}</dd></dl>
        <dl><dt>Status</dt><dd><span className={`expense-status ${statusClass(expense.status)}`}>{expense.status}</span></dd></dl>
        <dl><dt>Description</dt><dd>{expense.description || "—"}</dd></dl>
      </div>
      <div className="expense-card">
        <h3>Line items</h3>
        <div className="expense-table-wrap"><table className="expense-table"><thead><tr><th>Description</th><th>Amount</th><th>Tax</th><th>Total</th></tr></thead><tbody>{expense.lineItems.map((item) => <tr key={item.id}><td>{item.description}</td><td>{money(item.amount)}</td><td>{item.taxRate}% ({money(item.taxAmount)})</td><td>{money(item.totalAmount)}</td></tr>)}</tbody></table></div>
        <div className="expense-total">Subtotal {money(expense.subtotal)} · Tax {money(expense.taxAmount)} · <strong>{money(expense.totalAmount)}</strong></div>
      </div>
      <div className="expense-card"><h3>Receipts / bills</h3>{expense.attachments?.length ? expense.attachments.map((item) => {
        const token = localStorage.getItem("estimate-builder-session");
        return <a className="expense-attachment" key={item.id} href={`${API_BASE_URL}/expenses/attachments/${item.id}?token=${encodeURIComponent(token || "")}`} target="_blank" rel="noreferrer">{item.originalName}</a>;
      }) : "No attachments"} </div>
      {(expense.status !== "PENDING" || expense.reviewComments) && <div className="expense-card"><h3>Review</h3><p>{expense.reviewComments || "No comments"}</p>{expense.reviewer && <small>Reviewed by {expense.reviewer.name} · {expense.reviewedAt ? new Date(expense.reviewedAt).toLocaleString("en-IN") : ""}</small>}</div>}
    </>
  );
}
