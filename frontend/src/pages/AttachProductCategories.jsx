import { useCallback, useEffect, useState } from "react";
import { apiFetch, API_BASE_URL } from "../services/api";
import "./AttachProductCategories.css";

const CATEGORY_API = `${API_BASE_URL}/attach-product-categories`;
const EMPTY_FORM = { name: "", modelNumber: "", description: "" };

export default function AttachProductCategories() {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchCategories = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const response = await apiFetch(CATEGORY_API);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Failed to fetch Attach Product categories");
      }
      setCategories(Array.isArray(data) ? data : []);
    } catch (fetchError) {
      console.error("Fetch Attach Product categories error:", fetchError);
      setError(fetchError.message || "Failed to fetch Attach Product categories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setError("Category Name is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setSuccess("");
      const response = await apiFetch(
        editingId ? `${CATEGORY_API}/${editingId}` : CATEGORY_API,
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            modelNumber: form.modelNumber.trim(),
            description: form.description.trim(),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Failed to save Attach Product category");
      }

      setSuccess(
        editingId
          ? "Attach Product category updated."
          : "Attach Product category created."
      );
      resetForm();
      await fetchCategories();
    } catch (saveError) {
      console.error("Save Attach Product category error:", saveError);
      setError(saveError.message || "Failed to save Attach Product category.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (category) => {
    setEditingId(category.id);
    setForm({
      name: category.name || "",
      modelNumber: category.modelNumber || "",
      description: category.description || "",
    });
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (category) => {
    const firstConfirmation = window.confirm(
      `Delete Attach Product category "${category.name}"?`
    );
    if (!firstConfirmation) return;

    const secondConfirmation = window.confirm(
      "Confirm deletion. This cannot be undone. Categories assigned to Attach Products will be protected."
    );
    if (!secondConfirmation) return;

    try {
      setError("");
      setSuccess("");
      const response = await apiFetch(`${CATEGORY_API}/${category.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || "Failed to delete Attach Product category");
      }
      setSuccess(data?.message || "Attach Product category deleted.");
      if (editingId === category.id) resetForm();
      await fetchCategories();
    } catch (deleteError) {
      console.error("Delete Attach Product category error:", deleteError);
      setError(deleteError.message || "Failed to delete Attach Product category.");
    }
  };

  return (
    <main className="attach-category-page">
      <header className="attach-category-header">
        <div>
          <span>ATTACH PRODUCT MASTER</span>
          <h1>Attach Product Categories</h1>
          <p>Manage categories and model details independently from Main Products.</p>
        </div>
      </header>

      {error && (
        <div className="attach-category-alert error" role="alert">
          {error}
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {success && (
        <div className="attach-category-alert success" role="status">
          {success}
          <button type="button" onClick={() => setSuccess("")} aria-label="Dismiss success">
            ×
          </button>
        </div>
      )}

      <form className="attach-category-form" onSubmit={handleSubmit}>
        <h2>{editingId ? "Edit Category" : "Create Category"}</h2>
        <div className="attach-category-fields">
          <label>
            Category Name <span>*</span>
            <input
              required
              value={form.name}
              onChange={(event) =>
                setForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="CNC Plasma"
            />
          </label>
          <label>
            Model Number
            <input
              value={form.modelNumber}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  modelNumber: event.target.value,
                }))
              }
              placeholder="Optional category model"
            />
          </label>
          <label className="attach-category-description">
            Short Description
            <textarea
              rows="3"
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="Short category description"
            />
          </label>
        </div>
        <div className="attach-category-form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : editingId ? "Save Changes" : "Create Category"}
          </button>
          {editingId && (
            <button type="button" className="secondary" onClick={resetForm}>
              Cancel
            </button>
          )}
        </div>
      </form>

      <section className="attach-category-list">
        <div className="attach-category-list-heading">
          <div>
            <h2>Attach Product Categories</h2>
            <p>{categories.length} categories</p>
          </div>
          <button type="button" onClick={fetchCategories} disabled={loading}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="attach-category-empty">Loading categories...</div>
        ) : categories.length === 0 ? (
          <div className="attach-category-empty">No Attach Product categories yet.</div>
        ) : (
          <div className="attach-category-table-wrap">
            <table className="attach-category-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th>Model Number</th>
                  <th>Short Description</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((category) => (
                  <tr key={category.id}>
                    <td>{category.name}</td>
                    <td>{category.modelNumber || "—"}</td>
                    <td>{category.description || "—"}</td>
                    <td>
                      <div className="attach-category-actions">
                        <button type="button" onClick={() => handleEdit(category)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="delete"
                          onClick={() => handleDelete(category)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
