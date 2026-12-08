import {
  getAttachmentDownloadUrl,
  getAttachmentViewUrl,
  isImageFile,
} from "./FileAttachmentUpload";

export default function ActivityAttachments({ attachments = [] }) {
  if (!attachments.length) return <span className="activity-muted">No attachments</span>;
  return (
    <div className="activity-attachments">
      {attachments.map((attachment) => (
        <a
          key={attachment.id}
          className="activity-attachment"
          href={getAttachmentDownloadUrl(attachment.id)}
          target="_blank"
          rel="noreferrer"
        >
          {isImageFile(attachment.mimeType, attachment.originalName) && (
            <img src={getAttachmentViewUrl(attachment.id)} alt="" />
          )}
          <span>{attachment.originalName}</span>
        </a>
      ))}
    </div>
  );
}
