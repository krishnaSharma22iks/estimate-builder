import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { API_BASE_URL, apiFetch } from "../services/api";
import { useAuth } from "../contexts/useAuth";
import "./ClientAssignments.css";

const dateLabel = (value, withTime = false) => value
  ? new Date(value).toLocaleString("en-IN", withTime
      ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
      : { day: "2-digit", month: "short", year: "numeric" })
  : "—";
const currency = (value) => value === null || value === undefined
  ? "—"
  : `₹ ${Number(value).toLocaleString("en-IN")}`;

async function readJson(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || fallback);
  return data;
}

export default function ClientAssignmentDetails() {
  const { id } = useParams();
  const location = useLocation();
  const { isSuperAdmin } = useAuth();
  const [assignment, setAssignment] = useState(null);
  const [progress, setProgress] = useState({
    status: "IN_PROGRESS",
    whatDone: "",
    clientResponse: "",
    paymentUpdate: "",
    nextAction: "",
    nextFollowupDate: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [openingFile, setOpeningFile] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(location.state?.notice || "");

  const loadAssignment = async () => {
    const response = await apiFetch(`${API_BASE_URL}/assignments/${encodeURIComponent(id)}`);
    const data = await readJson(response, "Unable to load assignment.");
    setAssignment(data.assignment);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiFetch(`${API_BASE_URL}/assignments/${encodeURIComponent(id)}`)
      .then((response) => readJson(response, "Unable to load assignment."))
      .then((data) => { if (active) setAssignment(data.assignment); })
      .catch((loadError) => { if (active) setError(loadError.message || "Unable to load assignment."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  const updateProgress = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await readJson(await apiFetch(`${API_BASE_URL}/assignments/${id}/progress`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(progress),
      }), "Unable to save progress.");
      await loadAssignment();
      setProgress({
        status: "IN_PROGRESS",
        whatDone: "",
        clientResponse: "",
        paymentUpdate: "",
        nextAction: "",
        nextFollowupDate: "",
      });
      setNotice("Assignment progress saved.");
    } catch (saveError) {
      setError(saveError.message || "Unable to save progress.");
    } finally {
      setSaving(false);
    }
  };

  const openFile = async (url, filename, download = false) => {
    setError("");
    let previewWindow = null;
    if (!download) {
      previewWindow = window.open("about:blank", "_blank");
      if (!previewWindow) {
        setError("Allow pop-ups to view the selected PDF.");
        return;
      }
      previewWindow.opener = null;
    }
    setOpeningFile(filename);
    try {
      const response = await apiFetch(url);
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "Unable to open the selected file.");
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
        previewWindow.location = objectUrl;
      }
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
    } catch (fileError) {
      if (previewWindow && !previewWindow.closed) previewWindow.close();
      setError(fileError.message || "Unable to open the selected file.");
    } finally {
      setOpeningFile("");
    }
  };

  if (loading) return <main className="clients-page assignment-page"><div className="clients-panel clients-message">Loading assignment…</div></main>;
  if (!assignment) {
    return (
      <main className="clients-page assignment-page">
        <div className="clients-alert" role="alert">{error || "Assignment not found."}</div>
        <Link className="clients-secondary-button" to={isSuperAdmin ? "/assignments" : "/my-assignments"}>Back to assignments</Link>
      </main>
    );
  }

  const isClosed = ["COMPLETED", "UNABLE_TO_COMPLETE", "CANCELLED"].includes(assignment.status);
  const listPath = isSuperAdmin ? "/assignments" : "/my-assignments";

  return (
    <main className="clients-page assignment-page">
      <header className="clients-heading assignment-heading">
        <div>
          <span className="clients-eyebrow">ASSIGNMENT #{assignment.id}</span>
          <h2>{assignment.client.company || assignment.client.name}</h2>
          {assignment.client.company && <p>{assignment.client.contactName}</p>}
        </div>
        <div className="assignment-heading-actions">
          {isSuperAdmin && <Link className="clients-secondary-button" to={`/assignments/${assignment.id}/edit`}>Edit assignment</Link>}
          <Link className="clients-secondary-button" to={listPath}>Back to assignments</Link>
        </div>
      </header>

      {notice && <div className="clients-alert assignment-notice" role="status">{notice}</div>}
      {error && <div className="clients-alert" role="alert">{error}</div>}

      <section className="clients-panel assignment-details-summary">
        <div className="assignment-detail-status-row">
          <span className={`assignment-status ${assignment.status.toLowerCase().replaceAll("_", "-")}`}>{assignment.status.replaceAll("_", " ")}</span>
          <span>Assigned {dateLabel(assignment.assignedDate)} · Due {dateLabel(assignment.dueDate)}</span>
        </div>
        <dl className="assignment-detail-grid">
          <div><dt>Assigned to</dt><dd>{assignment.assignedTo?.name || "Unassigned"}{assignment.assignedTo?.role ? ` · ${assignment.assignedTo.role}` : ""}</dd></div>
          <div><dt>Assigned by</dt><dd>{assignment.assignedBy?.name || "Former user"}</dd></div>
          <div><dt>Reason</dt><dd>{assignment.reason?.name || "—"}</dd></div>
          <div><dt>Client contact</dt><dd>{assignment.client.contactName}{assignment.client.phone ? ` · ${assignment.client.phone}` : ""}</dd></div>
          {assignment.client.email && <div><dt>Email</dt><dd><a href={`mailto:${assignment.client.email}`}>{assignment.client.email}</a></dd></div>}
          {assignment.client.address && <div><dt>Visit address</dt><dd>{[assignment.client.address, assignment.client.city].filter(Boolean).join(", ")}</dd></div>}
          <div className="assignment-detail-wide"><dt>Tasks</dt><dd>{assignment.tasks.map((task) => task.taskType === "OTHER" ? task.description : task.label).join(" + ")}</dd></div>
          {assignment.instructions && <div className="assignment-detail-wide"><dt>Instructions</dt><dd className="assignment-prewrap">{assignment.instructions}</dd></div>}
        </dl>
      </section>

      <section className="clients-panel assignment-details-section">
        <div className="client-section-heading">
          <div><h3>Selected machines and estimates</h3><p>Only the entries selected for this assignment are included.</p></div>
          <span className="client-count">{assignment.machines.length}</span>
        </div>
        <div className="assignment-selected-machines">
          {assignment.machines.map((machine) => (
            <article className="assignment-selected-machine" key={machine.id}>
              <header>
                <div><span className="clients-eyebrow">{machine.quotationItemId ? "SELECTED QUOTATION MACHINE" : "SELECTED CLIENT MACHINE"}</span><h4>{machine.machineName}</h4></div>
                <span className="client-recorded-quantity">Qty {machine.quantity}</span>
              </header>
              <dl className="assignment-detail-grid">
                <div><dt>Category</dt><dd>{machine.categoryName || "—"}</dd></div>
                <div><dt>Model</dt><dd>{machine.model || "—"}</dd></div>
                <div><dt>Quoted amount</dt><dd>{currency(machine.quotedAmount)}</dd></div>
                <div><dt>Estimate reference</dt><dd>{machine.quotationNumber || "—"}{machine.estimateDate ? ` · ${dateLabel(machine.estimateDate)}` : ""}</dd></div>
                {machine.requirements && <div className="assignment-detail-wide"><dt>Requirements</dt><dd className="assignment-prewrap">{machine.requirements}</dd></div>}
                {machine.machineNotes && <div className="assignment-detail-wide"><dt>Machine notes</dt><dd className="assignment-prewrap">{machine.machineNotes}</dd></div>}
                {machine.additionalDetails && <div className="assignment-detail-wide"><dt>Additional machine details</dt><dd className="assignment-prewrap">{machine.additionalDetails}</dd></div>}
                {machine.attachments?.length > 0 && (
                  <div className="assignment-detail-wide">
                    <dt>Selected machine attachments</dt>
                    <dd className="assignment-attachment-list">
                      {machine.attachments.map((attachment, index) => (
                        <div key={`${attachment.productName}-${index}`}>
                          <strong>{attachment.productName}{attachment.model ? ` · ${attachment.model}` : ""}</strong>
                          {attachment.description && <span>{attachment.description}</span>}
                          {attachment.specifications && <span>Specifications: {attachment.specifications}</span>}
                          {attachment.includedItems && <span>Included: {attachment.includedItems}</span>}
                          {attachment.machineImage && <a href={attachment.machineImage} target="_blank" rel="noreferrer">Open machine image</a>}
                        </div>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
              {machine.quotationPdfAvailable && machine.quotationId && (
                <button
                  type="button"
                  className="clients-secondary-button"
                  onClick={() => openFile(
                    `${API_BASE_URL}/assignments/${assignment.id}/quotations/${machine.quotationId}/pdf`,
                    `${machine.quotationNumber || "quotation"}.pdf`
                  )}
                  disabled={Boolean(openingFile)}
                >{openingFile ? "Opening…" : "View selected quotation PDF"}</button>
              )}
            </article>
          ))}
        </div>
      </section>

      {assignment.estimates.length > 0 && (
        <section className="clients-panel assignment-details-section">
          <div className="client-section-heading"><div><h3>Selected external estimates</h3><p>Only PDFs explicitly selected by Super Admin are accessible here.</p></div></div>
          <div className="assignment-external-list">
            {assignment.estimates.map((estimate) => (
              <article key={estimate.selectionId}>
                <div><strong>{estimate.estimateNumber || estimate.originalName}</strong><small>{estimate.estimateDate ? dateLabel(estimate.estimateDate) : "Date not provided"} · {estimate.originalName}</small>{estimate.notes && <p>{estimate.notes}</p>}</div>
                {estimate.available ? (
                  <div className="assignment-file-actions">
                    <button className="clients-secondary-button" type="button" disabled={Boolean(openingFile)} onClick={() => openFile(`${API_BASE_URL}/assignments/${assignment.id}/external-estimates/${estimate.id}/file`, estimate.originalName)}>View</button>
                    <button className="clients-text-button" type="button" disabled={Boolean(openingFile)} onClick={() => openFile(`${API_BASE_URL}/assignments/${assignment.id}/external-estimates/${estimate.id}/file?download=1`, estimate.originalName, true)}>Download</button>
                  </div>
                ) : <span className="client-empty-inline">Attachment no longer available.</span>}
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="clients-panel assignment-details-section">
        <div className="client-section-heading"><div><h3>Progress and follow-up history</h3><p>Progress reports and next steps for this assignment.</p></div></div>
        {assignment.updates.length ? (
          <div className="assignment-history-list">
            {assignment.updates.map((update) => (
              <article key={update.id}>
                <header><strong>{update.employee?.name || "Employee update"}</strong><span>{dateLabel(update.createdAt, true)}</span><span className={`assignment-status ${update.statusAfter.toLowerCase().replaceAll("_", "-")}`}>{update.statusAfter.replaceAll("_", " ")}</span></header>
                {update.whatDone && <p><b>What was done:</b> {update.whatDone}</p>}
                {update.clientResponse && <p><b>Client response:</b> {update.clientResponse}</p>}
                {update.paymentUpdate && <p><b>Payment update:</b> {update.paymentUpdate}</p>}
                {update.nextAction && <p><b>Next action:</b> {update.nextAction}</p>}
                {update.nextFollowupDate && <p><b>Next follow-up:</b> {dateLabel(update.nextFollowupDate)}</p>}
              </article>
            ))}
          </div>
        ) : <p className="client-empty-inline">No employee progress updates yet.</p>}
      </section>

      {!isSuperAdmin && !isClosed && (
        <section className="clients-panel assignment-details-section">
          <div className="client-section-heading"><div><h3>Update assignment progress</h3><p>Only the current assignee can submit updates.</p></div></div>
          <form className="assignment-progress-form" onSubmit={updateProgress}>
            <label>
              <span>Progress status</span>
              <select value={progress.status} onChange={(event) => setProgress((current) => ({ ...current, status: event.target.value }))}>
                <option value="IN_PROGRESS">In progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="UNABLE_TO_COMPLETE">Unable to complete</option>
              </select>
            </label>
            <label className="assignment-form-wide"><span>What was done / explanation</span><textarea rows={3} maxLength={3000} value={progress.whatDone} onChange={(event) => setProgress((current) => ({ ...current, whatDone: event.target.value }))} placeholder="Summarize your work. Required for completion or unable to complete." /></label>
            <label><span>Client response</span><textarea rows={2} maxLength={2000} value={progress.clientResponse} onChange={(event) => setProgress((current) => ({ ...current, clientResponse: event.target.value }))} /></label>
            <label><span>Payment update</span><textarea rows={2} maxLength={2000} value={progress.paymentUpdate} onChange={(event) => setProgress((current) => ({ ...current, paymentUpdate: event.target.value }))} /></label>
            <label><span>Next action required</span><textarea rows={2} maxLength={2000} value={progress.nextAction} onChange={(event) => setProgress((current) => ({ ...current, nextAction: event.target.value }))} /></label>
            <label><span>Next follow-up date</span><input type="date" value={progress.nextFollowupDate} onChange={(event) => setProgress((current) => ({ ...current, nextFollowupDate: event.target.value }))} /></label>
            <button type="submit" className="clients-primary-button" disabled={saving}>{saving ? "Saving…" : "Save progress update"}</button>
          </form>
        </section>
      )}

      {isSuperAdmin && (
        <section className="clients-panel assignment-details-section">
          <div className="client-section-heading"><div><h3>Assignment change history</h3><p>Administrative changes, reassignment, status changes, and employee updates.</p></div></div>
          {assignment.events?.length ? (
            <div className="assignment-audit-list">
              {assignment.events.map((event) => (
                <details key={event.id}>
                  <summary><strong>{event.eventType.replaceAll("_", " ")}</strong><span>{event.actor?.name} · {dateLabel(event.createdAt, true)}</span></summary>
                  <pre>{JSON.stringify(event.details, null, 2)}</pre>
                </details>
              ))}
            </div>
          ) : <p className="client-empty-inline">No assignment history available.</p>}
        </section>
      )}
    </main>
  );
}
