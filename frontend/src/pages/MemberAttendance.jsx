import { useEffect, useState } from "react";
import api from "../services/api";
import FileAttachmentUpload, {
  getAttachmentViewUrl,
  getAttachmentDownloadUrl,
} from "../components/FileAttachmentUpload";
import "./MembersManagement.css";

export default function MemberAttendance() {
  const [todayAttendance, setTodayAttendance] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [photoFiles, setPhotoFiles] = useState([]); // Array with max 1 photo
  const [previewModalImg, setPreviewModalImg] = useState(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [todayRes, historyRes] = await Promise.all([
        api.get("/members/attendance/today"),
        api.get("/members/attendance/history"),
      ]);
      setTodayAttendance(todayRes.data?.attendance || null);
      setHistory(historyRes.data?.history || []);
    } catch (err) {
      console.error("Load attendance failed:", err);
      setError(err.response?.data?.message || "Failed to load attendance records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleClockIn = async () => {
    try {
      setActionBusy(true);
      setError("");
      setSuccess("");

      const formData = new FormData();
      if (location) formData.append("location", location);
      if (notes) formData.append("notes", notes);
      if (photoFiles.length > 0) {
        formData.append("photo", photoFiles[0]);
      }

      const res = await api.post("/members/attendance/clock-in", formData);
      setSuccess(res.data?.message || "Clocked in successfully!");
      setLocation("");
      setNotes("");
      setPhotoFiles([]);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to clock in.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleClockOut = async () => {
    try {
      setActionBusy(true);
      setError("");
      setSuccess("");

      const formData = new FormData();
      if (location) formData.append("location", location);
      if (notes) formData.append("notes", notes);
      if (photoFiles.length > 0) {
        formData.append("photo", photoFiles[0]);
      }

      const res = await api.post("/members/attendance/clock-out", formData);
      setSuccess(res.data?.message || "Clocked out successfully!");
      setLocation("");
      setNotes("");
      setPhotoFiles([]);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to clock out.");
    } finally {
      setActionBusy(false);
    }
  };

  const isClockedIn = todayAttendance?.status === "CLOCKED_IN";
  const isClockedOut = todayAttendance?.status === "CLOCKED_OUT";

  return (
    <div className="members-page">
      <div className="members-header">
        <div>
          <div className="members-eyebrow">Employee Portal</div>
          <h1 className="members-title">Attendance & Punch In/Out</h1>
          <p className="members-subtitle">
            Log your daily working hours, field locations, attach punch verification photos, and view records.
          </p>
        </div>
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

      {/* Punch Action Card */}
      <div className="members-card" style={{ marginBottom: "24px", padding: "24px" }}>
        <h3 style={{ margin: "0 0 16px", fontSize: "18px", color: "#111827" }}>
          Today's Attendance Status
        </h3>

        <div style={{ display: "flex", gap: "24px", alignItems: "flex-start", flexWrap: "wrap", marginBottom: "20px" }}>
          {/* Status Box */}
          <div
            style={{
              padding: "20px 24px",
              borderRadius: "8px",
              background: isClockedIn ? "#ecfdf5" : isClockedOut ? "#f0f9ff" : "#fef2f2",
              border: `1px solid ${isClockedIn ? "#a7f3d0" : isClockedOut ? "#bae6fd" : "#fecaca"}`,
              minWidth: "220px",
              flex: "0 0 auto",
            }}
          >
            <div style={{ fontSize: "12px", color: "#6b7280", fontWeight: 700, letterSpacing: "0.5px" }}>CURRENT STATE</div>
            <div
              style={{
                fontSize: "20px",
                fontWeight: 700,
                color: isClockedIn ? "#065f46" : isClockedOut ? "#0369a1" : "#991b1b",
                marginTop: "4px",
              }}
            >
              {isClockedIn ? "🟢 Clocked In" : isClockedOut ? "✅ Clocked Out (Done)" : "⚪ Not Clocked In"}
            </div>
            {todayAttendance?.clockIn && (
              <div style={{ fontSize: "12px", color: "#4b5563", marginTop: "8px" }}>
                Punch In: <strong>{new Date(todayAttendance.clockIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong>
              </div>
            )}
            {todayAttendance?.clockOut && (
              <div style={{ fontSize: "12px", color: "#4b5563", marginTop: "4px" }}>
                Punch Out: <strong>{new Date(todayAttendance.clockOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</strong>
              </div>
            )}
            {todayAttendance?.workingHours !== null && todayAttendance?.workingHours !== undefined && (
              <div style={{ fontSize: "13px", color: "#0369a1", fontWeight: 700, marginTop: "6px" }}>
                Total: {todayAttendance.workingHours} hours
              </div>
            )}

            {/* Today's Uploaded Photos Preview */}
            {todayAttendance?.attachments && todayAttendance.attachments.length > 0 && (
              <div style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px dashed #cbd5e1" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "#475569", marginBottom: "6px" }}>
                  TODAY'S PHOTOS:
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {todayAttendance.attachments.map((att) => (
                    <div key={att.id} style={{ textAlign: "center" }}>
                      <img
                        src={getAttachmentViewUrl(att.id)}
                        alt={att.originalName}
                        style={{
                          width: "48px",
                          height: "48px",
                          borderRadius: "6px",
                          objectFit: "cover",
                          cursor: "pointer",
                          border: "1px solid #cbd5e1",
                        }}
                        onClick={() => setPreviewModalImg({ url: getAttachmentViewUrl(att.id), name: att.originalName })}
                      />
                      <div style={{ fontSize: "10px", color: "#64748b", marginTop: "2px" }}>
                        {att.recordType === "ATTENDANCE_IN" ? "In Photo" : "Out Photo"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Action Form */}
          <div style={{ flex: 1, minWidth: "280px" }}>
            <div className="members-form-group" style={{ marginBottom: "10px" }}>
              <label>Location / Site</label>
              <input
                type="text"
                placeholder="e.g. Head Office / Client Workshop, Manesar"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="members-form-group" style={{ marginBottom: "12px" }}>
              <label>Punch Notes (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Started shift / Completed evening maintenance"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {/* Photo Attachment component for Clock In / Out */}
            <div style={{ marginBottom: "16px" }}>
              <FileAttachmentUpload
                files={photoFiles}
                onFilesChange={setPhotoFiles}
                accept="image/*"
                multiple={false}
                label={isClockedIn ? "Attach Clock Out Photo (Optional)" : "Attach Clock In Photo (Optional)"}
                helperText="Take or upload a site selfie/verification photo (Max 10MB)"
                disabled={actionBusy}
              />
            </div>

            <div style={{ display: "flex", gap: "12px" }}>
              {!isClockedIn ? (
                <button
                  type="button"
                  className="members-btn-primary"
                  style={{ background: "#059669", padding: "10px 24px", fontSize: "14px" }}
                  disabled={actionBusy}
                  onClick={handleClockIn}
                >
                  {actionBusy ? "Processing..." : "⏱ Clock In Now"}
                </button>
              ) : (
                <button
                  type="button"
                  className="members-btn-primary"
                  style={{ background: "#dc2626", padding: "10px 24px", fontSize: "14px" }}
                  disabled={actionBusy}
                  onClick={handleClockOut}
                >
                  {actionBusy ? "Processing..." : "⏱ Clock Out Now"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="members-card">
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e7eb" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0f172a" }}>
            Your Attendance History
          </h3>
        </div>
        <div className="members-table-wrap">
          <table className="members-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Clock In</th>
                <th>Clock Out</th>
                <th>Working Hours</th>
                <th>Location / Notes</th>
                <th>Photo Proofs</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center", padding: "32px" }}>
                    Loading history...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="members-empty">
                      <h3>No attendance records yet</h3>
                      <p>Use the Clock In button above to record your first punch.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                history.map((record) => (
                  <tr key={record.id}>
                    <td><strong>{record.date}</strong></td>
                    <td>{new Date(record.clockIn).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</td>
                    <td>
                      {record.clockOut
                        ? new Date(record.clockOut).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : "-"}
                    </td>
                    <td>{record.workingHours !== null ? `${record.workingHours} hrs` : "In Progress"}</td>
                    <td>
                      <div>{record.clockInLocation || record.clockOutLocation || "-"}</div>
                      {(record.clockInNotes || record.clockOutNotes) && (
                        <div className="members-user-subtext">
                          {record.clockInNotes || record.clockOutNotes}
                        </div>
                      )}
                    </td>
                    <td>
                      {record.attachments && record.attachments.length > 0 ? (
                        <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                          {record.attachments.map((att) => (
                            <div key={att.id} style={{ position: "relative" }}>
                              <img
                                src={getAttachmentViewUrl(att.id)}
                                alt={att.originalName}
                                title={`${att.recordType === "ATTENDANCE_IN" ? "Clock In" : "Clock Out"} Photo: ${att.originalName}`}
                                style={{
                                  width: "36px",
                                  height: "36px",
                                  borderRadius: "6px",
                                  objectFit: "cover",
                                  cursor: "pointer",
                                  border: "1px solid #cbd5e1",
                                }}
                                onClick={() => setPreviewModalImg({ url: getAttachmentViewUrl(att.id), name: att.originalName })}
                              />
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>No photo</span>
                      )}
                    </td>
                    <td>
                      <span className={`badge-status ${record.status === "CLOCKED_OUT" ? "active" : "inactive"}`}>
                        {record.status === "CLOCKED_OUT" ? "Completed" : "Clocked In"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
