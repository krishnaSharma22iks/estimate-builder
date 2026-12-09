import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import "./Clients.css";

const EMPTY_CLIENT = {
  name: "",
  company: "",
  phone: "",
  email: "",
  gstin: "",
  address: "",
  city: "",
  state: "",
  country: "",
  industry: "",
  notes: "",
};

let nextMachineKey = 0;
const createMachineEntry = () => ({
  key: `client-machine-${++nextMachineKey}`,
  mode: "master",
  categoryId: "",
  productId: "",
  categoryName: "",
  machineName: "",
  model: "",
  quantity: "1",
  quotedPrice: "",
  notes: "",
  details: "",
});

const fields = [
  { name: "name", label: "Client / Contact Person Name", required: true },
  { name: "company", label: "Company Name" },
  { name: "phone", label: "Phone Number", type: "tel" },
  { name: "email", label: "Email Address", type: "email" },
  { name: "gstin", label: "GSTIN" },
  { name: "address", label: "Billing / Company Address", wide: true },
  { name: "city", label: "City" },
  { name: "state", label: "State" },
  { name: "country", label: "Country" },
  { name: "industry", label: "Industry" },
  { name: "notes", label: "Additional Comments / Client Notes", wide: true, multiline: true },
];

export default function ClientForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [values, setValues] = useState(EMPTY_CLIENT);
  const [machineEntries, setMachineEntries] = useState([]);
  const [machineOptions, setMachineOptions] = useState({ products: [], categories: [] });
  const [createdClientId, setCreatedClientId] = useState(null);
  const [file, setFile] = useState(null);
  const [estimateFields, setEstimateFields] = useState({
    estimateNumber: "",
    estimateDate: "",
    notes: "",
  });
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    apiFetch(`${API_BASE_URL}/clients/filters`, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load machine options.");
        if (active) setMachineOptions(data);
      })
      .catch((loadError) => {
        if (active && loadError.name !== "AbortError") {
          setError(loadError.message || "Unable to load machine options.");
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    const controller = new AbortController();
    apiFetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load client.");
        if (active) {
          if (!data.canEdit) {
            navigate(`/clients/${id}`, { replace: true });
            return;
          }
          setValues(Object.fromEntries(
            Object.keys(EMPTY_CLIENT).map((field) => [field, data[field] || ""])
          ));
          setMachineEntries((data.machineEntries || []).map((entry) => ({
            ...createMachineEntry(),
            mode: entry.isManual ? "manual" : "master",
            categoryId: entry.categoryId ? String(entry.categoryId) : "",
            productId: entry.productId ? String(entry.productId) : "",
            categoryName: entry.categoryName || "",
            machineName: entry.machineName || "",
            model: entry.model || "",
            quantity: String(entry.quantity ?? 1),
            quotedPrice: entry.quotedPrice === null ? "" : String(entry.quotedPrice),
            notes: entry.notes || "",
            details: entry.details || "",
          })));
        }
      })
      .catch((loadError) => {
        if (active && loadError.name !== "AbortError") {
          setError(loadError.message || "Unable to load client.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [id, navigate]);

  const updateField = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const updateMachine = (key, changes) => {
    setMachineEntries((current) => current.map((entry) =>
      entry.key === key ? { ...entry, ...changes } : entry
    ));
  };

  const selectCategory = (entry, categoryId) => {
    updateMachine(entry.key, {
      categoryId,
      productId: "",
      machineName: "",
      model: "",
    });
  };

  const selectMachine = (entry, productId) => {
    const product = machineOptions.products.find((item) => String(item.id) === productId);
    updateMachine(entry.key, {
      productId,
      machineName: product?.name || "",
      model: product?.model || "",
    });
  };

  const machineModels = (entry) => {
    const product = machineOptions.products.find((item) => String(item.id) === entry.productId);
    const category = machineOptions.categories.find(
      (item) => String(item.id) === entry.categoryId
    );
    return [...new Set([
      ...(category?.models || []),
      ...(product?.model ? [product.model] : []),
    ])];
  };

  const saveClient = async (event) => {
    event.preventDefault();
    const invalidMachine = machineEntries.find((entry) => {
      const quantity = Number(entry.quantity);
      const priceValid = entry.quotedPrice === "" ||
        (Number.isFinite(Number(entry.quotedPrice)) && Number(entry.quotedPrice) >= 0);
      return (
        (entry.mode === "manual" && (!entry.categoryName.trim() || !entry.machineName.trim())) ||
        (entry.mode === "master" && (!entry.categoryId || !entry.productId)) ||
        !Number.isFinite(quantity) ||
        quantity <= 0 ||
        !priceValid
      );
    });
    if (invalidMachine) {
      setError("Each machine needs a category, machine name, quantity greater than 0, and a valid optional price.");
      return;
    }
    if (file && (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf"))) {
      setError("Only PDF estimate files are supported.");
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      setError("PDF files must be 10 MB or smaller.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const currentId = id || createdClientId;
      const response = await apiFetch(
        `${API_BASE_URL}/clients${currentId ? `/${encodeURIComponent(currentId)}` : ""}`,
        {
          method: currentId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            machineEntries: machineEntries.map(({ key: _key, ...entry }) => entry),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to save client.");
      setCreatedClientId(data.id);
      if (file) {
        const uploadBody = new FormData();
        uploadBody.append("file", file);
        uploadBody.append("estimateNumber", estimateFields.estimateNumber);
        uploadBody.append("estimateDate", estimateFields.estimateDate);
        uploadBody.append("notes", estimateFields.notes);
        const uploadResponse = await apiFetch(`${API_BASE_URL}/clients/${data.id}/external-estimates`, {
          method: "POST",
          body: uploadBody,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok) {
          throw new Error(`Client saved, but the estimate PDF could not be uploaded: ${uploadData.message || "please try again from the client profile."}`);
        }
      }
      navigate(`/clients/${data.id}`, { replace: true });
    } catch (saveError) {
      setError(saveError.message || "Unable to save client.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <main className="clients-page"><p className="clients-message">Loading client details…</p></main>;

  return (
    <main className="clients-page">
      <header className="clients-heading">
        <div>
          <span className="clients-eyebrow">CLIENT MANAGEMENT</span>
          <h2>{id ? "Edit client" : "Add client"}</h2>
          <p>Save contact details once and keep estimates together in one profile.</p>
        </div>
        <Link className="clients-secondary-button" to={id ? `/clients/${id}` : "/clients"}>Cancel</Link>
      </header>

      {error && <div className="clients-alert" role="alert">{error}</div>}

      <form className="client-form clients-panel" onSubmit={saveClient}>
        {fields.map((field) => (
          <label
            className={`client-field ${field.wide ? "wide" : ""}`}
            key={field.name}
            htmlFor={`client-${field.name}`}
          >
            <span>{field.label}{field.required && <b aria-hidden="true"> *</b>}</span>
            {field.multiline ? (
              <textarea
                id={`client-${field.name}`}
                name={field.name}
                value={values[field.name]}
                onChange={updateField}
                rows={4}
                maxLength={5000}
              />
            ) : field.name === "address" ? (
              <textarea
                id={`client-${field.name}`}
                name={field.name}
                value={values[field.name]}
                onChange={updateField}
                rows={3}
                maxLength={1000}
              />
            ) : (
              <input
                id={`client-${field.name}`}
                name={field.name}
                type={field.type || "text"}
                value={values[field.name]}
                onChange={updateField}
                required={field.required}
                maxLength={field.name === "gstin" ? 15 : field.name === "email" ? 254 : undefined}
                autoComplete={field.name === "email" ? "email" : field.name === "phone" ? "tel" : "off"}
              />
            )}
          </label>
        ))}
        <section className="client-machines-form">
          <div className="client-machines-form-heading">
            <div>
              <h3>Machines / Products</h3>
              <p>Record machines discussed or quoted; these entries do not indicate a purchase.</p>
            </div>
            <button
              type="button"
              className="clients-secondary-button"
              onClick={() => setMachineEntries((current) => [...current, createMachineEntry()])}
            >
              ＋ Add Machine
            </button>
          </div>
          {machineEntries.length === 0 ? (
            <p className="client-machine-empty">No machines added yet.</p>
          ) : (
            <div className="client-machine-form-list">
              {machineEntries.map((entry, index) => {
                const productsInCategory = machineOptions.products.filter(
                  (product) => String(product.categoryId) === entry.categoryId
                );
                const models = machineModels(entry);
                return (
                  <article className="client-machine-form-card" key={entry.key}>
                    <div className="client-machine-form-title">
                      <strong>Machine {index + 1}</strong>
                      <button
                        type="button"
                        className="clients-text-button client-remove-machine"
                        onClick={() => setMachineEntries((current) => current.filter((item) => item.key !== entry.key))}
                      >
                        Remove
                      </button>
                    </div>
                    <label className="client-machine-mode">
                      <span>Machine source</span>
                      <select
                        value={entry.mode}
                        onChange={(event) => updateMachine(entry.key, {
                          ...createMachineEntry(),
                          key: entry.key,
                          mode: event.target.value,
                        })}
                      >
                        <option value="master">Select from Product Master</option>
                        <option value="manual">Machine not in Master / Enter Manually</option>
                      </select>
                    </label>

                    {entry.mode === "manual" ? (
                      <div className="client-machine-fields">
                        <label>
                          <span>Machine category *</span>
                          <input
                            value={entry.categoryName}
                            list={`client-categories-${entry.key}`}
                            maxLength={160}
                            required
                            onChange={(event) => updateMachine(entry.key, { categoryName: event.target.value })}
                            placeholder="Enter category"
                          />
                          <datalist id={`client-categories-${entry.key}`}>
                            {machineOptions.categories.map((category) => (
                              <option key={category.id} value={category.name} />
                            ))}
                          </datalist>
                        </label>
                        <label>
                          <span>Machine name *</span>
                          <input
                            value={entry.machineName}
                            maxLength={200}
                            required
                            onChange={(event) => updateMachine(entry.key, { machineName: event.target.value })}
                            placeholder="Enter machine name"
                          />
                        </label>
                        <label>
                          <span>Model number</span>
                          <input
                            value={entry.model}
                            maxLength={160}
                            onChange={(event) => updateMachine(entry.key, { model: event.target.value })}
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="client-machine-fields">
                        <label>
                          <span>Machine category *</span>
                          <select
                            value={entry.categoryId}
                            required
                            onChange={(event) => selectCategory(entry, event.target.value)}
                          >
                            <option value="">Select a category</option>
                            {machineOptions.categories.map((category) => (
                              <option key={category.id} value={category.id}>{category.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Machine / product *</span>
                          <select
                            value={entry.productId}
                            required
                            disabled={!entry.categoryId}
                            onChange={(event) => selectMachine(entry, event.target.value)}
                          >
                            <option value="">Select a machine</option>
                            {productsInCategory.map((product) => (
                              <option key={product.id} value={product.id}>{product.name}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Model number</span>
                          {models.length ? (
                            <select
                              value={entry.model}
                              disabled={!entry.productId}
                              onChange={(event) => updateMachine(entry.key, { model: event.target.value })}
                            >
                              <option value="">Select a model</option>
                              {models.map((model) => <option key={model} value={model}>{model}</option>)}
                            </select>
                          ) : (
                            <input
                              value={entry.model}
                              disabled={!entry.productId}
                              maxLength={160}
                              onChange={(event) => updateMachine(entry.key, { model: event.target.value })}
                              placeholder="Enter model number"
                            />
                          )}
                        </label>
                      </div>
                    )}

                    <div className="client-machine-fields client-machine-fields-bottom">
                      <label>
                        <span>Quantity *</span>
                        <input
                          type="number"
                          value={entry.quantity}
                          min="0.01"
                          max="1000000"
                          step="any"
                          required
                          onChange={(event) => updateMachine(entry.key, { quantity: event.target.value })}
                        />
                      </label>
                      <label>
                        <span>Optional quoted price</span>
                        <input
                          type="number"
                          value={entry.quotedPrice}
                          min="0"
                          step="any"
                          onChange={(event) => updateMachine(entry.key, { quotedPrice: event.target.value })}
                        />
                      </label>
                    </div>
                    <label className="client-machine-notes">
                      <span>Machine-specific notes</span>
                      <textarea
                        rows={2}
                        maxLength={2000}
                        value={entry.notes}
                        onChange={(event) => updateMachine(entry.key, { notes: event.target.value })}
                        placeholder="Optional notes about this machine"
                      />
                    </label>
                    {entry.mode === "manual" && (
                      <label className="client-machine-notes">
                        <span>Additional machine details</span>
                        <textarea
                          rows={3}
                          maxLength={5000}
                          value={entry.details}
                          onChange={(event) => updateMachine(entry.key, { details: event.target.value })}
                          placeholder="Specifications or details from an external estimate"
                        />
                      </label>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
        <fieldset className="client-form-attachment">
          <legend>External estimate PDF <small>(optional)</small></legend>
          <div className="client-form-attachment-grid">
            <label>
              <span>PDF file · up to 10 MB</span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setFile(event.target.files?.[0] || null)}
              />
            </label>
            {file && (
              <>
                <label>
                  <span>Estimate / reference number</span>
                  <input
                    value={estimateFields.estimateNumber}
                    maxLength={120}
                    onChange={(event) => setEstimateFields((current) => ({ ...current, estimateNumber: event.target.value }))}
                  />
                </label>
                <label>
                  <span>Estimate date</span>
                  <input
                    type="date"
                    value={estimateFields.estimateDate}
                    onChange={(event) => setEstimateFields((current) => ({ ...current, estimateDate: event.target.value }))}
                  />
                </label>
                <label className="wide">
                  <span>Estimate notes</span>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={estimateFields.notes}
                    onChange={(event) => setEstimateFields((current) => ({ ...current, notes: event.target.value }))}
                  />
                </label>
              </>
            )}
          </div>
        </fieldset>
        <div className="client-form-actions">
          <button className="clients-primary-button" type="submit" disabled={saving}>
            {saving ? "Saving…" : id ? "Save changes" : "Create client"}
          </button>
        </div>
      </form>
    </main>
  );
}
