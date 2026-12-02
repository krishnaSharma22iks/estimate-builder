import AttachProductSelector from "./AttachProductSelector.jsx";

export default function QuotationAttachments({
  attachments = [],
  products = [],
  categories = [],
  onChange,
  onAttach,
}) {
  const updateAttachment = (index, field, value) => {
    onChange(
      attachments.map((attachment, attachmentIndex) =>
        attachmentIndex === index
          ? { ...attachment, [field]: value }
          : attachment
      )
    );
  };

  const moveAttachment = (index, offset) => {
    const nextIndex = index + offset;
    if (nextIndex < 0 || nextIndex >= attachments.length) return;
    const reordered = [...attachments];
    [reordered[index], reordered[nextIndex]] = [
      reordered[nextIndex],
      reordered[index],
    ];
    onChange(reordered.map((attachment, sortOrder) => ({
      ...attachment,
      sortOrder,
    })));
  };

  const updateTechnicalBlock = (attachmentIndex, blockIndex, nextBlock) => {
    onChange(
      attachments.map((attachment, index) =>
        index === attachmentIndex
          ? {
              ...attachment,
              technicalContentBlocks: attachment.technicalContentBlocks.map(
                (block, currentBlockIndex) =>
                  currentBlockIndex === blockIndex ? nextBlock : block
              ),
            }
          : attachment
      )
    );
  };

  return (
    <section className="quotation-attachments">
      <div className="quotation-attachments-heading">
        <h4>Attach Products</h4>
        <p>These are estimate-specific snapshots, separate from both product masters.</p>
      </div>
      <AttachProductSelector
        products={products}
        categories={categories}
        onAttach={onAttach}
      />
      {attachments.map((attachment, index) => (
        <div className="quotation-attachment-card" key={attachment.clientId || `${attachment.sourceProductId}-${index}`}>
          <div className="quotation-attachment-title">
            <label>
              Product name
              <input
                type="text"
                value={attachment.productName || ""}
                onChange={(event) => updateAttachment(index, "productName", event.target.value)}
              />
            </label>
            <label>
              Model
              <input
                type="text"
                value={attachment.model || ""}
                onChange={(event) => updateAttachment(index, "model", event.target.value)}
              />
            </label>
          </div>
          <label>
            Quantity
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={attachment.quantity}
              onChange={(event) => updateAttachment(index, "quantity", event.target.value)}
            />
          </label>
          <label>
            Unit price (optional)
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="Leave blank to include content only"
              value={attachment.unitPrice ?? ""}
              onChange={(event) => updateAttachment(index, "unitPrice", event.target.value)}
            />
          </label>
          <label className="quotation-attachment-include">
            <input
              type="checkbox"
              checked={attachment.includeTechnicalContent !== false}
              onChange={(event) =>
                updateAttachment(index, "includeTechnicalContent", event.target.checked)
              }
            />
            Include technical content
          </label>
          <label className="quotation-attachment-include">
            <input
              type="checkbox"
              checked={attachment.chargeSeparately === true}
              onChange={(event) =>
                updateAttachment(index, "chargeSeparately", event.target.checked)
              }
            />
            Charge separately as Additional Item
          </label>
          <div className="quotation-attachment-actions">
            <button type="button" disabled={index === 0} onClick={() => moveAttachment(index, -1)}>
              Move up
            </button>
            <button
              type="button"
              disabled={index === attachments.length - 1}
              onClick={() => moveAttachment(index, 1)}
            >
              Move down
            </button>
            <button
              type="button"
              onClick={() => onChange(attachments.filter((_, attachmentIndex) => attachmentIndex !== index))}
            >
              Remove
            </button>
          </div>
          <details className="quotation-attachment-technical">
            <summary>Edit estimate-specific description and technical content</summary>
            <label>
              Description
              <textarea
                value={attachment.description || ""}
                onChange={(event) => updateAttachment(index, "description", event.target.value)}
              />
            </label>
            {(attachment.technicalContentBlocks || []).map((block, blockIndex) => {
              const content =
                block.content && typeof block.content === "object"
                  ? block.content
                  : { text: String(block.content || "") };
              const bodyValue =
                block.type === "table"
                  ? JSON.stringify(content.rows || [], null, 2)
                  : content.html || content.text || "";
              return (
                <div className="quotation-attachment-technical-block" key={block.id || blockIndex}>
                  <label>
                    Block title
                    <input
                      type="text"
                      value={content.title || ""}
                      onChange={(event) =>
                        updateTechnicalBlock(index, blockIndex, {
                          ...block,
                          content: { ...content, title: event.target.value },
                        })
                      }
                    />
                  </label>
                  <label>
                    {block.type === "table" ? "Table rows (JSON)" : "Technical content"}
                    <textarea
                      value={bodyValue}
                      onChange={(event) => {
                        let updatedContent = { ...content };
                        if (block.type === "table") {
                          try {
                            updatedContent.rows = JSON.parse(event.target.value);
                          } catch {
                            updatedContent.text = event.target.value;
                          }
                        } else {
                          updatedContent.html = event.target.value;
                        }
                        updateTechnicalBlock(index, blockIndex, {
                          ...block,
                          content: updatedContent,
                        });
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </details>
        </div>
      ))}
    </section>
  );
}
