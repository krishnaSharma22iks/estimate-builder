import { useEffect, useMemo, useState } from "react";
import "./SalesTeam.css";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import { useAuth } from "../contexts/useAuth";

const SALES_TEAM_API = `${API_BASE_URL}/sales-team`;

function SalesTeam() {
  const { isSuperAdmin } = useAuth();
  const [salespeople, setSalespeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: "", mobile: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchSalespeople = async () => {
    try {
      setLoading(true);
      const response = await fetch(SALES_TEAM_API);
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to load the sales team");
      }
      setSalespeople(Array.isArray(data) ? data : []);
      setError("");
    } catch (fetchError) {
      setError(fetchError.message || "Failed to load the sales team.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSalespeople();
  }, []);

  const filteredSalespeople = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return salespeople;

    return salespeople.filter((person) =>
      `${person.name} ${person.mobile}`.toLowerCase().includes(query)
    );
  }, [salespeople, search]);

  const resetForm = () => {
    setEditingId(null);
    setForm({ name: "", mobile: "" });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const response = await fetch(
        editingId ? `${SALES_TEAM_API}/${editingId}` : SALES_TEAM_API,
        {
          method: editingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to save salesperson");
      }

      setSuccess(editingId ? "Salesperson updated." : "Salesperson added.");
      resetForm();
      await fetchSalespeople();
    } catch (saveError) {
      setError(saveError.message || "Failed to save salesperson.");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (person) => {
    setEditingId(person.id);
    setForm({ name: person.name, mobile: person.mobile });
    setError("");
    setSuccess("");
  };

  const handleDelete = async (person) => {
    if (!window.confirm(`Delete ${person.name} from the sales team?`)) return;

    setError("");
    setSuccess("");
    try {
      const response = await fetch(`${SALES_TEAM_API}/${person.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || "Failed to delete salesperson");
      }
      if (editingId === person.id) resetForm();
      setSuccess("Salesperson deleted. Existing quotations are unchanged.");
      await fetchSalespeople();
    } catch (deleteError) {
      setError(deleteError.message || "Failed to delete salesperson.");
    }
  };

  return (
    <div className="sales-team-page">
      <div className="sales-team-header">
        <div>
          <span className="sales-team-eyebrow">PEOPLE</span>
          <h2>Sales Team</h2>
          <p>{isSuperAdmin ? "Manage the people available for quotation signatures." : "View the people available for quotation signatures."}</p>
        </div>
        <div className="sales-team-total" aria-label={`${salespeople.length} team members`}>
          <strong>{salespeople.length}</strong>
          <span>Team members</span>
        </div>
      </div>

      {(error || success) && (
        <div className={`sales-team-alert ${error ? "is-error" : "is-success"}`} role="status">
          <span>{error || success}</span>
          <button type="button" onClick={() => { setError(""); setSuccess(""); }} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      {isSuperAdmin && <section className="sales-team-editor" aria-labelledby="sales-team-form-title">
        <div className="sales-team-section-heading">
          <div className="sales-team-mark">{editingId ? "✎" : "+"}</div>
          <div>
            <h3 id="sales-team-form-title">{editingId ? "Edit salesperson" : "Add salesperson"}</h3>
            <p>Name and mobile number appear on the quotation signature.</p>
          </div>
        </div>

        <form className="sales-team-form" onSubmit={handleSubmit}>
          <label>
            <span>Salesperson Name</span>
            <input
              autoComplete="name"
              maxLength={120}
              required
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Enter salesperson name"
            />
          </label>
          <label>
            <span>Mobile Number</span>
            <input
              autoComplete="tel"
              required
              value={form.mobile}
              onChange={(event) => setForm((current) => ({ ...current, mobile: event.target.value }))}
              placeholder="Enter 10-digit mobile numberc"
            />
          </label>
          <div className="sales-team-form-actions">
            {editingId && (
              <button className="sales-team-cancel" type="button" onClick={resetForm}>
                Cancel
              </button>
            )}
            <button className="sales-team-submit" type="submit" disabled={saving}>
              {saving ? "Saving..." : editingId ? "Save changes" : "Add salesperson"}
            </button>
          </div>
        </form>
      </section>}

      <section className="sales-team-directory" aria-labelledby="sales-team-directory-title">
        <div className="sales-team-directory-heading">
          <div>
            <h3 id="sales-team-directory-title">Team directory</h3>
            <p>{filteredSalespeople.length} {filteredSalespeople.length === 1 ? "person" : "people"}</p>
          </div>
          <label className="sales-team-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or mobile"
              aria-label="Search salespeople by name or mobile number"
            />
          </label>
        </div>

        <div className="sales-team-table-wrap">
          <table className="sales-team-table">
            <thead>
              <tr>
                <th>Salesperson Name</th>
                <th>Mobile Number</th>
                {isSuperAdmin && <th className="sales-team-actions-heading">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="sales-team-empty" colSpan={isSuperAdmin ? 3 : 2}>Loading sales team...</td></tr>
              ) : filteredSalespeople.length ? (
                filteredSalespeople.map((person) => (
                  <tr key={person.id}>
                    <td>
                      <div className="sales-team-person">
                        <span className="sales-team-avatar">{person.name.trim().charAt(0).toUpperCase()}</span>
                        <strong>{person.name}</strong>
                      </div>
                    </td>
                    <td className="sales-team-mobile">{person.mobile}</td>
                    {isSuperAdmin && <td>
                      <div className="sales-team-row-actions">
                        <button type="button" onClick={() => handleEdit(person)} aria-label={`Edit ${person.name}`}>
                          Edit
                        </button>
                        <button type="button" onClick={() => handleDelete(person)} aria-label={`Delete ${person.name}`}>
                          Delete
                        </button>
                      </div>
                    </td>}
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="sales-team-empty" colSpan={isSuperAdmin ? 3 : 2}>
                    {search ? "No salespeople match this search." : isSuperAdmin ? "No salespeople yet. Add the first team member above." : "No salespeople yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default SalesTeam;