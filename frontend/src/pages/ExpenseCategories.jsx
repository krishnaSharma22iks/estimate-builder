import { useEffect, useState } from "react";
import api from "../services/api";
import "./ExpenseManagement.css";

export default function ExpenseCategories() {
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ name: "", description: "" });
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = async () => {
    const res = await api.get("/expenses/categories");
    setCategories(res.data.categories || []);
  };
  useEffect(() => { load().catch(() => setError("Unable to load categories.")); }, []);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    try {
      if (editing) {
        await api.patch(`/expenses/categories/${editing.id}`, form);
        setSuccess("Category updated.");
      } else {
        await api.post("/expenses/categories", form);
        setSuccess("Category created.");
      }
      setForm({ name: "", description: "" });
      setEditing(null);
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save category.");
    }
  };

  const toggle = async (category) => {
    try {
      await api.patch(`/expenses/categories/${category.id}`, { isActive: !category.isActive });
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update category.");
    }
  };

  const remove = async (category) => {
    if (!window.confirm(`Delete "${category.name}"?`)) return;
    try {
      await api.delete(`/expenses/categories/${category.id}`);
      setSuccess("Category deleted.");
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete category.");
    }
  };

  const filtered = categories.filter((category) => `${category.name} ${category.description || ""}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="expense-page">
      <div className="expense-header"><div><div className="expense-eyebrow">Members Management</div><h1>Expense Categories</h1></div></div>
      {error && <div className="expense-card expense-error">{error}</div>}
      {success && <div className="expense-card expense-success">{success}</div>}
      <form className="expense-card" onSubmit={submit}>
        <div className="expense-grid">
          <div className="expense-field"><label>Category name</label><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div className="expense-field"><label>Description (optional)</label><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
        </div>
        <div className="expense-actions">{editing && <button type="button" className="expense-btn" onClick={() => { setEditing(null); setForm({ name: "", description: "" }); }}>Cancel</button>}<button type="submit" className="expense-btn primary">{editing ? "Save Changes" : "Create Category"}</button></div>
      </form>
      <div className="expense-card">
        <div className="expense-filter"><label>Search categories</label><input value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="expense-table-wrap"><table className="expense-table"><thead><tr><th>Name</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map((category) => <tr key={category.id}><td>{category.name}</td><td>{category.description || "—"}</td><td><span className={`expense-status ${category.isActive ? "approved" : "rejected"}`}>{category.isActive ? "ACTIVE" : "INACTIVE"}</span></td><td><button className="expense-btn" onClick={() => { setEditing(category); setForm({ name: category.name, description: category.description || "" }); }}>Edit</button> <button className="expense-btn" onClick={() => toggle(category)}>{category.isActive ? "Deactivate" : "Activate"}</button> <button className="expense-btn" onClick={() => remove(category)}>Delete</button></td></tr>)}</tbody></table></div>
      </div>
    </div>
  );
}
