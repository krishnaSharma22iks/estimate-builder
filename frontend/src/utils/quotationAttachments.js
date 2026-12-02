const createId = () =>
  `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

const parseValue = (value, fallback) => {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

export const createQuotationAttachmentSnapshot = (
  product,
  defaults = {},
  sortOrder = 0
) => ({
  clientId: createId(),
  sourceProductId: product.id,
  productName: product.name || "",
  model: product.model || "",
  categoryName:
    typeof product.category === "string"
      ? product.category
      : product.category?.name || "",
  description: product.description || "",
  machineImage: product.machineImage || "",
  specifications: [
    ...(product.effectiveWidth
      ? [{ label: "Effective Width", value: product.effectiveWidth }]
      : []),
    ...(product.effectiveLength
      ? [{ label: "Effective Length", value: product.effectiveLength }]
      : []),
    ...(product.fullWidth
      ? [{ label: "Full Width", value: product.fullWidth }]
      : []),
    ...(product.sourcePower
      ? [{ label: "Source Power", value: product.sourcePower }]
      : []),
    ...(product.fullLength
      ? [{ label: "Full Length", value: product.fullLength }]
      : []),
  ],
  includedItems: Array.isArray(product.includedItems)
    ? product.includedItems.map((item) => ({ ...item }))
    : [],
  technicalContentBlocks: Array.isArray(product.technicalContentBlocks)
    ? product.technicalContentBlocks.map((block, index) => ({
        ...block,
        id: createId(),
        sortOrder: index,
        content: parseValue(block.content, {}),
      }))
    : [],
  quantity: defaults.quantity ?? 1,
  unit: product.unit || "Nos",
  unitPrice:
    product.priceEntered !== false && Number(product.price) > 0
      ? String(product.price)
      : "",
  includeTechnicalContent: defaults.includeTechnicalContent !== false,
  chargeSeparately: false,
  sortOrder,
});
