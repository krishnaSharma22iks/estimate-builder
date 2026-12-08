import { useEffect, useState } from "react";
import api from "../services/api";
import "./ExpenseManagement.css";
import "./LeaveOvertime.css";

export default function LeaveTypes() {
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", description: "" });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTypes = async () => {
    const response = await api.get("/leave-types");
    setLeaveTypes(response.data.leaveTypes || []);
  };

  useEffect(() => {
    loadTypes().catch((err) => setError(err.response?.data?.message || "Unable to load leave types."));
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    try {
      if (editing) {
        await api.patch(`/leave-types/${editing.id}`, form);
        setSuccess("Leave type updated.");
      } else {
        await api.post("/leave-types", form);
        setSuccess("Leave type created.");
      }
      setForm({ name: "", description: "" });
      setEditing(null);
      await loadTypes();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save leave type.");
    }
  };

  const setActive = async (type) => {
    setError("");
    try {
      await api.patch(`/leave-types/${type.id}`, { isActive: !type.isActive });
      await loadTypes();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update leave type.");
    }
  };

  const deleteType = async (type) => {
    if (!window.confirm(`Delete "${type.name}"? Types used by requests must be deactivated instead.`)) return;
    setError("");
    try {
      await api.delete(`/leave-types/${type.id}`);
      setSuccess("Leave type deleted.");
      await loadTypes();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete leave type.");
    }
  };

  const filtered = leaveTypes.filter((type) => `${type.name} ${type.description || ""}`.toLowerCase().includes(search.toLowerCase()));

  return <div className="expense-page">
    <div className="expense-header"><div><div className="expense-eyebrow">Members Management</div><h1>Leave Types</h1></div></div>
    <div className="expense-card request-policy-note">No company leave types or leave policy were configured in the existing application. Add the company-approved leave types below; this page does not set balances or quotas.</div>
    {error && <div className="expense-card expense-error" role="alert">{error}</div>}
    {success && <div className="expense-card expense-success" role="status">{success}</div>}
    <form className="expense-card" onSubmit={submit}>
      <div className="expense-grid">
        <div className="expense-field"><label htmlFor="leave-type-name">Leave type name</label><input id="leave-type-name" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
        <div className="expense-field"><label htmlFor="leave-type-description">Description (optional)</label><input id="leave-type-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
      </div>
      <div className="expense-actions">{editing && <button type="button" className="expense-btn" onClick={() => { setEditing(null); setForm({ name: "", description: "" }); }}>Cancel</button>}<button type="submit" className="expense-btn primary">{editing ? "Save Changes" : "Add Leave Type"}</button></div>
    </form>
    <div className="expense-card">
      <div className="expense-filter"><label htmlFor="leave-type-search">Search leave types</label><input id="leave-type-search" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      <div className="expense-table-wrap"><table className="expense-table"><thead><tr><th>Name</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map((type) => <tr key={type.id}><td>{type.name}</td><td>{type.description || "—"}</td><td><span className={`expense-status ${type.isActive ? "approved" : "rejected"}`}>{type.isActive ? "ACTIVE" : "INACTIVE"}</span></td><td><div className="request-table-actions"><button type="button" className="expense-btn" onClick={() => { setEditing(type); setForm({ name: type.name, description: type.description || "" }); }}>Edit</button><button type="button" className="expense-btn" onClick={() => setActive(type)}>{type.isActive ? "Deactivate" : "Activate"}</button><button type="button" className="expense-btn" onClick={() => deleteType(type)}>Delete</button></div></td></tr>)}</tbody></table></div>
      <div className="expense-mobile-list">{filtered.map((type) => <article className="expense-mobile-item" key={type.id}><div className="expense-mobile-item-row"><strong>{type.name}</strong><span className={`expense-status ${type.isActive ? "approved" : "rejected"}`}>{type.isActive ? "ACTIVE" : "INACTIVE"}</span></div><p>{type.description || "—"}</p><div className="request-table-actions"><button type="button" className="expense-btn" onClick={() => { setEditing(type); setForm({ name: type.name, description: type.description || "" }); }}>Edit</button><button type="button" className="expense-btn" onClick={() => setActive(type)}>{type.isActive ? "Deactivate" : "Activate"}</button><button type="button" className="expense-btn" onClick={() => deleteType(type)}>Delete</button></div></article>)}</div>
    </div>
  </div>;
}
