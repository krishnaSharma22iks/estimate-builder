import { useState, useRef } from "react";
import { API_BASE_URL } from "../services/api";
import "./FileAttachmentUpload.css";

export const getAttachmentViewUrl = (id) => {
  const token = localStorage.getItem("estimate-builder-session") || "";
  return `${API_BASE_URL}/members/attachments/${id}/view?token=${encodeURIComponent(token)}`;
};

export const getAttachmentDownloadUrl = (id) => {
  const token = localStorage.getItem("estimate-builder-session") || "";
  return `${API_BASE_URL}/members/attachments/${id}/download?token=${encodeURIComponent(token)}`;
};

export const formatFileSize = (bytes) => {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
};

export const isImageFile = (mimeType = "", fileName = "") => {
  if (mimeType.startsWith("image/")) return true;
  return /\.(jpg|jpeg|png|webp|gif)$/i.test(fileName);
};

export const getFileIcon = (mimeType = "", fileName = "") => {
  const name = fileName.toLowerCase();
  if (mimeType.startsWith("image/") || /\.(jpg|jpeg|png|webp)$/i.test(name)) return "🖼️";
  if (mimeType === "application/pdf" || name.endsWith(".pdf")) return "📄";
  if (mimeType.includes("word") || name.endsWith(".doc") || name.endsWith(".docx")) return "📝";
  if (mimeType.includes("excel") || mimeType.includes("spreadsheet") || name.endsWith(".xls") || name.endsWith(".xlsx")) return "📊";
  return "📎";
};

export default function FileAttachmentUpload({
  files = [],
  onFilesChange,
  existingAttachments = [],
  onDeleteExisting,
  accept = ".jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.xls,.xlsx",
  multiple = true,
  maxSizeMB = 10,
  label = "Upload Attachments",
  helperText = "Supported formats: JPG, PNG, PDF, Word, Excel (Max 10MB each)",
  disabled = false,
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [previewModalImg, setPreviewModalImg] = useState(null);
  const fileInputRef = useRef(null);

  const validateAndAddFiles = (incomingList) => {
    setErrorMsg("");
    const validFiles = [];
    const maxSizeBytes = maxSizeMB * 1024 * 1024;

    for (const file of incomingList) {
      if (file.size > maxSizeBytes) {
        setErrorMsg(`"${file.name}" exceeds the maximum limit of ${maxSizeMB}MB.`);
        return;
      }
      validFiles.push(file);
    }

    if (multiple) {
      onFilesChange([...files, ...validFiles]);
    } else {
      onFilesChange(validFiles.slice(0, 1));
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndAddFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      validateAndAddFiles(Array.from(e.target.files));
      e.target.value = ""; // Reset for re-selection
    }
  };

  const removePendingFile = (indexToRemove) => {
    const updated = files.filter((_, idx) => idx !== indexToRemove);
    onFilesChange(updated);
  };

  return (
    <div className="file-attachment-section">
      <div className="file-attachment-header">
        <label className="file-attachment-title">{label}</label>
        {helperText && <span className="file-attachment-helper">{helperText}</span>}
      </div>

      {errorMsg && (
        <div className="file-attachment-error">
          <span>⚠️ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")}>×</button>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        className={`file-drop-zone ${isDragging ? "is-dragover" : ""} ${disabled ? "is-disabled" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !disabled && fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          style={{ display: "none" }}
          onChange={handleFileInputChange}
          disabled={disabled}
        />
        <div className="drop-zone-icon">☁️</div>
        <div className="drop-zone-text">
          <strong>Drag & drop file{multiple ? "s" : ""} here</strong> or <span className="browse-link">browse files</span>
        </div>
        <div className="drop-zone-sub">
          {multiple ? "Select one or multiple files" : "Select a photo or document"} (Up to {maxSizeMB}MB)
        </div>
      </div>

      {/* Pending Files (Selected for upload) */}
      {files.length > 0 && (
        <div className="pending-files-container">
          <div className="attachment-list-heading">Files to Upload ({files.length}):</div>
          <div className="attachment-chips-grid">
            {files.map((file, idx) => {
              const isImg = isImageFile(file.type, file.name);
              const previewUrl = isImg ? URL.createObjectURL(file) : null;

              return (
                <div key={idx} className="attachment-chip">
                  {isImg && previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={file.name}
                      className="attachment-thumb"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewModalImg({ url: previewUrl, name: file.name });
                      }}
                    />
                  ) : (
                    <span className="attachment-icon-badge">{getFileIcon(file.type, file.name)}</span>
                  )}
                  <div className="attachment-meta">
                    <span className="attachment-name" title={file.name}>
                      {file.name}
                    </span>
                    <span className="attachment-size">{formatFileSize(file.size)}</span>
                  </div>
                  <button
                    type="button"
                    className="attachment-remove-btn"
                    title="Remove file"
                    onClick={(e) => {
                      e.stopPropagation();
                      removePendingFile(idx);
                    }}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Existing Saved Attachments */}
      {existingAttachments.length > 0 && (
        <div className="existing-attachments-container">
          <div className="attachment-list-heading">Attached Files ({existingAttachments.length}):</div>
          <div className="attachment-chips-grid">
            {existingAttachments.map((att) => {
              const isImg = isImageFile(att.mimeType, att.originalName);
              const viewUrl = getAttachmentViewUrl(att.id);
              const downloadUrl = getAttachmentDownloadUrl(att.id);

              return (
                <div key={att.id} className="attachment-chip is-existing">
                  {isImg ? (
                    <img
                      src={viewUrl}
                      alt={att.originalName}
                      className="attachment-thumb"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPreviewModalImg({ url: viewUrl, name: att.originalName });
                      }}
                    />
                  ) : (
                    <span className="attachment-icon-badge">{getFileIcon(att.mimeType, att.originalName)}</span>
                  )}
                  <div className="attachment-meta">
                    <span className="attachment-name" title={att.originalName}>
                      {att.originalName}
                    </span>
                    <span className="attachment-size">{formatFileSize(att.fileSize)}</span>
                  </div>
                  <div className="attachment-chip-actions">
                    <a
                      href={downloadUrl}
                      download={att.originalName}
                      className="attachment-action-icon"
                      title="Download File"
                      onClick={(e) => e.stopPropagation()}
                    >
                      ⬇
                    </a>
                    {onDeleteExisting && (
                      <button
                        type="button"
                        className="attachment-remove-btn"
                        title="Delete attachment"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Delete attachment "${att.originalName}"?`)) {
                            onDeleteExisting(att.id);
                          }
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Image Preview Lightbox Modal */}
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
