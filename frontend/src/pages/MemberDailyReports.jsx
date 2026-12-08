import { useEffect, useState } from "react";
import api from "../services/api";
import FileAttachmentUpload, {
  getAttachmentViewUrl,
  getAttachmentDownloadUrl,
  isImageFile,
  getFileIcon,
  formatFileSize,
} from "../components/FileAttachmentUpload";
import { todayInOfficeTimeZone } from "../utils/employeeActivity";
import "./MembersManagement.css";

export default function MemberDailyReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingReport, setEditingReport] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    tasksCompleted: "",
    tasksPlanned: "",
    challenges: "",
    hoursWorked: "",
    date: todayInOfficeTimeZone(),
  });

  const [pendingFiles, setPendingFiles] = useState([]);
  const [existingAttachments, setExistingAttachments] = useState([]);
  const [previewModalImg, setPreviewModalImg] = useState(null);

  const isWithin12Hours = (createdAt) => {
    if (!createdAt) return false;
    const createdTime = new Date(createdAt).getTime();
    if (isNaN(createdTime)) return false;
    const hoursPassed = (Date.now() - createdTime) / (1000 * 60 * 60);
    return hoursPassed <= 12;
  };

  const loadReports = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/members/reports/daily/my");
      setReports(res.data?.reports || []);
    } catch (err) {
      console.error("Load daily reports failed:", err);
      setError(err.response?.data?.message || "Failed to load daily work reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const resetFormState = () => {
    setForm({
      tasksCompleted: "",
      tasksPlanned: "",
      challenges: "",
      hoursWorked: "",
      date: todayInOfficeTimeZone(),
    });
    setPendingFiles([]);
    setExistingAttachments([]);
    setEditingReport(null);
    setShowForm(false);
  };

  const handleOpenCreate = () => {
    resetFormState();
    setShowForm(true);
  };

  const handleOpenEdit = (rep) => {
    if (!isWithin12Hours(rep.createdAt)) {
      setError("Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.");
      return;
    }
    setEditingReport(rep);
    setForm({
      tasksCompleted: rep.tasksCompleted || "",
      tasksPlanned: rep.tasksPlanned || "",
      challenges: rep.challenges || "",
      hoursWorked: rep.hoursWorked !== null && rep.hoursWorked !== undefined ? String(rep.hoursWorked) : "",
      date: rep.date || todayInOfficeTimeZone(),
    });
    setPendingFiles([]);
    setExistingAttachments(rep.attachments || []);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDeleteExistingAttachment = async (attachmentId) => {
    try {
      await api.delete(`/members/attachments/${attachmentId}`);
      setExistingAttachments((prev) => prev.filter((a) => a.id !== attachmentId));
      setSuccess("Attachment removed.");
      await loadReports();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete attachment.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (editingReport && !isWithin12Hours(editingReport.createdAt)) {
      setError("Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.");
      return;
    }
    if (!form.tasksCompleted.trim()) {
      setError("Please describe the tasks completed today.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = new FormData();
      formData.append("tasksCompleted", form.tasksCompleted.trim());
      if (form.tasksPlanned) formData.append("tasksPlanned", form.tasksPlanned.trim());
      if (form.challenges) formData.append("challenges", form.challenges.trim());
      if (form.hoursWorked !== "") formData.append("hoursWorked", form.hoursWorked);
      if (form.date) formData.append("date", form.date);

      for (const file of pendingFiles) {
        formData.append("attachments", file);
      }

      let res;
      if (editingReport) {
        res = await api.put(`/members/reports/daily/${editingReport.id}`, formData);
        setSuccess(res.data?.message || "Daily work report updated successfully!");
      } else {
        res = await api.post("/members/reports/daily", formData);
        setSuccess(res.data?.message || "Daily work report submitted successfully!");
      }

      resetFormState();
      await loadReports();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit daily report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="members-page">
      <div className="members-header">
        <div>
          <div className="members-eyebrow">Employee Portal</div>
          <h1 className="members-title">Daily Work Reports</h1>
          <p className="members-subtitle">
            Submit end-of-day summaries, attach site photos & documents, and track achievements.
          </p>
        </div>
        <button
          type="button"
          className="members-btn-primary"
          onClick={() => {
            if (showForm) {
              resetFormState();
            } else {
              handleOpenCreate();
            }
          }}
        >
          {showForm ? "Cancel" : "＋ Submit Today's Report"}
        </button>
      </div>

      {error && (
        <div className="members-alert is-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>×</button>
        </div>
      )}
      {success && (
        <div className="members-alert is-success">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>×</button>
        </div>
      )}

      {/* Submission / Edit Form Card */}
      {showForm && (
        <div className="members-card" style={{ marginBottom: "24px", padding: "24px" }}>
          <h3 style={{ margin: "0 0 16px", fontSize: "18px", color: "#111827", fontWeight: 700 }}>
            {editingReport ? `Edit Daily Work Report (#${editingReport.id})` : "New Daily Work Report"}
          </h3>
          <form onSubmit={handleSubmit}>
            <div className="members-form-row">
              <div className="members-form-group">
                <label>Report Date *</label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Hours Worked</label>
                <input
                  type="number"
                  step="0.5"
                  placeholder="e.g. 8.5"
                  value={form.hoursWorked}
                  onChange={(e) => setForm({ ...form, hoursWorked: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-group">
              <label>Tasks & Activities Completed Today *</label>
              <textarea
                required
                rows={4}
                placeholder="Write a summary of the tasks, machine setups, visits, or activities you completed today."
                value={form.tasksCompleted}
                onChange={(e) => setForm({ ...form, tasksCompleted: e.target.value })}
              />
            </div>

            <div className="members-form-group">
              <label>Plan For Next Working Day</label>
              <textarea
                rows={2}
                placeholder="What tasks, machine tests or client visits are lined up for tomorrow?"
                value={form.tasksPlanned}
                onChange={(e) => setForm({ ...form, tasksPlanned: e.target.value })}
              />
            </div>

            <div className="members-form-group">
              <label>Blockers / Challenges Faced (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Delayed power connection at customer site, awaiting spare parts"
                value={form.challenges}
                onChange={(e) => setForm({ ...form, challenges: e.target.value })}
              />
            </div>

            {/* Attachments Upload Section */}
            <FileAttachmentUpload
              files={pendingFiles}
              onFilesChange={setPendingFiles}
              existingAttachments={existingAttachments}
              onDeleteExisting={editingReport ? handleDeleteExistingAttachment : undefined}
              multiple={true}
              label="Photos & Document Attachments (Optional)"
              helperText="Attach machine photos, inspection sheets, or documents (JPG, PNG, PDF, Word, Excel up to 10MB each)"
              disabled={submitting}
            />

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "20px" }}>
              <button
                type="button"
                className="members-btn-secondary"
                onClick={resetFormState}
              >
                Cancel
              </button>
              <button type="submit" className="members-btn-primary" disabled={submitting}>
                {submitting ? "Saving..." : editingReport ? "Update Report" : "Submit Report"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reports List */}
      <div className="members-card">
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e7eb" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            Your Work Report History
          </h3>
        </div>
        <div style={{ padding: "20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "32px", color: "#6b7280" }}>
              Loading reports...
            </div>
          ) : reports.length === 0 ? (
            <div className="members-empty">
              <h3>No daily reports submitted yet</h3>
              <p>Click 'Submit Today's Report' above to file your first daily update.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "18px 20px",
                    background: "#ffffff",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: "10px",
                      marginBottom: "12px",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: "15px", color: "#0f172a" }}>📅 Date: {rep.date}</strong>
                      <span style={{ fontSize: "12px", color: "#64748b", marginLeft: "12px" }}>
                        Submitted {new Date(rep.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                      {rep.hoursWorked !== null && (
                        <span className="badge-count" style={{ background: "#ecfdf5", color: "#065f46" }}>
                          ⏱ {rep.hoursWorked} Hours
                        </span>
                      )}
                      {isWithin12Hours(rep.createdAt) ? (
                        <button
                          type="button"
                          className="members-action-btn"
                          onClick={() => handleOpenEdit(rep)}
                          title="Edit report and manage attachments (within 12 hours of submission)"
                        >
                          ✎ Edit
                        </button>
                      ) : (
                        <span
                          className="badge-count"
                          style={{
                            background: "#fef2f2",
                            color: "#b91c1c",
                            border: "1px solid #fecaca",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "11px",
                            fontWeight: 600,
                            cursor: "default",
                          }}
                          title="Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections."
                        >
                          🔒 Read-only (12h expired)
                        </span>
                      )}
                    </div>
                  </div>

                  {!isWithin12Hours(rep.createdAt) && (
                    <div
                      style={{
                        marginBottom: "10px",
                        padding: "6px 12px",
                        background: "#fff5f5",
                        border: "1px solid #fed7d7",
                        borderRadius: "6px",
                        fontSize: "12px",
                        color: "#c53030",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <span>🔒</span>
                      <span>Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.</span>
                    </div>
                  )}

                  <div style={{ marginBottom: "10px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Tasks Completed
                    </div>
                    <div style={{ fontSize: "13px", color: "#1f2937", marginTop: "3px", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                      {rep.tasksCompleted}
                    </div>
                  </div>

                  {rep.tasksPlanned && (
                    <div style={{ marginBottom: "10px" }}>
                      <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                        Next Day Plan
                      </div>
                      <div style={{ fontSize: "13px", color: "#4b5563", marginTop: "3px" }}>
                        {rep.tasksPlanned}
                      </div>
                    </div>
                  )}

                  {rep.challenges && (
                    <div style={{ marginBottom: "12px" }}>
                      <div style={{ fontSize: "11px", fontWeight: 700, color: "#b91c1c", textTransform: "uppercase" }}>
                        Blockers / Notes
                      </div>
                      <div style={{ fontSize: "13px", color: "#7f1d1d", marginTop: "3px" }}>
                        {rep.challenges}
                      </div>
                    </div>
                  )}

                  {/* Attachments Display Section */}
                  <div style={{ paddingTop: "10px", borderTop: "1px dashed #e2e8f0" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "8px" }}>
                      Attachments ({rep.attachments?.length || 0}):
                    </div>
                    {rep.attachments && rep.attachments.length > 0 ? (
                      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        {rep.attachments.map((att) => {
                          const isImg = isImageFile(att.mimeType, att.originalName);
                          const viewUrl = getAttachmentViewUrl(att.id);
                          const downloadUrl = getAttachmentDownloadUrl(att.id);

                          return (
                            <div
                              key={att.id}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "6px 10px",
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "6px",
                              }}
                            >
                              {isImg ? (
                                <img
                                  src={viewUrl}
                                  alt={att.originalName}
                                  style={{
                                    width: "32px",
                                    height: "32px",
                                    borderRadius: "4px",
                                    objectFit: "cover",
                                    cursor: "pointer",
                                  }}
                                  onClick={() => setPreviewModalImg({ url: viewUrl, name: att.originalName })}
                                />
                              ) : (
                                <span style={{ fontSize: "18px" }}>{getFileIcon(att.mimeType, att.originalName)}</span>
                              )}
                              <div style={{ maxWidth: "160px" }}>
                                <div
                                  style={{
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    color: "#0f172a",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                  title={att.originalName}
                                >
                                  {att.originalName}
                                </div>
                                <div style={{ fontSize: "10px", color: "#64748b" }}>
                                  {formatFileSize(att.fileSize)}
                                </div>
                              </div>
                              <a
                                href={downloadUrl}
                                download={att.originalName}
                                title="Download"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  width: "24px",
                                  height: "24px",
                                  borderRadius: "4px",
                                  background: "#ffffff",
                                  border: "1px solid #cbd5e1",
                                  color: "#0f172a",
                                  textDecoration: "none",
                                  fontSize: "12px",
                                  marginLeft: "4px",
                                }}
                              >
                                ⬇
                              </a>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <span style={{ fontSize: "12px", color: "#94a3b8" }}>No attachments uploaded</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox Modal */}
      {previewModalImg && (
        <div className="attachment-lightbox-overlay" onClick={() => setPreviewModalImg(null)}>
          <div className="attachment-lightbox-content" onClick={(e) => e.stopPropagation()}>
            <div className="attachment-lightbox-header">
              <span className="attachment-lightbox-title">{previewModalImg.name}</span>
              <button
                type="button"
                className="attachment-lightbox-close"
                onClick={() => setPreviewModalImg(null)}
              >
                ×
              </button>
            </div>
            <div className="attachment-lightbox-body">
              <img src={previewModalImg.url} alt={previewModalImg.name} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
