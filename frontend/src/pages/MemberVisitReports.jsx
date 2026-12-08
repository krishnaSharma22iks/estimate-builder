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

export default function MemberVisitReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingVisit, setEditingVisit] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const initialForm = {
    customerName: "",
    companyName: "",
    visitDate: todayInOfficeTimeZone(),
    visitTime: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    contactPerson: "",
    contactDesignation: "",
    phone: "",
    email: "",
    location: "",
    purpose: "",
    productOfInterest: "",
    discussionSummary: "",
    outcome: "Interested - Proposal Requested",
    nextFollowUpDate: "",
  };

  const [form, setForm] = useState(initialForm);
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
      const res = await api.get("/members/reports/visit/my");
      setReports(res.data?.reports || []);
    } catch (err) {
      console.error("Load visit reports failed:", err);
      setError(err.response?.data?.message || "Failed to load customer visit reports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const resetFormState = () => {
    setForm(initialForm);
    setPendingFiles([]);
    setExistingAttachments([]);
    setEditingVisit(null);
    setShowForm(false);
  };

  const handleOpenCreate = () => {
    resetFormState();
    setShowForm(true);
  };

  const handleOpenEdit = (visit) => {
    if (!isWithin12Hours(visit.createdAt)) {
      setError("Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.");
      return;
    }
    setEditingVisit(visit);
    setForm({
      customerName: visit.customerName || "",
      companyName: visit.companyName || "",
      visitDate: visit.visitDate || todayInOfficeTimeZone(),
      visitTime: visit.visitTime || "",
      contactPerson: visit.contactPerson || "",
      contactDesignation: visit.contactDesignation || "",
      phone: visit.phone || "",
      email: visit.email || "",
      location: visit.location || "",
      purpose: visit.purpose || "",
      productOfInterest: visit.productOfInterest || "",
      discussionSummary: visit.discussionSummary || "",
      outcome: visit.outcome || "Interested - Proposal Requested",
      nextFollowUpDate: visit.nextFollowUpDate || "",
    });
    setPendingFiles([]);
    setExistingAttachments(visit.attachments || []);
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
    if (editingVisit && !isWithin12Hours(editingVisit.createdAt)) {
      setError("Editing time expired. Reports can only be edited within 12 hours of submission. Please contact Super Admin for corrections.");
      return;
    }
    if (!form.customerName.trim() || !form.purpose.trim() || !form.discussionSummary.trim()) {
      setError("Please fill in Customer Name, Reason for Visit, and Discussion Summary.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = new FormData();
      formData.append("customerName", form.customerName.trim());
      if (form.companyName) formData.append("companyName", form.companyName.trim());
      if (form.visitDate) formData.append("visitDate", form.visitDate);
      if (form.visitTime) formData.append("visitTime", form.visitTime.trim());
      if (form.contactPerson) formData.append("contactPerson", form.contactPerson.trim());
      if (form.contactDesignation) formData.append("contactDesignation", form.contactDesignation.trim());
      if (form.phone) formData.append("phone", form.phone.trim());
      if (form.email) formData.append("email", form.email.trim());
      if (form.location) formData.append("location", form.location.trim());
      formData.append("purpose", form.purpose.trim());
      if (form.productOfInterest) formData.append("productOfInterest", form.productOfInterest.trim());
      formData.append("discussionSummary", form.discussionSummary.trim());
      if (form.outcome) formData.append("outcome", form.outcome);
      if (form.nextFollowUpDate) formData.append("nextFollowUpDate", form.nextFollowUpDate);

      for (const file of pendingFiles) {
        formData.append("attachments", file);
      }

      let res;
      if (editingVisit) {
        res = await api.put(`/members/reports/visit/${editingVisit.id}`, formData);
        setSuccess(res.data?.message || "Customer visit report updated successfully!");
      } else {
        res = await api.post("/members/reports/visit", formData);
        setSuccess(res.data?.message || "Customer visit report recorded successfully!");
      }

      resetFormState();
      await loadReports();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit customer visit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="members-page">
      <div className="members-header">
        <div>
          <div className="members-eyebrow">Employee Portal</div>
          <h1 className="members-title">Customer Visit Reports</h1>
          <p className="members-subtitle">
            Log client interactions, attach on-site machine photos, quotation requests & documents, and track follow-ups.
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
          {showForm ? "Cancel" : "＋ Record Customer Visit"}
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

      {/* Form Card */}
      {showForm && (
        <div className="members-card" style={{ marginBottom: "24px", padding: "24px" }}>
          <div style={{ borderBottom: "1px solid #f1f5f9", paddingBottom: "12px", marginBottom: "16px" }}>
            <h3 style={{ margin: 0, fontSize: "18px", color: "#0f172a", fontWeight: 700 }}>
              {editingVisit ? `Edit Customer Visit Report (#${editingVisit.id})` : "Record Customer / Company Visit"}
            </h3>
            <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#64748b" }}>
              Multiple visits can be logged per day. Photos and PDF/Word documents can be attached.
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="members-form-row">
              <div className="members-form-group">
                <label>Company / Enterprise Name</label>
                <input
                  type="text"
                  placeholder="e.g. Precision Laser Works Pvt Ltd"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Customer / Client Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Chandra"
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-row">
              <div className="members-form-group">
                <label>Visit Date *</label>
                <input
                  type="date"
                  required
                  value={form.visitDate}
                  onChange={(e) => setForm({ ...form, visitDate: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Visit Time</label>
                <input
                  type="text"
                  placeholder="e.g. 11:30 AM or 14:00"
                  value={form.visitTime}
                  onChange={(e) => setForm({ ...form, visitTime: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-row">
              <div className="members-form-group">
                <label>Contact Person</label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Kumar"
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Contact Designation</label>
                <input
                  type="text"
                  placeholder="e.g. Plant Head / Purchase Manager"
                  value={form.contactDesignation}
                  onChange={(e) => setForm({ ...form, contactDesignation: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-row">
              <div className="members-form-group">
                <label>Phone Number</label>
                <input
                  type="text"
                  placeholder="e.g. +91 98111 22334"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. rajesh@precisionlaser.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-row">
              <div className="members-form-group">
                <label>Location / City / Industrial Area</label>
                <input
                  type="text"
                  placeholder="e.g. Manesar Industrial Area, Gurugram"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
              <div className="members-form-group">
                <label>Product / Machine of Interest</label>
                <input
                  type="text"
                  placeholder="e.g. CNC Plasma 1530 / Fiber Laser 3015 / Press Brake"
                  value={form.productOfInterest}
                  onChange={(e) => setForm({ ...form, productOfInterest: e.target.value })}
                />
              </div>
            </div>

            <div className="members-form-group">
              <label>Reason for Visit *</label>
              <input
                type="text"
                required
                placeholder="e.g. Machinery demo, technical consultation, quotation review, periodic service"
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
              />
            </div>

            <div className="members-form-group">
              <label>Conversation & Discussion Summary *</label>
              <textarea
                required
                rows={3}
                placeholder="Detail what was discussed with the client, customer pain points, machinery specs required, etc."
                value={form.discussionSummary}
                onChange={(e) => setForm({ ...form, discussionSummary: e.target.value })}
              />
            </div>

            <div className="members-form-row">
              <div className="members-form-group">
                <label>Visit Outcome</label>
                <select
                  value={form.outcome}
                  onChange={(e) => setForm({ ...form, outcome: e.target.value })}
                >
                  <option value="Interested - Proposal Requested">Interested - Proposal Requested</option>
                  <option value="Demo Scheduled">Demo Scheduled</option>
                  <option value="Service Completed">Service Completed</option>
                  <option value="Follow-up Required">Follow-up Required</option>
                  <option value="Negotiation Ongoing">Negotiation Ongoing</option>
                  <option value="Deal Finalized / Order Closed">Deal Finalized / Order Closed</option>
                  <option value="Not Interested / Budget Issue">Not Interested / Budget Issue</option>
                </select>
              </div>
              <div className="members-form-group">
                <label>Next Follow-Up Date (Optional)</label>
                <input
                  type="date"
                  value={form.nextFollowUpDate}
                  onChange={(e) => setForm({ ...form, nextFollowUpDate: e.target.value })}
                />
              </div>
            </div>

            {/* Attachments Upload Section */}
            <FileAttachmentUpload
              files={pendingFiles}
              onFilesChange={setPendingFiles}
              existingAttachments={existingAttachments}
              onDeleteExisting={editingVisit ? handleDeleteExistingAttachment : undefined}
              multiple={true}
              label="Visit Photos, Machine Snaps & Document Attachments (Optional)"
              helperText="Upload site photos, factory drawings, customer RFQ or machine specs (JPG, PNG, PDF, Word, Excel up to 10MB each)"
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
                {submitting ? "Saving..." : editingVisit ? "Update Visit Report" : "Save Customer Visit Report"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* History List */}
      <div className="members-card">
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            Your Customer Visit History
          </h3>
        </div>
        <div style={{ padding: "20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "32px", color: "#64748b" }}>
              Loading visits...
            </div>
          ) : reports.length === 0 ? (
            <div className="members-empty">
              <h3>No visit reports recorded yet</h3>
              <p>Click 'Record Customer Visit' above to log your first client meeting.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {reports.map((visit) => (
                <div
                  key={visit.id}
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
                      alignItems: "flex-start",
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: "12px",
                      marginBottom: "12px",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "16px", color: "#0f172a" }}>
                          {visit.customerName}
                        </strong>
                        {visit.companyName && (
                          <span
                            style={{
                              fontSize: "13px",
                              color: "#334155",
                              background: "#f1f5f9",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontWeight: 600,
                            }}
                          >
                            🏢 {visit.companyName}
                          </span>
                        )}
                        {visit.productOfInterest && (
                          <span
                            style={{
                              fontSize: "12px",
                              color: "#b91c1c",
                              background: "#fef2f2",
                              border: "1px solid #fecaca",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontWeight: 600,
                            }}
                          >
                            ⚙ {visit.productOfInterest}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>
                        📅 {visit.visitDate} {visit.visitTime ? `· ⏰ ${visit.visitTime}` : ""}
                        {visit.location && ` · 📍 ${visit.location}`}
                        {visit.contactPerson && (
                          <span>
                            {" "}· 👤 {visit.contactPerson}
                            {visit.contactDesignation ? ` (${visit.contactDesignation})` : ""}
                          </span>
                        )}
                        {visit.phone && ` · 📞 ${visit.phone}`}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      {visit.outcome && (
                        <span className="badge-status active">
                          {visit.outcome}
                        </span>
                      )}
                      {isWithin12Hours(visit.createdAt) ? (
                        <button
                          type="button"
                          className="members-action-btn"
                          onClick={() => handleOpenEdit(visit)}
                          title="Edit visit and manage attachments (within 12 hours of submission)"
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

                  {!isWithin12Hours(visit.createdAt) && (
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

                  <div style={{ marginBottom: "8px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Reason for Visit
                    </div>
                    <div style={{ fontSize: "13px", color: "#0f172a", marginTop: "2px", fontWeight: 500 }}>
                      {visit.purpose}
                    </div>
                  </div>

                  <div style={{ marginBottom: "8px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                      Conversation & Discussion Summary
                    </div>
                    <div style={{ fontSize: "13px", color: "#334155", marginTop: "2px", whiteSpace: "pre-line", lineHeight: 1.5 }}>
                      {visit.discussionSummary}
                    </div>
                  </div>

                  {visit.nextFollowUpDate && (
                    <div style={{ fontSize: "12px", color: "#b91c1c", fontWeight: 600, marginTop: "8px", marginBottom: "8px" }}>
                      🔔 Next Follow-Up: {visit.nextFollowUpDate}
                    </div>
                  )}

                  {/* Attachments Section */}
                  <div style={{ paddingTop: "10px", borderTop: "1px dashed #e2e8f0" }}>
                    <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", textTransform: "uppercase", marginBottom: "8px" }}>
                      Site & Machine Attachments ({visit.attachments?.length || 0}):
                    </div>
                    {visit.attachments && visit.attachments.length > 0 ? (
                      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                        {visit.attachments.map((att) => {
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
