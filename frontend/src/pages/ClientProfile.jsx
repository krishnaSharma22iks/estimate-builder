import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import { useAuth } from "../contexts/useAuth";
import "./Clients.css";

const formatDate = (date, withTime = false) =>
  date
    ? new Date(date).toLocaleString("en-IN", withTime
        ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
        : { day: "2-digit", month: "short", year: "numeric" })
    : "—";

const formatCurrency = (amount) =>
  `₹ ${Number(amount || 0).toLocaleString("en-IN")}`;

const statusLabel = (status) =>
  String(status || "PENDING").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());

const estimateKey = (kind, id) => `${kind}-${id}`;

export default function ClientProfile() {
  const { id } = useParams();
  const { isSuperAdmin } = useAuth();
  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusDrafts, setStatusDrafts] = useState({});
  const [file, setFile] = useState(null);
  const [uploadFields, setUploadFields] = useState({ estimateNumber: "", estimateDate: "", notes: "" });
  const [uploading, setUploading] = useState(false);
  const [linkOptions, setLinkOptions] = useState([]);
  const [selectedQuotation, setSelectedQuotation] = useState("");
  const [linking, setLinking] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [assignmentError, setAssignmentError] = useState("");

  useEffect(() => {
    if (!isSuperAdmin) return undefined;
    let active = true;
    apiFetch(`${API_BASE_URL}/assignments?clientId=${encodeURIComponent(id)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load client assignments.");
        if (active) setAssignments(data.assignments || []);
      })
      .catch((loadError) => {
        if (active) setAssignmentError(loadError.message || "Unable to load client assignments.");
      });
    return () => { active = false; };
  }, [id, isSuperAdmin]);

  const loadClient = useCallback(async () => {
    const response = await apiFetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "Unable to load client.");
    setClient(data);
  }, [id]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiFetch(`${API_BASE_URL}/clients/${encodeURIComponent(id)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || "Unable to load client.");
        if (active) setClient(data);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Unable to load client.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  const wonMachines = useMemo(() => {
    const machines = new Map();
    for (const quotation of (client?.quotations || []).filter((item) => item.salesStatus === "WON")) {
      for (const item of quotation.items) {
        const key = `${item.productId}-${item.model || ""}`;
        const existing = machines.get(key) || {
          productId: item.productId,
          name: item.name,
          model: item.model,
          quantity: 0,
          references: new Set(),
        };
        existing.quantity += Number(item.quantity || 0);
        existing.references.add(quotation.quotationNumber);
        machines.set(key, existing);
      }
    }
    return [...machines.values()].map((machine) => ({
      ...machine,
      references: [...machine.references],
    }));
  }, [client]);
  const activeAssignments = assignments.filter((assignment) =>
    ["ASSIGNED", "IN_PROGRESS"].includes(assignment.status)
  );
  const completedAssignments = assignments.filter((assignment) =>
    assignment.status === "COMPLETED"
  );
  const otherClosedAssignments = assignments.filter((assignment) =>
    ["UNABLE_TO_COMPLETE", "CANCELLED"].includes(assignment.status)
  );

  const updateStatus = async (kind, estimateId) => {
    const key = estimateKey(kind, estimateId);
    const draft = statusDrafts[key] || {};
    const endpoint = kind === "quotation"
      ? `${API_BASE_URL}/clients/${id}/quotations/${estimateId}/status`
      : `${API_BASE_URL}/clients/${id}/external-estimates/${estimateId}/status`;
    setActionMessage("");
    try {
      const response = await apiFetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: draft.status, note: draft.note || "" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to update estimate status.");
      await loadClient();
      setActionMessage("Estimate status updated.");
    } catch (actionError) {
      setActionMessage(actionError.message || "Unable to update estimate status.");
    }
  };

  const openProtectedFile = async (url, filename, download = false) => {
    setActionMessage("");
    let previewWindow = null;
    try {
      if (!download) {
        previewWindow = window.open("about:blank", "_blank");
        if (!previewWindow) throw new Error("Allow pop-ups to view the estimate PDF.");
        previewWindow.opener = null;
      }
      const response = await apiFetch(url);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Unable to open the PDF.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      if (download) {
        const anchor = document.createElement("a");
        anchor.href = objectUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else {
        previewWindow.location.href = objectUrl;
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (actionError) {
      previewWindow?.close();
      setActionMessage(actionError.message || "Unable to open the PDF.");
    }
  };

  const uploadEstimate = async (event) => {
    event.preventDefault();
    if (!file) {
      setActionMessage("Choose a PDF file first.");
      return;
    }
    if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) {
      setActionMessage("Only PDF estimate files are supported.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setActionMessage("PDF files must be 10 MB or smaller.");
      return;
    }
    const body = new FormData();
    body.append("file", file);
    body.append("estimateNumber", uploadFields.estimateNumber);
    body.append("estimateDate", uploadFields.estimateDate);
    body.append("notes", uploadFields.notes);
    setUploading(true);
    setActionMessage("");
    try {
      const response = await apiFetch(`${API_BASE_URL}/clients/${id}/external-estimates`, {
        method: "POST",
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to upload estimate.");
      setFile(null);
      event.target.reset();
      setUploadFields({ estimateNumber: "", estimateDate: "", notes: "" });
      await loadClient();
      setActionMessage("External estimate uploaded.");
    } catch (uploadError) {
      setActionMessage(uploadError.message || "Unable to upload estimate.");
    } finally {
      setUploading(false);
    }
  };

  const showLinkOptions = async () => {
    setActionMessage("");
    try {
      const response = await apiFetch(`${API_BASE_URL}/clients/${id}/linkable-quotations`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to load quotations.");
      setLinkOptions(data);
    } catch (loadError) {
      setActionMessage(loadError.message || "Unable to load quotations.");
    }
  };

  const linkQuotation = async (event) => {
    event.preventDefault();
    if (!selectedQuotation) return;
    setLinking(true);
    setActionMessage("");
    try {
      const response = await apiFetch(`${API_BASE_URL}/clients/${id}/quotations/${selectedQuotation}`, {
        method: "PUT",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to link quotation.");
      setLinkOptions([]);
      setSelectedQuotation("");
      await loadClient();
      setActionMessage("Quotation linked to this client.");
    } catch (linkError) {
      setActionMessage(linkError.message || "Unable to link quotation.");
    } finally {
      setLinking(false);
    }
  };

  if (loading) return <main className="clients-page"><p className="clients-message">Loading client profile…</p></main>;
  if (error || !client) {
    return (
      <main className="clients-page">
        <div className="clients-alert" role="alert">{error || "Client not found."}</div>
        <Link className="clients-secondary-button" to="/clients">Back to clients</Link>
      </main>
    );
  }

  return (
    <main className="clients-page">
      <header className="clients-heading client-profile-heading">
        <div>
          <Link className="clients-back-link" to="/clients">← All clients</Link>
          <span className="clients-eyebrow">CLIENT PROFILE</span>
          <h2>{client.company || client.name}</h2>
          {client.company && <p>{client.name}</p>}
        </div>
        <div className="client-profile-header-actions">
          {isSuperAdmin && <Link className="clients-secondary-button" to={`/assignments/new?clientId=${client.id}`}>＋ Assign client</Link>}
          {client.canEdit && <Link className="clients-secondary-button" to={`/clients/${client.id}/edit`}>Edit client</Link>}
        </div>
      </header>

      {actionMessage && <div className="clients-alert" role="status">{actionMessage}</div>}

      <section className="clients-panel client-details-panel">
        <div className="client-section-heading"><div><h3>Client details</h3><p>Contact and company information</p></div></div>
        <dl className="client-details-grid">
          {[
            ["Contact person", client.name],
            ["Company", client.company],
            ["Phone", client.phone],
            ["Email", client.email],
            ["GSTIN", client.gstin],
            ["Industry", client.industry],
            ["Billing / company address", [client.address, client.city, client.state, client.country].filter(Boolean).join(", ")],
          ].map(([label, value]) => (
            <div className="client-detail" key={label}>
              <dt>{label}</dt><dd>{value || "—"}</dd>
            </div>
          ))}
          {client.notes && <div className="client-detail wide"><dt>Notes</dt><dd>{client.notes}</dd></div>}
        </dl>
      </section>

      <section className="clients-panel client-machines-panel">
        <div className="client-section-heading">
          <div><h3>Machines purchased</h3><p>Only machines on estimates explicitly marked Won are included.</p></div>
          <span className="client-count">{wonMachines.length}</span>
        </div>
        {wonMachines.length ? (
          <div className="client-purchased-list">
            {wonMachines.map((machine) => (
              <article className="client-purchased-item" key={`${machine.productId}-${machine.model}`}>
                <div><strong>{machine.name}</strong><small>{machine.model ? `Model ${machine.model}` : "Model not specified"}</small></div>
                <div><small>Quantity</small><strong>{machine.quantity}</strong></div>
                <div><small>Estimate reference</small><span>{machine.references.join(", ")}</span></div>
              </article>
            ))}
          </div>
        ) : <p className="client-empty-inline">No machines have been marked as purchased.</p>}
      </section>

      <section className="clients-panel client-machines-panel">
        <div className="client-section-heading">
          <div>
            <h3>Machines discussed / quoted</h3>
            <p>Client-associated machine details; this list does not imply a purchase.</p>
          </div>
          <span className="client-count">{client.machineEntries.length}</span>
        </div>
        {client.machineEntries.length ? (
          <div className="client-recorded-machines">
            {client.machineEntries.map((machine) => (
              <article className="client-recorded-machine" key={machine.id}>
                <div className="client-recorded-machine-heading">
                  <div>
                    <span className="client-estimate-type">
                      {machine.isManual ? "MANUAL MACHINE ENTRY" : "PRODUCT MASTER MACHINE"}
                    </span>
                    <h4>{machine.machineName}</h4>
                  </div>
                  <span className="client-recorded-quantity">Qty {machine.quantity}</span>
                </div>
                <dl>
                  <div><dt>Category</dt><dd>{machine.categoryName || "—"}</dd></div>
                  <div><dt>Model number</dt><dd>{machine.model || "—"}</dd></div>
                  {machine.quotedPrice !== null && (
                    <div><dt>Quoted price</dt><dd>{formatCurrency(machine.quotedPrice)}</dd></div>
                  )}
                  {machine.notes && <div className="wide"><dt>Machine notes</dt><dd>{machine.notes}</dd></div>}
                  {machine.details && <div className="wide"><dt>Additional details</dt><dd>{machine.details}</dd></div>}
                </dl>
              </article>
            ))}
          </div>
        ) : <p className="client-empty-inline">No client-associated machine details have been saved.</p>}
      </section>

      {isSuperAdmin && (
        <section className="clients-panel client-machines-panel">
          <div className="client-section-heading">
            <div><h3>Assignments</h3><p>Selected machines and follow-up tasks assigned for this client.</p></div>
            <div className="client-profile-assignment-actions">
              <span className="client-count">{assignments.length}</span>
              <Link className="clients-secondary-button" to={`/assignments/new?clientId=${client.id}`}>Assign client</Link>
            </div>
          </div>
          {assignmentError && <div className="clients-alert" role="alert">{assignmentError}</div>}
          {assignments.length ? (
            <>
              {[
                ["Active assignments", activeAssignments],
                ["Completed assignments", completedAssignments],
                ["Unable / cancelled", otherClosedAssignments],
              ].filter(([, group]) => group.length > 0).map(([title, group]) => (
                <div className="client-assignment-group" key={title}>
                  <h4>{title}</h4>
                  <div className="client-assignment-list">
                    {group.map((assignment) => (
                <article key={assignment.id}>
                  <div className="client-assignment-heading">
                    <strong>{assignment.tasks.map((task) => task.taskType === "OTHER" ? task.description : task.label).join(" + ")}</strong>
                    <span className={`client-status ${assignment.status.toLowerCase().replaceAll("_", "-")}`}>{assignment.status.replaceAll("_", " ")}</span>
                  </div>
                  <p>{assignment.assignedTo?.name || "Unassigned"} · {assignment.reason?.name || "—"} · Due {formatDate(assignment.dueDate)}</p>
                  <small>{assignment.machines.map((machine) => `${machine.machineName}${machine.model ? ` · ${machine.model}` : ""} · Qty ${machine.quantity}`).join("; ")}</small>
                  <Link className="clients-view-link" to={`/assignments/${assignment.id}`}>View assignment #{assignment.id}</Link>
                </article>
              ))}
                  </div>
                </div>
              ))}
            </>
          ) : !assignmentError ? <p className="client-empty-inline">No assignments have been made for this client.</p> : null}
        </section>
      )}

      <section className="clients-panel client-estimates-panel">
        <div className="client-section-heading">
          <div><h3>Estimates &amp; sales history</h3><p>Status belongs to each estimate; a status filter can match one estimate only.</p></div>
          {client.canEdit && <button className="clients-secondary-button" type="button" onClick={showLinkOptions}>Link existing quotation</button>}
        </div>

        {linkOptions.length > 0 && (
          <form className="client-link-form" onSubmit={linkQuotation}>
            <label>
              <span>Quotation to link</span>
              <select value={selectedQuotation} required onChange={(event) => setSelectedQuotation(event.target.value)}>
                <option value="">Select an existing quotation</option>
                {linkOptions.map((quotation) => (
                  <option value={quotation.id} key={quotation.id}>
                    {quotation.quotationNumber} · {quotation.customer?.company || quotation.customer?.name} · {formatDate(quotation.date)}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="clients-primary-button" disabled={linking}>{linking ? "Linking…" : "Link quotation"}</button>
            <button type="button" className="clients-text-button" onClick={() => setLinkOptions([])}>Cancel</button>
          </form>
        )}

        {client.quotations.length === 0 && client.externalEstimates.length === 0 ? (
          <p className="client-empty-inline">No estimates are linked to this client yet.</p>
        ) : (
          <div className="client-estimate-list">
            {client.quotations.map((quotation) => {
              const key = estimateKey("quotation", quotation.id);
              const draft = statusDrafts[key] || { status: quotation.salesStatus, note: quotation.statusNote || "" };
              return (
                <article className="client-estimate-card" key={`quotation-${quotation.id}`}>
                  <div className="client-estimate-top">
                    <div>
                      <span className="client-estimate-type">ESTIMATE BUILDER QUOTATION</span>
                      <h4>{quotation.quotationNumber}</h4>
                      <p>Estimate date · {formatDate(quotation.date)}</p>
                    </div>
                    <span className={`client-status ${quotation.salesStatus.toLowerCase()}`}>{statusLabel(quotation.salesStatus)}</span>
                  </div>
                  <div className="client-estimate-items">
                    {quotation.items.map((item) => (
                      <div key={item.id}>
                        <span>{item.name}{item.model ? ` · ${item.model}` : ""}{item.category ? ` · ${item.category}` : ""}</span>
                        <small>Qty {item.quantity}</small>
                      </div>
                    ))}
                    <strong>Quoted amount · {formatCurrency(quotation.grandTotal)}</strong>
                  </div>
                  {quotation.notes && <p className="client-estimate-notes">Estimate notes: {quotation.notes}</p>}
                  <div className="client-estimate-meta">
                    <span>Status updated {formatDate(quotation.statusUpdatedAt, true)}</span>
                    {quotation.statusUpdatedByUser && <span>by {quotation.statusUpdatedByUser.name}</span>}
                    {quotation.statusNote && <span>Reason: {quotation.statusNote}</span>}
                  </div>
                  <div className="client-estimate-actions">
                    <Link to={`/quotations/${quotation.id}`} className="clients-secondary-button">Open quotation</Link>
                    <button
                      type="button"
                      className="clients-secondary-button"
                      onClick={() => openProtectedFile(`${API_BASE_URL}/quotations/${quotation.id}/pdf`, `${quotation.quotationNumber}.pdf`)}
                    >View PDF</button>
                  </div>
                  {quotation.canUpdateStatus && (
                    <div className="client-status-editor">
                      <label><span>Update status</span><select value={draft.status} onChange={(event) => setStatusDrafts((current) => ({ ...current, [key]: { ...draft, status: event.target.value } }))}><option value="PENDING">Pending</option><option value="WON">Won</option><option value="LOST">Lost</option></select></label>
                      <label className="client-status-note"><span>Decision note</span><input value={draft.note} maxLength={2000} onChange={(event) => setStatusDrafts((current) => ({ ...current, [key]: { ...draft, note: event.target.value } }))} placeholder="Optional reason or note" /></label>
                      <button type="button" className="clients-primary-button" onClick={() => updateStatus("quotation", quotation.id)}>Save status</button>
                    </div>
                  )}
                </article>
              );
            })}
            {client.externalEstimates.map((estimate) => {
              const key = estimateKey("external", estimate.id);
              const draft = statusDrafts[key] || { status: estimate.salesStatus, note: estimate.statusNote || "" };
              return (
                <article className="client-estimate-card" key={`external-${estimate.id}`}>
                  <div className="client-estimate-top">
                    <div>
                      <span className="client-estimate-type">EXTERNAL ESTIMATE PDF</span>
                      <h4>{estimate.estimateNumber || estimate.originalName}</h4>
                      <p>Estimate date · {formatDate(estimate.estimateDate)} · Uploaded {formatDate(estimate.createdAt)}</p>
                    </div>
                    <span className={`client-status ${estimate.salesStatus.toLowerCase()}`}>{statusLabel(estimate.salesStatus)}</span>
                  </div>
                  {estimate.notes && <p className="client-estimate-notes">{estimate.notes}</p>}
                  <div className="client-estimate-meta">
                    <span>Status updated {formatDate(estimate.statusUpdatedAt, true)}</span>
                    {estimate.statusUpdatedBy && <span>by {estimate.statusUpdatedBy.name}</span>}
                    {estimate.statusNote && <span>Reason: {estimate.statusNote}</span>}
                    {estimate.uploadedBy && <span>Uploaded by {estimate.uploadedBy.name}</span>}
                  </div>
                  <div className="client-estimate-actions">
                    <button type="button" className="clients-secondary-button" onClick={() => openProtectedFile(`${API_BASE_URL}/clients/${id}/external-estimates/${estimate.id}/file`, estimate.originalName)}>View PDF</button>
                    <button type="button" className="clients-secondary-button" onClick={() => openProtectedFile(`${API_BASE_URL}/clients/${id}/external-estimates/${estimate.id}/file`, estimate.originalName, true)}>Download PDF</button>
                  </div>
                  {estimate.canUpdateStatus && (
                    <div className="client-status-editor">
                      <label><span>Update status</span><select value={draft.status} onChange={(event) => setStatusDrafts((current) => ({ ...current, [key]: { ...draft, status: event.target.value } }))}><option value="PENDING">Pending</option><option value="WON">Won</option><option value="LOST">Lost</option></select></label>
                      <label className="client-status-note"><span>Decision note</span><input value={draft.note} maxLength={2000} onChange={(event) => setStatusDrafts((current) => ({ ...current, [key]: { ...draft, note: event.target.value } }))} placeholder="Optional reason or note" /></label>
                      <button type="button" className="clients-primary-button" onClick={() => updateStatus("external", estimate.id)}>Save status</button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {client.canEdit && (
        <section className="clients-panel client-upload-panel">
          <div className="client-section-heading"><div><h3>Attach an external estimate</h3><p>Securely upload a PDF created in other software. Maximum size: 10 MB.</p></div></div>
          <form className="client-upload-form" onSubmit={uploadEstimate}>
            <label className="client-upload-file"><span>Estimate PDF</span><input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} required /></label>
            <label><span>Estimate / reference number <small>(optional)</small></span><input value={uploadFields.estimateNumber} maxLength={120} onChange={(event) => setUploadFields((current) => ({ ...current, estimateNumber: event.target.value }))} /></label>
            <label><span>Estimate date <small>(optional)</small></span><input type="date" value={uploadFields.estimateDate} onChange={(event) => setUploadFields((current) => ({ ...current, estimateDate: event.target.value }))} /></label>
            <label className="wide"><span>Notes <small>(optional)</small></span><textarea rows={2} maxLength={2000} value={uploadFields.notes} onChange={(event) => setUploadFields((current) => ({ ...current, notes: event.target.value }))} /></label>
            <button type="submit" className="clients-primary-button" disabled={uploading}>{uploading ? "Uploading…" : "Upload estimate PDF"}</button>
          </form>
        </section>
      )}
    </main>
  );
}
