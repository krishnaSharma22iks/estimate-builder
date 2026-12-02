import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure upload directory exists
export const UPLOAD_ATTACHMENTS_DIR = path.resolve(__dirname, "../../uploads/attachments");
if (!fs.existsSync(UPLOAD_ATTACHMENTS_DIR)) {
  fs.mkdirSync(UPLOAD_ATTACHMENTS_DIR, { recursive: true });
}

// Maximum file size: 10 MB
export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

// Allowed MIME types
export const ALLOWED_MIME_TYPES = new Set([
  // Images
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  // PDF
  "application/pdf",
  // Word
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Excel
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

// Allowed extensions
export const ALLOWED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
]);

// Blocked dangerous extensions
const DANGEROUS_EXTENSIONS = new Set([
  ".exe", ".bat", ".cmd", ".sh", ".bash", ".js", ".mjs", ".vbs",
  ".ps1", ".msi", ".jar", ".php", ".py", ".pl", ".com", ".scr"
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_ATTACHMENTS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const rawBase = path.basename(file.originalname, ext);
    // Sanitize base name
    const sanitizedBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50) || "file";
    const uniqueHash = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    const storedName = `${uniqueHash}-${sanitizedBase}${ext}`;
    cb(null, storedName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();

  if (DANGEROUS_EXTENSIONS.has(ext)) {
    return cb(new Error(`File type ${ext} is restricted for security.`));
  }

  if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      new Error(
        `Unsupported file type (${ext || file.mimetype}). Allowed types: JPG, JPEG, PNG, WEBP, PDF, DOC, DOCX, XLS, XLSX.`
      )
    );
  }

  cb(null, true);
};

export const uploadAttachment = multer({
  storage,
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE,
  },
  fileFilter,
});

/**
 * Middleware wrapper for single photo/file upload
 */
export const handleSingleUpload = (fieldName = "photo") => {
  const single = uploadAttachment.single(fieldName);
  return (req, res, next) => {
    single(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ message: "File exceeds the maximum size limit of 10MB." });
        }
        return res.status(400).json({ message: `Upload error: ${err.message}` });
      } else if (err) {
        return res.status(400).json({ message: err.message });
      }
      next();
    });
  };
};

/**
 * Middleware wrapper for multiple files upload
 */
export const handleMultipleUpload = (fieldName = "attachments", maxCount = 10) => {
  const arrayUpload = uploadAttachment.array(fieldName, maxCount);
  return (req, res, next) => {
    arrayUpload(req, res, (err) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ message: "One or more files exceed the maximum size limit of 10MB." });
        }
        if (err.code === "LIMIT_UNEXPECTED_FILE") {
          return res.status(400).json({ message: `Maximum ${maxCount} files allowed at once.` });
        }
        return res.status(400).json({ message: `Upload error: ${err.message}` });
      } else if (err) {
        return res.status(400).json({ message: err.message });
      }
      next();
    });
  };
};
