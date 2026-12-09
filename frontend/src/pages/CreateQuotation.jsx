import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";

import "./CreateQuotation.css";
import { normalizeRichTextPaste } from "../utils/technicalRichText.js";
import QuotationAttachments from "../components/QuotationAttachments.jsx";
import { createQuotationAttachmentSnapshot } from "../utils/quotationAttachments.js";

const API_BASE = API_BASE_URL;
const DEFAULT_SALESPERSON_NAME = "AJAY SURYA";
const DEFAULT_SALESPERSON_MOBILE = "+91 96252 11358";
const DEFAULT_TIME_OF_SHIPMENT =
  "45 Days After Receipt of Your Firm Order with Advance Payment";
const DEFAULT_TERMS_OF_PAYMENT =
  "100% Advance Payment with All Applicable Taxes Before Dispatch.";

// =====================================================
// HELPERS
// =====================================================

const createId = () =>
  `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 9)}`;

const formatCurrency = (value) => {
  const number = Number(value || 0);

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(number);
};

const parseJson = (value, fallback = null) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  if (typeof value !== "string") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

// =====================================================
// TECHNICAL CONTENT HELPERS
// =====================================================

const createEmptyTable = () => [
  ["", "", ""],
  ["", "", ""],
];

const createTechnicalBlock = (
  type = "rich_paragraph",
  sortOrder = 0
) => ({
  id: createId(),

  type,

  sortOrder,

  content: {
    title: "",
    html: "",
    text: "",
    bullets:
      type === "bullet_list"
        ? [""]
        : [],

    rows:
      type === "table"
        ? createEmptyTable()
        : [],

    imageUrl: "",
    imageName: "",

    partName: "",
    description: "",

    parts: [],
  },
});

const normalizeTechnicalBlock = (
  block,
  index = 0
) => {
  if (!block) {
    return createTechnicalBlock(
      "rich_paragraph",
      index
    );
  }

  const oldType = String(
    block.type || "rich_paragraph"
  );

  // Backward compatibility with older Product Builder
  const typeMap = {
    text: "rich_paragraph",
    heading: "rich_paragraph",
    specification: "rich_paragraph",
    image: "image_machine_part",
  };

  const type =
    typeMap[oldType] || oldType;

  let content = parseJson(
    block.content,
    {}
  );

  if (
    !content ||
    typeof content !== "object"
  ) {
    content = {};
  }

  let rows = Array.isArray(
    content.rows
  )
    ? content.rows
    : [];

  if (
    type === "table" &&
    rows.length === 0
  ) {
    rows = createEmptyTable();
  }

  let bullets = [];

  if (
    Array.isArray(
      content.bullets
    )
  ) {
    bullets = content.bullets;
  } else if (
    Array.isArray(
      content.items
    )
  ) {
    bullets = content.items;
  } else if (
    type === "bullet_list"
  ) {
    bullets = [""];
  }

  let parts = Array.isArray(
    content.parts
  )
    ? content.parts
    : [];

  parts = parts.map(
    (part) => ({
      id:
        part?.id ||
        createId(),

      type:
        part?.type ||
        "rich_paragraph",

      title:
        part?.title ||
        "",

      html:
        part?.html ||
        "",

      text:
        part?.text ||
        "",

      bullets:
        Array.isArray(
          part?.bullets
        )
          ? part.bullets
          : [],

      rows:
        Array.isArray(
          part?.rows
        )
          ? part.rows
          : [],

      imageUrl:
        part?.imageUrl ||
        "",

      imageName:
        part?.imageName ||
        "",

      partName:
        part?.partName ||
        "",

      description:
        part?.description ||
        "",
    })
  );

  return {
    id:
      block.id ||
      createId(),

    type,

    sortOrder:
      Number.isFinite(
        Number(block.sortOrder)
      )
        ? Number(
            block.sortOrder
          )
        : index,

    content: {
      title:
        content.title ||
        "",

      html:
        content.html ||
        "",

      text:
        content.text ||
        "",

      bullets,

      rows,

      imageUrl:
        content.imageUrl ||
        "",

      imageName:
        content.imageName ||
        "",

      partName:
        content.partName ||
        content.imageName ||
        "",

      description:
        content.description ||
        "",

      parts,
    },
  };
};

// =====================================================
// DEEP COPY TECHNICAL CONTENT
// =====================================================

const cloneTechnicalBlocks = (
  blocks
) => {
  if (
    !Array.isArray(blocks)
  ) {
    return [];
  }

  return blocks.map(
    (block, index) => {
      const normalized =
        normalizeTechnicalBlock(
          block,
          index
        );

      return {
        ...normalized,

        id: createId(),

        sortOrder: index,

        content: {
          ...normalized.content,

          rows:
            Array.isArray(
              normalized
                .content
                .rows
            )
              ? normalized.content.rows.map(
                  (row) =>
                    Array.isArray(
                      row
                    )
                      ? [
                          ...row,
                        ]
                      : [
                          String(
                            row ||
                              ""
                          ),
                        ]
                )
              : [],

          bullets:
            Array.isArray(
              normalized
                .content
                .bullets
            )
              ? [
                  ...normalized
                    .content
                    .bullets,
                ]
              : [],

          parts:
            Array.isArray(
              normalized
                .content
                .parts
            )
              ? normalized.content.parts.map(
                  (
                    part
                  ) => ({
                    ...part,

                    id:
                      createId(),

                    bullets:
                      Array.isArray(
                        part.bullets
                      )
                        ? [
                            ...part.bullets,
                          ]
                        : [],

                    rows:
                      Array.isArray(
                        part.rows
                      )
                        ? part.rows.map(
                            (
                              row
                            ) =>
                              Array.isArray(
                                row
                              )
                                ? [
                                    ...row,
                                  ]
                                : [
                                    String(
                                      row ||
                                        ""
                                    ),
                                  ]
                          )
                        : [],
                  })
                )
              : [],
        },
      };
    }
  );
};

// =====================================================
// CLEAN TECHNICAL BLOCKS FOR API
// =====================================================

const cleanTechnicalBlocksForPayload =
  (blocks) => {
    if (
      !Array.isArray(blocks)
    ) {
      return [];
    }

    return blocks
      .filter(
        (block) =>
          block &&
          block.type
      )
      .map(
        (
          block,
          index
        ) => {
          const normalized =
            normalizeTechnicalBlock(
              block,
              index
            );

          const content =
            normalized.content ||
            {};

          return {
            type:
              normalized.type,

            sortOrder:
              index,

            content: {
              title:
                String(
                  content.title ||
                    ""
                ).trim(),

              html:
                content.html ||
                "",

              text:
                content.text ||
                "",

              bullets:
                Array.isArray(
                  content.bullets
                )
                  ? content.bullets.map(
                      (
                        bullet
                      ) =>
                        String(
                          bullet ||
                            ""
                        )
                    )
                  : [],

              rows:
                normalized.type ===
                "table"
                  ? ensureTableRowsStatic(
                      content.rows
                    ).map(
                      (
                        row
                      ) =>
                        row.map(
                          (
                            cell
                          ) =>
                            String(
                              cell ||
                                ""
                            )
                        )
                    )
                  : [],

              imageUrl:
                content.imageUrl ||
                "",

              imageName:
                content.imageName ||
                "",

              partName:
                content.partName ||
                "",

              description:
                content.description ||
                "",

              parts:
                Array.isArray(
                  content.parts
                )
                  ? content.parts.map(
                      (
                        part
                      ) => ({
                        type:
                          part.type ||
                          "rich_paragraph",

                        title:
                          part.title ||
                          "",

                        html:
                          part.html ||
                          "",

                        text:
                          part.text ||
                          "",

                        bullets:
                          Array.isArray(
                            part.bullets
                          )
                            ? part.bullets.map(
                                (
                                  bullet
                                ) =>
                                  String(
                                    bullet ||
                                      ""
                                  )
                              )
                            : [],

                        rows:
                          Array.isArray(
                            part.rows
                          )
                            ? part.rows.map(
                                (
                                  row
                                ) =>
                                  Array.isArray(
                                    row
                                  )
                                    ? row.map(
                                        (
                                          cell
                                        ) =>
                                          String(
                                            cell ||
                                              ""
                                          )
                                      )
                                    : [
                                        String(
                                          row ||
                                            ""
                                        ),
                                      ]
                              )
                            : [],

                        imageUrl:
                          part.imageUrl ||
                          "",

                        imageName:
                          part.imageName ||
                          "",

                        partName:
                          part.partName ||
                          "",

                        description:
                          part.description ||
                          "",
                      })
                    )
                  : [],
            },
          };
        }
      );
  };

// =====================================================
// STATIC TABLE NORMALIZER
// =====================================================

const ensureTableRowsStatic =
  (rows) => {
    if (
      !Array.isArray(rows) ||
      rows.length === 0
    ) {
      return createEmptyTable();
    }

    const normalized =
      rows.map(
        (row) =>
          Array.isArray(row)
            ? [
                ...row,
              ]
            : [
                String(
                  row || ""
                ),
              ]
      );

    const columnCount =
      Math.max(
        1,
        ...normalized.map(
          (row) =>
            row.length
        )
      );

    return normalized.map(
      (row) => {
        const next = [
          ...row,
        ];

        while (
          next.length <
          columnCount
        ) {
          next.push("");
        }

        return next;
      }
    );
  };

// =====================================================
// RICH TEXT EDITOR
// =====================================================

function RichTextEditor({
  value,
  onChange,
  placeholder = "Enter technical content...",
}) {
  const editorRef = useRef(null);
  const lastValueRef = useRef(value || "");
  const savedSelectionRef = useRef(null);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
  };

  useEffect(() => {
    const editor = editorRef.current;

    if (!editor) {
      return;
    }

    const incomingValue = value || "";

    if (
      document.activeElement !== editor &&
      lastValueRef.current !== incomingValue
    ) {
      editor.innerHTML = incomingValue;
    }

    if (
      lastValueRef.current === "" &&
      editor.innerHTML === ""
    ) {
      editor.innerHTML = incomingValue;
    }

    lastValueRef.current = incomingValue;
  }, [value]);

  const emitChange = () => {
    const html = editorRef.current?.innerHTML || "";

    lastValueRef.current = html;
    onChange(html);
  };

  const handlePaste = (event) => {
    event.preventDefault();
    const clipboard = event.clipboardData;
    const html = normalizeRichTextPaste(
      clipboard.getData("text/html"),
      clipboard.getData("text/plain")
    );

    if (html) {
      document.execCommand(
        "insertHTML",
        false,
        html
      );
      emitChange();
    }
  };

  const runCommand = (
    command,
    commandValue = null
  ) => {
    const editor = editorRef.current;

    if (!editor) {
      return;
    }

    editor.focus();
    restoreSelection();

    try {
      document.execCommand(
        command,
        false,
        commandValue
      );
    } catch (error) {
      console.error(
        "Rich text command error:",
        error
      );
    }

    emitChange();
  };

  const handleKeyDown = (e) => {
    if (
      e.ctrlKey &&
      e.key.toLowerCase() === "b"
    ) {
      e.preventDefault();
      runCommand("bold");
    }

    if (
      e.ctrlKey &&
      e.key.toLowerCase() === "i"
    ) {
      e.preventDefault();
      runCommand("italic");
    }

    if (
      e.ctrlKey &&
      e.key.toLowerCase() === "u"
    ) {
      e.preventDefault();
      runCommand("underline");
    }
  };

  return (
    <div className="rich-editor">
      <div className="rich-editor-toolbar">
        {/* FONT FAMILY */}
        <select
          className="rich-editor-select font-family-select"
          title="Font Family"
          defaultValue=""
          onFocus={saveSelection}
          onChange={(e) => {
            if (e.target.value) {
              runCommand("fontName", e.target.value);
            }
            e.target.value = "";
          }}
        >
          <option value="" disabled>Font</option>
          <option value="Helvetica, Arial, sans-serif">Sans-Serif (Helvetica)</option>
          <option value="Times New Roman, Times, serif">Serif (Times New Roman)</option>
          <option value="Courier New, Courier, monospace">Monospace (Courier)</option>
        </select>

        {/* TEXT COLOR */}
        <div className="rich-editor-color-wrap">
          <select
            className="rich-editor-select color-palette-select"
            title="Text Color Palette"
            defaultValue=""
            onFocus={saveSelection}
            onChange={(e) => {
              if (e.target.value) {
                runCommand("foreColor", e.target.value);
              }
              e.target.value = "";
            }}
          >
            <option value="" disabled>Color</option>
            <option value="#000000">Black</option>
            <option value="#475569">Gray</option>
            <option value="#2563eb">Blue</option>
            <option value="#1e3a8a">Navy</option>
            <option value="#dc2626">Red</option>
            <option value="#16a34a">Green</option>
            <option value="#d97706">Amber</option>
            <option value="#7c3aed">Purple</option>
          </select>

          <label className="rich-editor-color-picker-label" title="Custom Text Color">
            <span className="color-icon">🎨</span>
            <input
              type="color"
              className="rich-editor-color-native"
              onFocus={saveSelection}
              onChange={(e) => {
                runCommand("foreColor", e.target.value);
              }}
            />
          </label>
        </div>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Bold"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("bold");
          }}
        >
          <strong>B</strong>
        </button>

        <button
          type="button"
          title="Italic"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("italic");
          }}
        >
          <em>I</em>
        </button>

        <button
          type="button"
          title="Underline"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("underline");
          }}
        >
          <u>U</u>
        </button>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Heading 2"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("formatBlock", "h2");
          }}
        >
          H2
        </button>

        <button
          type="button"
          title="Heading 3"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("formatBlock", "h3");
          }}
        >
          H3
        </button>

        <button
          type="button"
          title="Paragraph"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("formatBlock", "p");
          }}
        >
          P
        </button>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Bullet List"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("insertUnorderedList");
          }}
        >
          • List
        </button>

        <button
          type="button"
          title="Numbered List"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("insertOrderedList");
          }}
        >
          1. List
        </button>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Align Left"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("justifyLeft");
          }}
        >
          L
        </button>

        <button
          type="button"
          title="Align Center"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("justifyCenter");
          }}
        >
          C
        </button>

        <button
          type="button"
          title="Align Right"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("justifyRight");
          }}
        >
          R
        </button>

        <span className="toolbar-divider" />

        <button
          type="button"
          title="Clear Formatting"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand("removeFormat");
          }}
        >
          Clear
        </button>
      </div>

      <div
        ref={editorRef}
        className="rich-editor-content"
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onBlur={() => {
          saveSelection();
          emitChange();
        }}
        onMouseUp={saveSelection}
        onKeyUp={saveSelection}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
        data-placeholder={placeholder}
      />
    </div>
  );
}

// =====================================================
// PRODUCT SPECIFICATIONS
// =====================================================

const getProductSpecifications =
  (product) => {
    if (!product) {
      return [];
    }

    const specifications =
      [];

    const addSpec = (
      label,
      value
    ) => {
      if (!value) {
        return;
      }

      const exists =
        specifications.some(
          (spec) =>
            spec.label
              ?.toLowerCase() ===
            label
              ?.toLowerCase()
        );

      if (!exists) {
        specifications.push({
          id: createId(),
          label,
          value,
        });
      }
    };

    addSpec(
      "Effective Width",
      product.effectiveWidth
    );

    addSpec(
      "Effective Length",
      product.effectiveLength
    );

    addSpec(
      "Full Width",
      product.fullWidth
    );

    addSpec(
      "Source Power",
      product.sourcePower
    );

    addSpec(
      "Full Length",
      product.fullLength
    );

    if (
      Array.isArray(
        product.specifications
      )
    ) {
      product.specifications.forEach(
        (spec) => {
          if (!spec) {
            return;
          }

          addSpec(
            spec.label ||
              spec.name ||
              "",
            spec.value ||
              ""
          );
        }
      );
    }

    if (
      Array.isArray(
        product.customSpecifications
      )
    ) {
      product.customSpecifications.forEach(
        (spec) => {
          if (!spec) {
            return;
          }

          addSpec(
            spec.label ||
              spec.name ||
              "",
            spec.value ||
              ""
          );
        }
      );
    }

    return specifications;
  };

// =====================================================
// INCLUDED ITEMS
// =====================================================

const getProductIncludedItems =
  (product) => {
    if (
      !product ||
      !Array.isArray(
        product.includedItems
      )
    ) {
      return [];
    }

    return product.includedItems.map(
      (
        item,
        index
      ) => ({
        id: createId(),

        itemNumber:
          item.itemNumber ??
          index + 1,

        name:
          item.name ||
          "",

        description:
          item.description ||
          "",

        quantity:
          item.quantity ??
          1,

        unit:
          item.unit ||
          "Nos",

        price:
          Number(
            item.price || 0
          ),

        status:
          item.status ||
          "Included",
      })
    );
  };

// =====================================================
// DESCRIPTION
// =====================================================

const generateDescription =
  (
    product,
    specifications,
    includedItems
  ) => {
    if (!product) {
      return "";
    }

    let description =
      "";

    if (
      product.description
    ) {
      description +=
        product.description;
    }

    if (
      specifications.length >
      0
    ) {
      description +=
        description
          ? "\n\n"
          : "";

      description +=
        "SPECIFICATIONS";

      specifications.forEach(
        (spec) => {
          if (
            spec.label &&
            spec.value
          ) {
            description += `\n${spec.label}: ${spec.value}`;
          }
        }
      );
    }

    if (
      includedItems.length >
      0
    ) {
      description +=
        "\n\nINCLUDED WITH MACHINE";

      includedItems.forEach(
        (
          item,
          index
        ) => {
          const number =
            item.itemNumber ||
            index + 1;

          const quantity =
            item.quantity ||
            1;

          const unit =
            item.unit ||
            "Nos";

          const status =
            item.status ||
            "Included";

          description += `\n${number}. ${item.name} × ${quantity} ${unit} [${status}]`;

          if (
            item.description
          ) {
            description += `\n   ${item.description}`;
          }
        }
      );
    }

    return description.trim();
  };

// =====================================================
// EMPTY ITEM
// =====================================================

const createEmptyItem =
  () => ({
    id: createId(),

    category: "",

    product: "",

    productId: "",

    model: "",

    machineImage: "",

    description: "",

    quantity: 1,

    unitPrice: "",

    specifications: [],

    includedItems: [],

    technicalContentBlocks:
      [],

    attachments: [],

    customizeOpen:
      false,

    descriptionManuallyEdited:
      false,
  });

// =====================================================
// EMPTY ADDITIONAL ITEM
// =====================================================

const createEmptyAdditionalItem =
  () => ({
    id: createId(),

    additionalItemId:
      "",

    name: "",

    description: "",

    quantity: 1,

    unit: "Nos",

    unitPrice: "",

    amount: 0,
  });

// =====================================================
// TECHNICAL BLOCK LABEL
// =====================================================

const getTechnicalBlockLabel =
  (type) => {
    switch (type) {
      case "rich_paragraph":
        return "Rich Paragraph";

      case "bullet_list":
        return "Bullet List";

      case "table":
        return "Table";

      case "image_machine_part":
        return "Machine Part Image";

      case "mixed":
        return "Mixed Content";

      default:
        return (
          type ||
          "Technical Content"
        );
    }
  };

// =====================================================
// MAIN COMPONENT
// =====================================================

function CreateQuotation() {
  // ===================================================
  // QUOTATION
  // ===================================================

  const [
    quotationNumber,
    setQuotationNumber,
  ] = useState(
    "QTN-0001"
  );

  const [
    quotationHeading,
    setQuotationHeading,
  ] = useState("ESTIMATE");

  const [
    quotationDate,
    setQuotationDate,
  ] = useState(
    new Date()
      .toISOString()
      .split("T")[0]
  );

  const [
    validUntil,
    setValidUntil,
  ] = useState("");

  // ===================================================
  // CUSTOMER
  // ===================================================

  const [
    customerName,
    setCustomerName,
  ] = useState("");

  const [
    company,
    setCompany,
  ] = useState("");

  const [
    phone,
    setPhone,
  ] = useState("");

  const [
    email,
    setEmail,
  ] = useState("");

  const [
    gstin,
    setGstin,
  ] = useState("");

  const [
    address,
    setAddress,
  ] = useState("");

  // ===================================================
  // PRODUCTS
  // ===================================================

  const [
    products,
    setProducts,
  ] = useState([]);

  const [
    productsLoading,
    setProductsLoading,
  ] = useState(false);

  const [
    productsError,
    setProductsError,
  ] = useState("");

  // ===================================================
  // ITEMS
  // ===================================================

  const [
    items,
    setItems,
  ] = useState([
    createEmptyItem(),
  ]);

  // ===================================================
  // ADDITIONAL ITEMS
  // ===================================================

  const [
    additionalItems,
    setAdditionalItems,
  ] = useState([]);

  const [
    availableAdditionalItems,
    setAvailableAdditionalItems,
  ] = useState([]);

  const [
    additionalItemsLoading,
    setAdditionalItemsLoading,
  ] = useState(false);

  // ===================================================
  // PRICING
  // ===================================================

  const [
    discount,
    setDiscount,
  ] = useState("");

  const [
    gst,
    setGst,
  ] = useState("");

  // ===================================================
  // OTHER
  // ===================================================

  const [
    amountInWords,
    setAmountInWords,
  ] = useState("");

  const [
    salespersonName,
    setSalespersonName,
  ] = useState(DEFAULT_SALESPERSON_NAME);

  const [salespersonId, setSalespersonId] = useState("");

  const [salespeople, setSalespeople] = useState([]);

  const [
    salespersonMobile,
    setSalespersonMobile,
  ] = useState(DEFAULT_SALESPERSON_MOBILE);

  const [
    timeOfShipment,
    setTimeOfShipment,
  ] = useState(DEFAULT_TIME_OF_SHIPMENT);

  const [
    termsOfPayment,
    setTermsOfPayment,
  ] = useState(DEFAULT_TERMS_OF_PAYMENT);

  const [
    terms,
    setTerms,
  ] = useState("");

  const [
    notes,
    setNotes,
  ] = useState("");

  // ===================================================
  // SAVE STATE
  // ===================================================

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    saveMessage,
    setSaveMessage,
  ] = useState("");

  const [
    saveError,
    setSaveError,
  ] = useState("");

  // ===================================================
  // FETCH PRODUCTS
  // ===================================================

  useEffect(() => {
    const fetchProducts =
      async () => {
        try {
          setProductsLoading(
            true
          );

          setProductsError(
            ""
          );

          const response =
            await fetch(
              `${API_BASE}/products`
            );

          if (
            !response.ok
          ) {
            throw new Error(
              "Failed to fetch products"
            );
          }

          const data =
            await response.json();

          const productList =
            Array.isArray(
              data
            )
              ? data
              : Array.isArray(
                  data.products
                )
              ? data.products
              : Array.isArray(
                  data.data
                )
              ? data.data
              : [];

          setProducts(
            productList
          );
        } catch (
          error
        ) {
          console.error(
            "Fetch products error:",
            error
          );

          setProductsError(
            "Unable to load products."
          );
        } finally {
          setProductsLoading(
            false
          );
        }
      };

    fetchProducts();
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/sales-team`)
      .then((response) => response.ok ? response.json() : [])
      .then((data) => setSalespeople(Array.isArray(data) ? data : []))
      .catch((error) => console.error("Sales team fetch error:", error));
  }, []);

  // ===================================================
  // FETCH ADDITIONAL ITEMS
  // ===================================================

  useEffect(() => {
    const fetchAdditionalItems =
      async () => {
        try {
          setAdditionalItemsLoading(
            true
          );

          const response =
            await fetch(
              `${API_BASE}/additional-items`
            );

          if (
            !response.ok
          ) {
            throw new Error(
              "Failed to fetch additional items"
            );
          }

          const data =
            await response.json();

          const itemList =
            Array.isArray(
              data
            )
              ? data
              : Array.isArray(
                  data.additionalItems
                )
              ? data.additionalItems
              : Array.isArray(
                  data.data
                )
              ? data.data
              : [];

          setAvailableAdditionalItems(
            itemList
          );
        } catch (
          error
        ) {
          console.warn(
            "Additional items endpoint unavailable:",
            error
          );

          setAvailableAdditionalItems(
            []
          );
        } finally {
          setAdditionalItemsLoading(
            false
          );
        }
      };

    fetchAdditionalItems();
  }, []);

  // ===================================================
  // CATEGORIES
  // ===================================================

  const categories =
    useMemo(() => {
      const categoryMap =
        new Map();

      products.forEach(
        (product) => {
          if (product.productType === "ATTACH") return;
          const category =
            typeof product.category ===
            "string"
              ? product.category
              : product.category
                  ?.name ||
                "";

          if (
            category
          ) {
            categoryMap.set(
              category,
              category
            );
          }
        }
      );

      return Array.from(
        categoryMap.values()
      ).sort();
    }, [products]);

  // ===================================================
  // PRODUCTS BY CATEGORY
  // ===================================================

  const getProductsByCategory =
    (category) => {
      if (!category) {
        return [];
      }

      return products.filter(
        (product) => {
          if (product.productType === "ATTACH") return false;
          const productCategory =
            typeof product.category ===
            "string"
              ? product.category
              : product.category
                  ?.name ||
                "";

          return (
            productCategory ===
            category
          );
        }
      );
    };

  // ===================================================
  // FIND PRODUCT
  // ===================================================

  const findProduct =
    (productId) => {
      return products.find(
        (product) =>
          String(
            product.id
          ) ===
          String(
            productId
          )
      );
    };

  // ===================================================
  // UPDATE ITEM
  // ===================================================

  const updateItem = (
    itemId,
    field,
    value
  ) => {
    setItems(
      (currentItems) =>
        currentItems.map(
          (item) =>
            item.id ===
            itemId
              ? {
                  ...item,
                  [field]:
                    value,
                }
              : item
        )
    );
  };

  // ===================================================
  // CATEGORY CHANGE
  // ===================================================

  const handleCategoryChange =
    (
      itemId,
      category
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              return {
                ...item,

                category,

                product: "",

                productId: "",

                model: "",

                machineImage:
                  "",

                description:
                  "",

                specifications:
                  [],

                includedItems:
                  [],

                technicalContentBlocks:
                  [],

                attachments: [],

                customizeOpen:
                  false,

                descriptionManuallyEdited:
                  false,
              };
            }
          )
      );
    };

  // ===================================================
  // FETCH PRODUCT TECHNICAL BLOCKS
  // ===================================================

  const fetchProductTechnicalBlocks =
    async (
      productId
    ) => {
      try {
        const response =
          await fetch(
            `${API_BASE}/products/${productId}`
          );

        if (
          !response.ok
        ) {
          return [];
        }

        const data =
          await response.json();

        const productData =
          data?.product ||
          data?.data ||
          data;

        if (
          Array.isArray(
            productData?.technicalContentBlocks
          )
        ) {
          return (
            productData
              .technicalContentBlocks
          );
        }

        return [];
      } catch (
        error
      ) {
        console.warn(
          "Unable to fetch product technical content:",
          error
        );

        return [];
      }
    };

  // ===================================================
  // PRODUCT CHANGE
  // ===================================================

  const handleProductChange =
    async (
      itemId,
      productId
    ) => {
      const selectedProduct =
        findProduct(
          productId
        );

      if (
        !selectedProduct
      ) {
        return;
      }

      const specifications =
        getProductSpecifications(
          selectedProduct
        );

      const includedItems =
        getProductIncludedItems(
          selectedProduct
        );

      const description =
        generateDescription(
          selectedProduct,
          specifications,
          includedItems
        );

      let masterBlocks =
        selectedProduct.technicalContentBlocks;

      /*
       * Some product list APIs may return only
       * basic product fields. In that case fetch
       * the complete product once.
       */
      if (
        !Array.isArray(
          masterBlocks
        )
      ) {
        masterBlocks =
          await fetchProductTechnicalBlocks(
            selectedProduct.id
          );
      }

      const technicalContentBlocks =
        cloneTechnicalBlocks(
          masterBlocks
        );
      const attachments = Array.isArray(selectedProduct.attachments)
        ? selectedProduct.attachments
            .map((relation, index) =>
              relation.attachProduct
                ? createQuotationAttachmentSnapshot(
                    relation.attachProduct,
                    relation,
                    index
                  )
                : null
            )
            .filter(Boolean)
        : [];

      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              return {
                ...item,

                category:
                  typeof selectedProduct.category ===
                  "string"
                    ? selectedProduct.category
                    : selectedProduct
                        .category
                        ?.name ||
                      "",

                product:
                  selectedProduct.name ||
                  "",

                productId:
                  selectedProduct.id,

                model:
                  selectedProduct.model ||
                  selectedProduct.name ||
                  "",

                machineImage:
                  selectedProduct.machineImage ||
                  "",

                description,

                quantity:
                  item.quantity ||
                  1,

                unitPrice:
                  selectedProduct.price ??
                  "",

                specifications,

                includedItems,

                /*
                 * IMPORTANT:
                 * Deep copy Product Master content.
                 */
                technicalContentBlocks,

                attachments,

                customizeOpen:
                  false,

                descriptionManuallyEdited:
                  false,
              };
            }
          )
      );
    };

  const attachProductToQuotationItem = (itemId, product) => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) return item;
        if (
          item.attachments.some(
            (attachment) =>
              Number(attachment.sourceProductId) === Number(product.id)
          )
        ) {
          return item;
        }
        return {
          ...item,
          attachments: [
            ...item.attachments,
            createQuotationAttachmentSnapshot(
              product,
              {},
              item.attachments.length
            ),
          ],
        };
      })
    );
  };

  // ===================================================
  // RESET PRODUCT DETAILS
  // ===================================================

  const resetProductDetails =
    async (
      itemId
    ) => {
      const currentItem =
        items.find(
          (item) =>
            item.id ===
            itemId
        );

      if (
        !currentItem?.productId
      ) {
        return;
      }

      const product =
        findProduct(
          currentItem.productId
        );

      if (!product) {
        return;
      }

      const specifications =
        getProductSpecifications(
          product
        );

      const includedItems =
        getProductIncludedItems(
          product
        );

      let masterBlocks =
        product.technicalContentBlocks;

      if (
        !Array.isArray(
          masterBlocks
        )
      ) {
        masterBlocks =
          await fetchProductTechnicalBlocks(
            product.id
          );
      }

      const technicalContentBlocks =
        cloneTechnicalBlocks(
          masterBlocks
        );

      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) =>
              item.id ===
              itemId
                ? {
                    ...item,

                    specifications,

                    includedItems,

                    technicalContentBlocks,

                    machineImage:
                      product.machineImage ||
                      item.machineImage ||
                      "",

                    description:
                      generateDescription(
                        product,
                        specifications,
                        includedItems
                      ),

                    descriptionManuallyEdited:
                      false,
                  }
                : item
          )
      );
    };

  // ===================================================
  // INCLUDED ITEMS
  // ===================================================

  const updateIncludedItem =
    (
      itemId,
      includedItemId,
      field,
      value
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              return {
                ...item,

                includedItems:
                  item.includedItems.map(
                    (
                      includedItem
                    ) =>
                      includedItem.id ===
                      includedItemId
                        ? {
                            ...includedItem,
                            [field]:
                              value,
                          }
                        : includedItem
                  ),
              };
            }
          )
      );
    };

  const addIncludedItem =
    (itemId) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) =>
              item.id ===
              itemId
                ? {
                    ...item,

                    includedItems:
                      [
                        ...item.includedItems,

                        {
                          id: createId(),

                          itemNumber:
                            item
                              .includedItems
                              .length +
                            1,

                          name: "",

                          description:
                            "",

                          quantity:
                            1,

                          unit:
                            "Nos",

                          price:
                            0,

                          status:
                            "Included",
                        },
                      ],
                  }
                : item
          )
      );
    };

  const deleteIncludedItem =
    (
      itemId,
      includedItemId
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) =>
              item.id ===
              itemId
                ? {
                    ...item,

                    includedItems:
                      item.includedItems
                        .filter(
                          (
                            includedItem
                          ) =>
                            includedItem.id !==
                            includedItemId
                        )
                        .map(
                          (
                            includedItem,
                            index
                          ) => ({
                            ...includedItem,

                            itemNumber:
                              index +
                              1,
                          })
                        ),
                  }
                : item
          )
      );
    };

  // ===================================================
  // TECHNICAL BLOCK GENERIC UPDATE
  // ===================================================

  const updateTechnicalBlock =
    (
      itemId,
      blockIndex,
      updater
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const blocks =
                [
                  ...item.technicalContentBlocks,
                ];

              const currentBlock =
                blocks[
                  blockIndex
                ];

              if (
                !currentBlock
              ) {
                return item;
              }

              const updatedBlock =
                typeof updater ===
                "function"
                  ? updater(
                      currentBlock
                    )
                  : {
                      ...currentBlock,
                      ...updater,
                    };

              blocks[
                blockIndex
              ] =
                updatedBlock;

              return {
                ...item,

                technicalContentBlocks:
                  blocks,
              };
            }
          )
      );
    };

  // ===================================================
  // TECHNICAL BLOCK CONTENT UPDATE
  // ===================================================

  const updateTechnicalBlockContent =
    (
      itemId,
      blockIndex,
      field,
      value
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => ({
          ...block,

          content: {
            ...(block.content ||
              {}),

            [field]:
              value,
          },
        })
      );
    };

  // ===================================================
  // ADD TECHNICAL BLOCK
  // ===================================================

  const addTechnicalContentBlock =
    (itemId) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const nextIndex =
                item
                  .technicalContentBlocks
                  .length;

              return {
                ...item,

                technicalContentBlocks:
                  [
                    ...item.technicalContentBlocks,

                    createTechnicalBlock(
                      "rich_paragraph",
                      nextIndex
                    ),
                  ],
              };
            }
          )
      );
    };

  // ===================================================
  // REMOVE TECHNICAL BLOCK
  // ===================================================

  const removeTechnicalContentBlock =
    (
      itemId,
      blockIndex
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const blocks =
                item.technicalContentBlocks
                  .filter(
                    (
                      _,
                      index
                    ) =>
                      index !==
                      blockIndex
                  )
                  .map(
                    (
                      block,
                      index
                    ) => ({
                      ...block,

                      sortOrder:
                        index,
                    })
                  );

              return {
                ...item,

                technicalContentBlocks:
                  blocks,
              };
            }
          )
      );
    };

  // ===================================================
  // MOVE TECHNICAL BLOCK
  // ===================================================

  const moveTechnicalContentBlock =
    (
      itemId,
      blockIndex,
      direction
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const blocks =
                [
                  ...item.technicalContentBlocks,
                ];

              const targetIndex =
                direction ===
                "up"
                  ? blockIndex -
                    1
                  : blockIndex +
                    1;

              if (
                targetIndex <
                  0 ||
                targetIndex >=
                  blocks.length
              ) {
                return item;
              }

              [
                blocks[
                  blockIndex
                ],
                blocks[
                  targetIndex
                ],
              ] = [
                blocks[
                  targetIndex
                ],
                blocks[
                  blockIndex
                ],
              ];

              return {
                ...item,

                technicalContentBlocks:
                  blocks.map(
                    (
                      block,
                      index
                    ) => ({
                      ...block,

                      sortOrder:
                        index,
                    })
                  ),
              };
            }
          )
      );
    };

  // ===================================================
  // DUPLICATE TECHNICAL BLOCK
  // ===================================================

  const duplicateTechnicalContentBlock =
    (
      itemId,
      blockIndex
    ) => {
      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const source =
                item
                  .technicalContentBlocks[
                  blockIndex
                ];

              if (!source) {
                return item;
              }

              const copy =
                cloneTechnicalBlocks(
                  [
                    source,
                  ]
                )[0];

              const blocks =
                [
                  ...item.technicalContentBlocks,
                ];

              blocks.splice(
                blockIndex +
                  1,
                0,
                copy
              );

              return {
                ...item,

                technicalContentBlocks:
                  blocks.map(
                    (
                      block,
                      index
                    ) => ({
                      ...block,

                      sortOrder:
                        index,
                    })
                  ),
              };
            }
          )
      );
    };

  // ===================================================
  // TABLE HELPERS
  // ===================================================

  const ensureTableRows =
    (rows) =>
      ensureTableRowsStatic(
        rows
      );

  const updateTableCell =
    (
      itemId,
      blockIndex,
      rowIndex,
      columnIndex,
      value
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const rows =
            ensureTableRows(
              block
                .content
                ?.rows
            );

          rows[rowIndex] =
            [
              ...(rows[
                rowIndex
              ] || []),
            ];

          rows[rowIndex][
            columnIndex
          ] = value;

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              rows,
            },
          };
        }
      );
    };

  const addTableRow =
    (
      itemId,
      blockIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const rows =
            ensureTableRows(
              block
                .content
                ?.rows
            );

          const columnCount =
            rows[0]?.length ||
            3;

          rows.push(
            Array(
              columnCount
            ).fill("")
          );

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              rows,
            },
          };
        }
      );
    };

  const removeTableRow =
    (
      itemId,
      blockIndex,
      rowIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const rows =
            ensureTableRows(
              block
                .content
                ?.rows
            );

          if (
            rows.length <=
            1
          ) {
            return block;
          }

          rows.splice(
            rowIndex,
            1
          );

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              rows,
            },
          };
        }
      );
    };

  const addTableColumn =
    (
      itemId,
      blockIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const rows =
            ensureTableRows(
              block
                .content
                ?.rows
            );

          rows.forEach(
            (row) =>
              row.push("")
          );

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              rows,
            },
          };
        }
      );
    };

  const removeTableColumn =
    (
      itemId,
      blockIndex,
      columnIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const rows =
            ensureTableRows(
              block
                .content
                ?.rows
            );

          const columnCount =
            rows[0]?.length ||
            0;

          if (
            columnCount <=
            1
          ) {
            return block;
          }

          rows.forEach(
            (row) =>
              row.splice(
                columnIndex,
                1
              )
          );

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              rows,
            },
          };
        }
      );
    };

  // ===================================================
  // BULLETS
  // ===================================================

  const updateBullet =
    (
      itemId,
      blockIndex,
      bulletIndex,
      value
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const bullets =
            Array.isArray(
              block.content
                ?.bullets
            )
              ? [
                  ...block
                    .content
                    .bullets,
                ]
              : [""];

          bullets[
            bulletIndex
          ] = value;

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              bullets,
            },
          };
        }
      );
    };

  const addBullet =
    (
      itemId,
      blockIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => ({
          ...block,

          content: {
            ...(block.content ||
              {}),

            bullets: [
              ...(Array.isArray(
                block
                  .content
                  ?.bullets
              )
                ? block
                    .content
                    .bullets
                : []),

              "",
            ],
          },
        })
      );
    };

  const removeBullet =
    (
      itemId,
      blockIndex,
      bulletIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const bullets =
            Array.isArray(
              block.content
                ?.bullets
            )
              ? [
                  ...block
                    .content
                    .bullets,
                ]
              : [""];

          if (
            bullets.length <=
            1
          ) {
            bullets[0] = "";
          } else {
            bullets.splice(
              bulletIndex,
              1
            );
          }

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              bullets,
            },
          };
        }
      );
    };

  // ===================================================
  // IMAGE COMPRESSION
  // ===================================================

  const compressImageToDataUrl =
    (file) =>
      new Promise(
        (
          resolve,
          reject
        ) => {
          const reader =
            new FileReader();

          reader.onload =
            () => {
              const img =
                new Image();

              img.onload =
                () => {
                  const MAX_SIZE =
                    1800;

                  let width =
                    img.width;

                  let height =
                    img.height;

                  if (
                    width >
                      MAX_SIZE ||
                    height >
                      MAX_SIZE
                  ) {
                    if (
                      width >
                      height
                    ) {
                      height =
                        Math.round(
                          (height *
                            MAX_SIZE) /
                            width
                        );

                      width =
                        MAX_SIZE;
                    } else {
                      width =
                        Math.round(
                          (width *
                            MAX_SIZE) /
                            height
                        );

                      height =
                        MAX_SIZE;
                    }
                  }

                  const canvas =
                    document.createElement(
                      "canvas"
                    );

                  canvas.width =
                    width;

                  canvas.height =
                    height;

                  const ctx =
                    canvas.getContext(
                      "2d"
                    );

                  if (!ctx) {
                    reject(
                      new Error(
                        "Could not process image."
                      )
                    );

                    return;
                  }

                  ctx.drawImage(
                    img,
                    0,
                    0,
                    width,
                    height
                  );

                  let dataUrl =
                    canvas.toDataURL(
                      "image/webp",
                      0.82
                    );

                  if (
                    !dataUrl.startsWith(
                      "data:image/webp"
                    )
                  ) {
                    dataUrl =
                      canvas.toDataURL(
                        "image/jpeg",
                        0.82
                      );
                  }

                  resolve(
                    dataUrl
                  );
                };

              img.onerror =
                () =>
                  reject(
                    new Error(
                      "Could not read image."
                    )
                  );

              img.src =
                reader.result;
            };

          reader.onerror =
            () =>
              reject(
                new Error(
                  "Could not load image."
                )
              );

          reader.readAsDataURL(
            file
          );
        }
      );

  // ===================================================
  // TECHNICAL IMAGE
  // ===================================================

  const handleTechnicalImageChange =
    async (
      itemId,
      blockIndex,
      file
    ) => {
      if (!file) {
        return;
      }

      if (
        !file.type.startsWith(
          "image/"
        )
      ) {
        setSaveError(
          "Please select a valid image file."
        );

        return;
      }

      if (
        file.size >
        5 * 1024 * 1024
      ) {
        setSaveError(
          "Technical image must be less than 5MB."
        );

        return;
      }

      try {
        setSaveError("");

        const dataUrl =
          await compressImageToDataUrl(
            file
          );

        updateTechnicalBlock(
          itemId,
          blockIndex,
          (block) => ({
            ...block,

            content: {
              ...(block.content ||
                {}),

              imageUrl:
                dataUrl,

              imageName:
                file.name,

              partName:
                block.content
                  ?.partName ||
                file.name,
            },
          })
        );
      } catch (
        error
      ) {
        console.error(
          "Technical image error:",
          error
        );

        setSaveError(
          error.message ||
            "Failed to process technical image."
        );
      }
    };

  const removeTechnicalImage =
    (
      itemId,
      blockIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => ({
          ...block,

          content: {
            ...(block.content ||
              {}),

            imageUrl: "",

            imageName: "",
          },
        })
      );
    };

  // ===================================================
  // MIXED CONTENT
  // ===================================================

  const addMixedPart =
    (
      itemId,
      blockIndex,
      type
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => ({
          ...block,

          content: {
            ...(block.content ||
              {}),

            parts: [
              ...(Array.isArray(
                block
                  .content
                  ?.parts
              )
                ? block
                    .content
                    .parts
                : []),

              {
                id: createId(),

                type,

                title: "",

                html: "",

                text: "",

                bullets:
                  type ===
                  "bullet_list"
                    ? [""]
                    : [],

                rows:
                  type ===
                  "table"
                    ? createEmptyTable()
                    : [],

                imageUrl:
                  "",

                imageName:
                  "",

                partName:
                  "",

                description:
                  "",
              },
            ],
          },
        })
      );
    };

  const updateMixedPart =
    (
      itemId,
      blockIndex,
      partIndex,
      field,
      value
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const parts =
            Array.isArray(
              block.content
                ?.parts
            )
              ? block.content.parts.map(
                  (part) => ({
                    ...part,
                  })
                )
              : [];

          if (
            !parts[
              partIndex
            ]
          ) {
            return block;
          }

          parts[
            partIndex
          ] = {
            ...parts[
              partIndex
            ],

            [field]:
              value,
          };

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              parts,
            },
          };
        }
      );
    };

  const removeMixedPart =
    (
      itemId,
      blockIndex,
      partIndex
    ) => {
      updateTechnicalBlock(
        itemId,
        blockIndex,
        (block) => {
          const parts =
            Array.isArray(
              block.content
                ?.parts
            )
              ? block
                  .content
                  .parts.filter(
                    (
                      _,
                      index
                    ) =>
                      index !==
                      partIndex
                  )
              : [];

          return {
            ...block,

            content: {
              ...(block.content ||
                {}),

              parts,
            },
          };
        }
      );
    };

  const updateMixedPartContent =
    (
      itemId,
      blockIndex,
      partIndex,
      field,
      value
    ) => {
      updateMixedPart(
        itemId,
        blockIndex,
        partIndex,
        field,
        value
      );
    };

  // ===================================================
  // MAIN ITEMS
  // ===================================================

  const addItem =
    () => {
      setItems(
        (
          currentItems
        ) => [
          ...currentItems,

          createEmptyItem(),
        ]
      );
    };

  const removeItem =
    (itemId) => {
      if (
        items.length ===
        1
      ) {
        return;
      }

      setItems(
        (
          currentItems
        ) =>
          currentItems.filter(
            (item) =>
              item.id !==
              itemId
          )
      );
    };

  // ===================================================
  // ADDITIONAL ITEMS
  // ===================================================

  const addAdditionalItem =
    () => {
      setAdditionalItems(
        (
          currentItems
        ) => [
          ...currentItems,

          createEmptyAdditionalItem(),
        ]
      );
    };

  const updateAdditionalItem =
    (
      itemId,
      field,
      value
    ) => {
      setAdditionalItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) => {
              if (
                item.id !==
                itemId
              ) {
                return item;
              }

              const updated =
                {
                  ...item,

                  [field]:
                    value,
                };

              if (
                field ===
                  "quantity" ||
                field ===
                  "unitPrice"
              ) {
                const quantity =
                  field ===
                  "quantity"
                    ? value
                    : item.quantity;

                const unitPrice =
                  field ===
                  "unitPrice"
                    ? value
                    : item.unitPrice;

                updated.amount =
                  Number(
                    quantity || 0
                  ) *
                  Number(
                    unitPrice ||
                      0
                  );
              }

              return updated;
            }
          )
      );
    };

  const selectAdditionalItem =
    (
      itemId,
      additionalItemId
    ) => {
      const selected =
        availableAdditionalItems.find(
          (item) =>
            String(
              item.id
            ) ===
            String(
              additionalItemId
            )
        );

      if (!selected) {
        updateAdditionalItem(
          itemId,
          "additionalItemId",
          ""
        );

        return;
      }

      const selectedPrice =
        selected.price ??
        selected.unitPrice ??
        0;

      setAdditionalItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (item) =>
              item.id ===
              itemId
                ? {
                    ...item,

                    additionalItemId:
                      selected.id,

                    name:
                      selected.name ||
                      "",

                    description:
                      selected.description ||
                      "",

                    unit:
                      selected.unit ||
                      "Nos",

                    unitPrice:
                      selectedPrice,

                    amount:
                      Number(
                        item.quantity ||
                          1
                      ) *
                      Number(
                        selectedPrice
                      ),
                  }
                : item
          )
      );
    };

  const removeAdditionalItem =
    (itemId) => {
      setAdditionalItems(
        (
          currentItems
        ) =>
          currentItems.filter(
            (item) =>
              item.id !==
              itemId
          )
      );
    };

  // ===================================================
  // TOTALS
  // ===================================================

  const mainItemsSubtotal =
    items.reduce(
      (
        total,
        item
      ) =>
        total +
        Number(
          item.quantity || 0
        ) *
          Number(
            item.unitPrice ||
              0
          ),
      0
    );

  const attachmentChargeItems = items.flatMap((item) =>
    (item.attachments || [])
      .filter(
        (attachment) =>
          attachment.chargeSeparately === true &&
          attachment.unitPrice !== "" &&
          attachment.unitPrice !== null &&
          Number(attachment.unitPrice) > 0 &&
          Number(attachment.quantity) > 0
      )
      .map((attachment) => ({
        ...attachment,
        quantity: Number(attachment.quantity || 0),
        unitPrice: Number(attachment.unitPrice),
        amount:
          Number(attachment.quantity || 0) *
          Number(attachment.unitPrice),
      }))
  );

  const attachmentItemsSubtotal = attachmentChargeItems.reduce(
    (total, attachment) => total + attachment.amount,
    0
  );

  const additionalItemsSubtotal =
    additionalItems.reduce(
      (
        total,
        item
      ) =>
        total +
        Number(
          item.amount || 0
        ),
      0
    ) + attachmentItemsSubtotal;

  const subtotal =
    mainItemsSubtotal +
    additionalItemsSubtotal;

  const discountAmount =
    Number(
      discount || 0
    );

  const taxableAmount =
    Math.max(
      subtotal -
        discountAmount,
      0
    );

  const gstAmount =
    taxableAmount *
    (Number(
      gst || 0
    ) /
      100);

  const grandTotal =
    taxableAmount +
    gstAmount;

  // ===================================================
  // RESET DESCRIPTION
  // ===================================================

  const resetDescription =
    (itemId) => {
      const item =
        items.find(
          (
            currentItem
          ) =>
            currentItem.id ===
            itemId
        );

      if (
        !item?.productId
      ) {
        return;
      }

      const product =
        findProduct(
          item.productId
        );

      if (!product) {
        return;
      }

      setItems(
        (
          currentItems
        ) =>
          currentItems.map(
            (
              currentItem
            ) =>
              currentItem.id ===
              itemId
                ? {
                    ...currentItem,

                    description:
                      generateDescription(
                        product,
                        currentItem.specifications,
                        currentItem.includedItems
                      ),

                    descriptionManuallyEdited:
                      false,
                  }
                : currentItem
          )
      );
    };

  // ===================================================
  // SAVE QUOTATION
  // ===================================================

  const handleSaveQuotation =
    async () => {
      try {
        setSaving(true);

        setSaveMessage("");

        setSaveError("");

        // ---------------------------------------------
        // VALIDATION
        // ---------------------------------------------

        if (
          !customerName.trim()
        ) {
          throw new Error(
            "Customer name is required."
          );
        }

        if (
          !quotationDate
        ) {
          throw new Error(
            "Quotation date is required."
          );
        }

        const invalidItem =
          items.find(
            (item) =>
              !item.productId
          );

        if (
          invalidItem
        ) {
          throw new Error(
            "Please select a product/model for every item."
          );
        }

        // ---------------------------------------------
        // PAYLOAD
        // ---------------------------------------------

        const payload = {
          quotationHeading:
            quotationHeading.trim() ||
            "ESTIMATE",

          date:
            quotationDate,

          validUntil:
            validUntil ||
            null,

          customerName:
            customerName.trim(),

          company:
            company.trim() ||
            null,

          phone:
            phone.trim() ||
            null,

          email:
            email.trim() ||
            null,

          gstin:
            gstin.trim() ||
            null,

          address:
            address.trim() ||
            null,

          items:
            items.map(
              (item) => {
                const selectedProduct =
                  findProduct(
                    item.productId
                  );

                const technicalContentBlocks =
                  cleanTechnicalBlocksForPayload(
                    item.technicalContentBlocks
                  );

                return {
                  productId:
                    Number(
                      item.productId
                    ),

                  productName:
                    item.product ||
                    selectedProduct?.name ||
                    null,

                  model:
                    item.model ||
                    selectedProduct?.model ||
                    selectedProduct?.name ||
                    null,

                  machineImage:
                    item.machineImage ||
                    selectedProduct?.machineImage ||
                    null,

                  specifications:
                    Array.isArray(
                      item.specifications
                    )
                      ? item.specifications
                      : [],

                  includedItems:
                    Array.isArray(
                      item.includedItems
                    )
                      ? item.includedItems
                      : [],

                  /*
                   * IMPORTANT:
                   * Technical content snapshot.
                   */
                  technicalContentBlocks,

                  attachments: (item.attachments || []).map(
                    (attachment, index) => ({
                      sourceProductId: Number(attachment.sourceProductId),
                      productName: attachment.productName,
                      model: attachment.model || null,
                      categoryName: attachment.categoryName || null,
                      description: attachment.description || null,
                      machineImage: attachment.machineImage || null,
                      specifications: attachment.specifications || [],
                      includedItems: attachment.includedItems || [],
                      technicalContentBlocks:
                        cleanTechnicalBlocksForPayload(
                          attachment.technicalContentBlocks
                        ),
                      quantity: Number(attachment.quantity || 1),
                      unit: attachment.unit || "Nos",
                      unitPrice:
                        attachment.unitPrice === "" ||
                        attachment.unitPrice === null ||
                        attachment.unitPrice === undefined
                          ? null
                          : Number(attachment.unitPrice),
                      includeTechnicalContent:
                        attachment.includeTechnicalContent !== false,
                      chargeSeparately:
                        attachment.chargeSeparately === true,
                      sortOrder: index,
                    })
                  ),

                  description:
                    item.description ||
                    null,

                  quantity:
                    Number(
                      item.quantity ||
                        0
                    ),

                  unitPrice:
                    Number(
                      item.unitPrice ||
                        0
                    ),

                  amount:
                    Number(
                      item.quantity ||
                        0
                    ) *
                    Number(
                      item.unitPrice ||
                        0
                    ),
                };
              }
            ),

          additionalItems:
            additionalItems.map(
              (item) => ({
                additionalItemId:
                  item.additionalItemId
                    ? Number(
                        item.additionalItemId
                      )
                    : null,

                name:
                  item.name?.trim() ||
                  "Additional Item",

                description:
                  item.description?.trim() ||
                  null,

                quantity:
                  Number(
                    item.quantity ||
                      1
                  ),

                unit:
                  item.unit?.trim() ||
                  null,

                unitPrice:
                  Number(
                    item.unitPrice ||
                      0
                  ),

                amount:
                  Number(
                    item.amount ||
                      0
                  ),
              })
            ),

          subtotal:
            Number(
              subtotal
            ),

          discount:
            Number(
              discountAmount
            ),

          gst:
            Number(
              gstAmount
            ),

          grandTotal:
            Number(
              grandTotal
            ),

          salespersonName:
            salespersonName.trim(),

          salespersonId:
            salespersonId || null,

          salespersonMobile:
            salespersonMobile.trim(),

          timeOfShipment:
            timeOfShipment.trim(),

          termsOfPayment:
            termsOfPayment.trim(),

          amountInWords:
            amountInWords.trim() ||
            null,

          terms:
            terms.trim() ||
            null,

          notes:
            notes.trim() ||
            null,
        };

        console.log(
          "Quotation payload:",
          payload
        );

        // ---------------------------------------------
        // API
        // ---------------------------------------------

        const response =
          await fetch(
            `${API_BASE}/quotations`,
            {
              method:
                "POST",

              headers: {
                "Content-Type":
                  "application/json",

                Accept:
                  "application/json",
              },

              body:
                JSON.stringify(
                  payload
                ),
            }
          );

        const contentType =
          response.headers.get(
            "content-type"
          ) || "";

        let data;

        if (
          contentType.includes(
            "application/json"
          )
        ) {
          data =
            await response.json();
        } else {
          const text =
            await response.text();

          throw new Error(
            text ||
              "Server returned an invalid response."
          );
        }

        if (
          !response.ok
        ) {
          throw new Error(
            data?.message ||
              data?.error ||
              "Failed to create quotation."
          );
        }

        // ---------------------------------------------
        // SUCCESS
        // ---------------------------------------------

        setSaveMessage(
          data?.message ||
            "Quotation created successfully."
        );

        if (
          data?.quotation
            ?.quotationNumber
        ) {
          setQuotationNumber(
            data.quotation
              .quotationNumber
          );
        }

        console.log(
          "Quotation created:",
          data
        );
      } catch (
        error
      ) {
        console.error(
          "Save quotation error:",
          error
        );

        setSaveError(
          error.message ||
            "Failed to save quotation."
        );
      } finally {
        setSaving(false);
      }
    };

  // ===================================================
  // TECHNICAL BLOCK EDITOR
  // ===================================================

  const renderTechnicalBlockEditor =
    (
      item,
      block,
      blockIndex
    ) => {
      const content =
        block.content ||
        {};

      // ---------------------------------------------
      // RICH PARAGRAPH
      // ---------------------------------------------

      if (
        block.type ===
        "rich_paragraph"
      ) {
        return (
          <div className="technical-editor-content">
            <div className="form-group">
              <label>
                Content Editor
              </label>

              <RichTextEditor
                value={
                  content.html ||
                  ""
                }
                onChange={(
                  value
                ) =>
                  updateTechnicalBlockContent(
                    item.id,
                    blockIndex,
                    "html",
                    value
                  )
                }
                placeholder="Write technical information..."
              />
            </div>

            <div className="form-group">
              <label>
                Plain Text Fallback
              </label>

              <textarea
                rows="3"
                value={
                  content.text ||
                  ""
                }
                placeholder="Optional plain text..."
                onChange={(e) =>
                  updateTechnicalBlockContent(
                    item.id,
                    blockIndex,
                    "text",
                    e.target
                      .value
                  )
                }
              />
            </div>
          </div>
        );
      }

      // ---------------------------------------------
      // BULLET LIST
      // ---------------------------------------------

      if (
        block.type ===
        "bullet_list"
      ) {
        const bullets =
          Array.isArray(
            content.bullets
          ) &&
          content.bullets.length >
            0
            ? content.bullets
            : [""];

        return (
          <div className="technical-editor-content">
            <div className="technical-bullets-header">
              <strong>
                Bullet Points
              </strong>

              <button
                type="button"
                className="small-primary-button"
                onClick={() =>
                  addBullet(
                    item.id,
                    blockIndex
                  )
                }
              >
                + Add Bullet
              </button>
            </div>

            <div className="technical-bullets-list">
              {bullets.map(
                (
                  bullet,
                  bulletIndex
                ) => (
                  <div
                    className="technical-bullet-row"
                    key={`${block.id}-bullet-${bulletIndex}`}
                  >
                    <span>
                      •
                    </span>

                    <input
                      type="text"
                      value={
                        bullet ||
                        ""
                      }
                      placeholder="Enter bullet point"
                      onChange={(e) =>
                        updateBullet(
                          item.id,
                          blockIndex,
                          bulletIndex,
                          e.target
                            .value
                        )
                      }
                    />

                    <button
                      type="button"
                      className="delete-button"
                      onClick={() =>
                        removeBullet(
                          item.id,
                          blockIndex,
                          bulletIndex
                        )
                      }
                    >
                      Delete
                    </button>
                  </div>
                )
              )}
            </div>
          </div>
        );
      }

      // ---------------------------------------------
      // TABLE
      // ---------------------------------------------

      if (
        block.type ===
        "table"
      ) {
        const rows =
          ensureTableRows(
            content.rows
          );

        const columnCount =
          rows[0]?.length ||
          1;

        return (
          <div className="technical-editor-content">
            <div className="technical-table-toolbar">
              <strong>
                Table Builder{" "}
                <span>
                  {rows.length} Rows ×{" "}
                  {columnCount} Columns
                </span>
              </strong>

              <div className="technical-table-actions">
                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addTableRow(
                      item.id,
                      blockIndex
                    )
                  }
                >
                  + Add Row
                </button>

                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addTableColumn(
                      item.id,
                      blockIndex
                    )
                  }
                >
                  + Add Column
                </button>
              </div>
            </div>

            <div className="technical-table-scroll">
              <table className="technical-builder-table">
                <tbody>
                  {rows.map(
                    (
                      row,
                      rowIndex
                    ) => (
                      <tr
                        key={`${block.id}-row-${rowIndex}`}
                      >
                        {row.map(
                          (
                            cell,
                            columnIndex
                          ) => (
                            <td
                              key={`${block.id}-${rowIndex}-${columnIndex}`}
                            >
                              <input
                                type="text"
                                value={
                                  cell ||
                                  ""
                                }
                                placeholder={
                                  rowIndex ===
                                  0
                                    ? "Header"
                                    : "Enter value"
                                }
                                onChange={(
                                  e
                                ) =>
                                  updateTableCell(
                                    item.id,
                                    blockIndex,
                                    rowIndex,
                                    columnIndex,
                                    e.target
                                      .value
                                  )
                                }
                              />

                              {rowIndex ===
                                rows.length -
                                  1 && (
                                <button
                                  type="button"
                                  className="technical-mini-delete"
                                  onClick={() =>
                                    removeTableColumn(
                                      item.id,
                                      blockIndex,
                                      columnIndex
                                    )
                                  }
                                >
                                  ×
                                </button>
                              )}
                            </td>
                          )
                        )}

                        <td className="technical-row-delete-cell">
                          <button
                            type="button"
                            className="technical-mini-delete"
                            onClick={() =>
                              removeTableRow(
                                item.id,
                                blockIndex,
                                rowIndex
                              )
                            }
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>

            <small className="helper-text">
              First row is treated as
              the table heading.
            </small>
          </div>
        );
      }

      // ---------------------------------------------
      // MACHINE PART IMAGE
      // ---------------------------------------------

      if (
        block.type ===
        "image_machine_part"
      ) {
        return (
          <div className="technical-editor-content">
            <div className="form-group">
              <label>
                Machine Part Image
              </label>

              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleTechnicalImageChange(
                    item.id,
                    blockIndex,
                    e.target.files?.[0]
                  )
                }
              />

              <small className="helper-text">
                Maximum 5MB. The image
                is compressed and stored
                in the quotation snapshot.
              </small>
            </div>

            {content.imageUrl && (
              <div className="technical-image-preview">
                <img
                  src={
                    content.imageUrl
                  }
                  alt={
                    content.partName ||
                    content.imageName ||
                    "Machine part"
                  }
                />

                <button
                  type="button"
                  className="delete-button"
                  onClick={() =>
                    removeTechnicalImage(
                      item.id,
                      blockIndex
                    )
                  }
                >
                  Remove Image
                </button>
              </div>
            )}

            <div className="form-group">
              <label>
                Part Name
              </label>

              <input
                type="text"
                value={
                  content.partName ||
                  ""
                }
                placeholder="e.g. Plasma Cutting Head"
                onChange={(e) =>
                  updateTechnicalBlockContent(
                    item.id,
                    blockIndex,
                    "partName",
                    e.target.value
                  )
                }
              />
            </div>

            <div className="form-group">
              <label>
                Description
              </label>

              <RichTextEditor
                value={
                  content.html ||
                  ""
                }
                onChange={(
                  value
                ) =>
                  updateTechnicalBlockContent(
                    item.id,
                    blockIndex,
                    "html",
                    value
                  )
                }
                placeholder="Describe this machine part..."
              />
            </div>
          </div>
        );
      }

      // ---------------------------------------------
      // MIXED
      // ---------------------------------------------

      if (
        block.type ===
        "mixed"
      ) {
        const parts =
          Array.isArray(
            content.parts
          )
            ? content.parts
            : [];

        return (
          <div className="technical-editor-content">
            <div className="technical-mixed-header">
              <strong>
                Mixed Content Parts
              </strong>

              <div className="technical-mixed-add-buttons">
                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addMixedPart(
                      item.id,
                      blockIndex,
                      "rich_paragraph"
                    )
                  }
                >
                  + Text
                </button>

                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addMixedPart(
                      item.id,
                      blockIndex,
                      "bullet_list"
                    )
                  }
                >
                  + Bullets
                </button>

                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addMixedPart(
                      item.id,
                      blockIndex,
                      "table"
                    )
                  }
                >
                  + Table
                </button>

                <button
                  type="button"
                  className="small-primary-button"
                  onClick={() =>
                    addMixedPart(
                      item.id,
                      blockIndex,
                      "image_machine_part"
                    )
                  }
                >
                  + Image
                </button>
              </div>
            </div>

            {parts.length ===
            0 ? (
              <div className="empty-custom-box">
                No mixed content parts
                added yet.
              </div>
            ) : (
              <div className="technical-mixed-parts">
                {parts.map(
                  (
                    part,
                    partIndex
                  ) => (
                    <div
                      className="technical-mixed-part"
                      key={
                        part.id ||
                        `${block.id}-part-${partIndex}`
                      }
                    >
                      <div className="technical-mixed-part-header">
                        <strong>
                          Part{" "}
                          {partIndex +
                            1}
                        </strong>

                        <select
                          value={
                            part.type ||
                            "rich_paragraph"
                          }
                          onChange={(e) =>
                            updateMixedPart(
                              item.id,
                              blockIndex,
                              partIndex,
                              "type",
                              e.target
                                .value
                            )
                          }
                        >
                          <option value="rich_paragraph">
                            Rich Paragraph
                          </option>

                          <option value="bullet_list">
                            Bullet List
                          </option>

                          <option value="table">
                            Table
                          </option>

                          <option value="image_machine_part">
                            Machine Part Image
                          </option>
                        </select>

                        <button
                          type="button"
                          className="delete-button"
                          onClick={() =>
                            removeMixedPart(
                              item.id,
                              blockIndex,
                              partIndex
                            )
                          }
                        >
                          Delete
                        </button>
                      </div>

                      <div className="form-group">
                        <label>
                          Part Title
                        </label>

                        <input
                          type="text"
                          value={
                            part.title ||
                            ""
                          }
                          placeholder="Part title"
                          onChange={(e) =>
                            updateMixedPart(
                              item.id,
                              blockIndex,
                              partIndex,
                              "title",
                              e.target
                                .value
                            )
                          }
                        />
                      </div>

                      {part.type ===
                        "rich_paragraph" && (
                        <RichTextEditor
                          value={
                            part.html ||
                            ""
                          }
                          onChange={(
                            value
                          ) =>
                            updateMixedPartContent(
                              item.id,
                              blockIndex,
                              partIndex,
                              "html",
                              value
                            )
                          }
                          placeholder="Enter paragraph..."
                        />
                      )}

                      {part.type ===
                        "bullet_list" && (
                        <div className="technical-bullets-list">
                          {(Array.isArray(
                            part.bullets
                          )
                            ? part.bullets
                            : [
                                "",
                              ]
                          ).map(
                            (
                              bullet,
                              bulletIndex
                            ) => (
                              <div
                                className="technical-bullet-row"
                                key={`${part.id}-${bulletIndex}`}
                              >
                                <span>
                                  •
                                </span>

                                <input
                                  type="text"
                                  value={
                                    bullet ||
                                    ""
                                  }
                                  placeholder="Bullet point"
                                  onChange={(
                                    e
                                  ) => {
                                    const bullets =
                                      Array.isArray(
                                        part.bullets
                                      )
                                        ? [
                                            ...part.bullets,
                                          ]
                                        : [
                                            "",
                                          ];

                                    bullets[
                                      bulletIndex
                                    ] =
                                      e.target.value;

                                    updateMixedPartContent(
                                      item.id,
                                      blockIndex,
                                      partIndex,
                                      "bullets",
                                      bullets
                                    );
                                  }}
                                />

                                <button
                                  type="button"
                                  className="delete-button"
                                  onClick={() => {
                                    const bullets =
                                      Array.isArray(
                                        part.bullets
                                      )
                                        ? [
                                            ...part.bullets,
                                          ]
                                        : [
                                            "",
                                          ];

                                    if (
                                      bullets.length >
                                      1
                                    ) {
                                      bullets.splice(
                                        bulletIndex,
                                        1
                                      );
                                    } else {
                                      bullets[
                                        0
                                      ] =
                                        "";
                                    }

                                    updateMixedPartContent(
                                      item.id,
                                      blockIndex,
                                      partIndex,
                                      "bullets",
                                      bullets
                                    );
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            )
                          )}

                          <button
                            type="button"
                            className="small-primary-button"
                            onClick={() =>
                              updateMixedPartContent(
                                item.id,
                                blockIndex,
                                partIndex,
                                "bullets",
                                [
                                  ...(Array.isArray(
                                    part.bullets
                                  )
                                    ? part.bullets
                                    : []),

                                  "",
                                ]
                              )
                            }
                          >
                            + Add Bullet
                          </button>
                        </div>
                      )}

                      {part.type ===
                        "table" && (
                        <div className="technical-table-scroll">
                          <table className="technical-builder-table">
                            <tbody>
                              {ensureTableRows(
                                part.rows
                              ).map(
                                (
                                  row,
                                  rowIndex
                                ) => (
                                  <tr
                                    key={`${part.id}-row-${rowIndex}`}
                                  >
                                    {row.map(
                                      (
                                        cell,
                                        columnIndex
                                      ) => (
                                        <td
                                          key={`${part.id}-${rowIndex}-${columnIndex}`}
                                        >
                                          <input
                                            type="text"
                                            value={
                                              cell ||
                                              ""
                                            }
                                            placeholder={
                                              rowIndex ===
                                              0
                                                ? "Header"
                                                : "Value"
                                            }
                                            onChange={(
                                              e
                                            ) => {
                                              const rows =
                                                ensureTableRows(
                                                  part.rows
                                                );

                                              rows[
                                                rowIndex
                                              ][
                                                columnIndex
                                              ] =
                                                e.target.value;

                                              updateMixedPartContent(
                                                item.id,
                                                blockIndex,
                                                partIndex,
                                                "rows",
                                                rows
                                              );
                                            }}
                                          />
                                        </td>
                                      )
                                    )}
                                  </tr>
                                )
                              )}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {part.type ===
                        "image_machine_part" && (
                        <>
                          <div className="form-group">
                            <label>
                              Machine Part Image
                            </label>

                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (
                                e
                              ) => {
                                const file =
                                  e.target.files?.[0];

                                if (
                                  !file
                                ) {
                                  return;
                                }

                                if (
                                  !file.type.startsWith(
                                    "image/"
                                  )
                                ) {
                                  setSaveError(
                                    "Please select a valid image file."
                                  );

                                  return;
                                }

                                if (
                                  file.size >
                                  5 *
                                    1024 *
                                    1024
                                ) {
                                  setSaveError(
                                    "Technical image must be less than 5MB."
                                  );

                                  return;
                                }

                                try {
                                  const dataUrl =
                                    await compressImageToDataUrl(
                                      file
                                    );

                                  updateMixedPartContent(
                                    item.id,
                                    blockIndex,
                                    partIndex,
                                    "imageUrl",
                                    dataUrl
                                  );

                                  updateMixedPartContent(
                                    item.id,
                                    blockIndex,
                                    partIndex,
                                    "imageName",
                                    file.name
                                  );
                                } catch (
                                  error
                                ) {
                                  setSaveError(
                                    error.message ||
                                      "Failed to process image."
                                  );
                                }
                              }}
                            />
                          </div>

                          {part.imageUrl && (
                            <div className="technical-image-preview">
                              <img
                                src={
                                  part.imageUrl
                                }
                                alt={
                                  part.partName ||
                                  part.imageName ||
                                  "Machine part"
                                }
                              />
                            </div>
                          )}

                          <div className="form-group">
                            <label>
                              Part Name
                            </label>

                            <input
                              type="text"
                              value={
                                part.partName ||
                                ""
                              }
                              placeholder="Part name"
                              onChange={(e) =>
                                updateMixedPartContent(
                                  item.id,
                                  blockIndex,
                                  partIndex,
                                  "partName",
                                  e.target
                                    .value
                                )
                              }
                            />
                          </div>

                          <RichTextEditor
                            value={
                              part.html ||
                              ""
                            }
                            onChange={(
                              value
                            ) =>
                              updateMixedPartContent(
                                item.id,
                                blockIndex,
                                partIndex,
                                "html",
                                value
                              )
                            }
                            placeholder="Part description..."
                          />
                        </>
                      )}
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        );
      }

      // ---------------------------------------------
      // FALLBACK
      // ---------------------------------------------

      return (
        <div className="technical-editor-content">
          <div className="form-group">
            <label>
              Content
            </label>

            <RichTextEditor
              value={
                content.html ||
                content.text ||
                ""
              }
              onChange={(value) =>
                updateTechnicalBlockContent(
                  item.id,
                  blockIndex,
                  "html",
                  value
                )
              }
            />
          </div>
        </div>
      );
    };

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="create-quotation-page">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="quotation-header">
        <div>
          <h1>
            Create Quotation
          </h1>

          <p>
            Create a professional
            quotation with automatic
            product details.
          </p>
        </div>

        <div className="quotation-number-box">
          <span>
            Quotation No.
          </span>

          <strong>
            {quotationNumber}
          </strong>
        </div>
      </div>

      {/* =================================================
          MESSAGES
      ================================================= */}

      {saveMessage && (
        <div className="success-message">
          {saveMessage}
        </div>
      )}

      {saveError && (
        <div className="error-message">
          {saveError}
        </div>
      )}

      {productsError && (
        <div className="error-message">
          {productsError}
        </div>
      )}

      {/* =================================================
          01 QUOTATION DETAILS
      ================================================= */}

      <section className="quotation-card">
        <div className="section-title">
          <span className="section-number">
            01
          </span>

          <div>
            <h2>
              Quotation Details
            </h2>

            <p>
              Basic quotation information
            </p>
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label>
              Quotation Number
            </label>

            <input
              type="text"
              value={
                quotationNumber
              }
              readOnly
            />
          </div>

          <div className="form-group">
            <label>
            Quotation Heading
            </label>

            <input
            type="text"
            maxLength={60}
            value={quotationHeading}
            onChange={(e) =>
              setQuotationHeading(
                e.target.value
              )
            }
            />
          </div>

          <div className="form-group">
            <label>
              Quotation Date
              <span>*</span>
            </label>

            <input
              type="date"
              value={
                quotationDate
              }
              onChange={(e) =>
                setQuotationDate(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label>
              Valid Until
            </label>

            <input
              type="date"
              value={
                validUntil
              }
              onChange={(e) =>
                setValidUntil(
                  e.target.value
                )
              }
            />
          </div>
        </div>
      </section>

      {/* =================================================
          02 CUSTOMER
      ================================================= */}

      <section className="quotation-card">
        <div className="section-title">
          <span className="section-number">
            02
          </span>

          <div>
            <h2>
              Customer Details
            </h2>

            <p>
              Customer and company
              information
            </p>
          </div>
        </div>

        <div className="form-grid">
          <div className="form-group">
            <label>
              Customer Name
              <span>*</span>
            </label>

            <input
              type="text"
              placeholder="Enter customer name"
              value={
                customerName
              }
              onChange={(e) =>
                setCustomerName(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label>
              Company
            </label>

            <input
              type="text"
              placeholder="Enter company name"
              value={
                company
              }
              onChange={(e) =>
                setCompany(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label>
              Phone
            </label>

            <input
              type="text"
              placeholder="Enter phone number"
              value={
                phone
              }
              onChange={(e) =>
                setPhone(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label>
              Email
            </label>

            <input
              type="email"
              placeholder="Enter email"
              value={
                email
              }
              onChange={(e) =>
                setEmail(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group">
            <label>
              GSTIN
            </label>

            <input
              type="text"
              placeholder="Enter GSTIN"
              value={
                gstin
              }
              onChange={(e) =>
                setGstin(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group full-width">
            <label>
              Address
            </label>

            <textarea
              rows="3"
              placeholder="Enter customer address"
              value={
                address
              }
              onChange={(e) =>
                setAddress(
                  e.target.value
                )
              }
            />
          </div>
        </div>
      </section>

      {/* =================================================
          03 PRODUCTS
      ================================================= */}

      <section className="quotation-card">
        <div className="section-title">
          <span className="section-number">
            03
          </span>

          <div>
            <h2>
              Products / Machines
            </h2>

            <p>
              Category → Model →
              automatic machine details
            </p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={
              addItem
            }
          >
            + Add Machine
          </button>
        </div>

        {productsLoading ? (
          <div className="loading-box">
            Loading products...
          </div>
        ) : (
          <div className="items-wrapper">
            {items.map(
              (
                item,
                index
              ) => {
                const itemAmount =
                  Number(
                    item.quantity ||
                      0
                  ) *
                  Number(
                    item.unitPrice ||
                      0
                  );
                const quotationDimensions = (
                  Array.isArray(item.specifications)
                    ? item.specifications
                    : []
                ).filter(
                  (spec) =>
                    ["full width", "full length"].includes(
                      String(spec.label || "").trim().toLowerCase()
                    ) &&
                    spec.value !== null &&
                    spec.value !== undefined &&
                    String(spec.value).trim() !== ""
                );

                const categoryProducts =
                  getProductsByCategory(
                    item.category
                  );

                return (
                  <div
                    className="machine-item"
                    key={
                      item.id
                    }
                  >
                    {/* ITEM HEADER */}

                    <div className="machine-item-header">
                      <div className="item-index">
                        {String(
                          index +
                            1
                        ).padStart(
                          2,
                          "0"
                        )}
                      </div>

                      <div>
                        <h3>
                          Machine{" "}
                          {index +
                            1}
                        </h3>

                        <p>
                          Select category
                          and model
                        </p>
                      </div>

                      {items.length >
                        1 && (
                        <button
                          type="button"
                          className="danger-outline-button"
                          onClick={() =>
                            removeItem(
                              item.id
                            )
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    {/* CATEGORY / MODEL / PRICE */}

                    <div className="product-row">
                      <div className="form-group">
                        <label>
                          Machine Category
                          <span>*</span>
                        </label>

                        <select
                          value={
                            item.category
                          }
                          onChange={(e) =>
                            handleCategoryChange(
                              item.id,
                              e.target
                                .value
                            )
                          }
                        >
                          <option value="">
                            Select Category
                          </option>

                          {categories.map(
                            (
                              category
                            ) => (
                              <option
                                key={
                                  category
                                }
                                value={
                                  category
                                }
                              >
                                {
                                  category
                                }
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div className="form-group">
                        <label>
                          Model / Product
                          <span>*</span>
                        </label>

                        <select
                          value={
                            item.productId
                          }
                          disabled={
                            !item.category
                          }
                          onChange={(e) =>
                            handleProductChange(
                              item.id,
                              e.target
                                .value
                            )
                          }
                        >
                          <option value="">
                            {item.category
                              ? "Select Model"
                              : "Select Category First"}
                          </option>

                          {categoryProducts.map(
                            (
                              product
                            ) => (
                              <option
                                key={
                                  product.id
                                }
                                value={
                                  product.id
                                }
                              >
                                {product.model ||
                                  product.name}

                                {product.model &&
                                product.name &&
                                product.model !==
                                  product.name
                                  ? ` — ${product.name}`
                                  : ""}
                              </option>
                            )
                          )}
                        </select>
                      </div>

                      <div className="form-group small-field">
                        <label>
                          Quantity
                          <span>*</span>
                        </label>

                        <input
                          type="number"
                          min="1"
                          value={
                            item.quantity
                          }
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "quantity",
                              e.target
                                .value
                            )
                          }
                        />
                      </div>

                      <div className="form-group price-field">
                        <label>
                          Unit Price
                          <span>*</span>
                        </label>

                        <input
                          type="number"
                          min="0"
                          value={
                            item.unitPrice
                          }
                          placeholder="Enter price"
                          onChange={(e) =>
                            updateItem(
                              item.id,
                              "unitPrice",
                              e.target
                                .value
                            )
                          }
                        />
                      </div>

                      <div className="amount-box">
                        <span>
                          Amount
                        </span>

                        <strong>
                          {formatCurrency(
                            itemAmount
                          )}
                        </strong>
                      </div>
                    </div>

                    {item.productId && (
                      <QuotationAttachments
                        attachments={item.attachments || []}
                        products={products}
                        categories={categories}
                        onChange={(attachments) =>
                          updateItem(item.id, "attachments", attachments)
                        }
                        onAttach={(product) =>
                          attachProductToQuotationItem(item.id, product)
                        }
                      />
                    )}

                    {quotationDimensions.length > 0 && (
                      <div className="quotation-dimension-summary">
                        {quotationDimensions.map((spec) => (
                          <div key={spec.label}>
                            <span>{spec.label}</span>
                            <strong>{spec.value}</strong>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* DESCRIPTION */}

                    <div className="form-group">
                      <div className="description-header">
                        <label>
                          Product Details /
                          Quotation Description
                        </label>

                        {item.productId && (
                          <button
                            type="button"
                            className="text-button"
                            onClick={() =>
                              resetDescription(
                                item.id
                              )
                            }
                          >
                            Reset from Product
                          </button>
                        )}
                      </div>

                      <textarea
                        className="description-textarea"
                        rows="9"
                        placeholder="Product description will be auto-filled..."
                        value={
                          item.description
                        }
                        onChange={(e) =>
                          setItems(
                            (
                              currentItems
                            ) =>
                              currentItems.map(
                                (
                                  currentItem
                                ) =>
                                  currentItem.id ===
                                  item.id
                                    ? {
                                        ...currentItem,

                                        description:
                                          e.target
                                            .value,

                                        descriptionManuallyEdited:
                                          true,
                                      }
                                    : currentItem
                              )
                          )
                        }
                      />

                      <small className="helper-text">
                        You can edit this
                        description for this
                        quotation only.
                        The saved Product will
                        not be changed.
                      </small>
                    </div>

                    {/* =================================================
                        CUSTOMIZATION
                    ================================================= */}

                    {item.productId && (
                      <div className="customize-section">
                        <button
                          type="button"
                          className="customize-button"
                          onClick={() =>
                            updateItem(
                              item.id,
                              "customizeOpen",
                              !item.customizeOpen
                            )
                          }
                        >
                          {item.customizeOpen
                            ? "− Hide Customization"
                            : "⚙ Customize for This Quotation"}
                        </button>

                        {item.customizeOpen && (
                          <div className="customization-panel">

                            <div className="customization-header">
                              <div>
                                <h3>
                                  Customize Machine
                                  Details
                                </h3>

                                <p>
                                  Changes made here
                                  apply only to this
                                  quotation.
                                </p>
                              </div>

                              <button
                                type="button"
                                className="secondary-button"
                                onClick={() =>
                                  resetProductDetails(
                                    item.id
                                  )
                                }
                              >
                                Reset Product Details
                              </button>
                            </div>

                            {/* =================================================
                                INCLUDED ITEMS
                            ================================================= */}

                            <div className="custom-block">
                              <div className="custom-block-header">
                                <div>
                                  <h4>
                                    Included With Machine
                                  </h4>

                                  <span>
                                    Customer-specific
                                    included items
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className="small-primary-button"
                                  onClick={() =>
                                    addIncludedItem(
                                      item.id
                                    )
                                  }
                                >
                                  + Add Item
                                </button>
                              </div>

                              {item.includedItems
                                .length ===
                              0 ? (
                                <div className="empty-custom-box">
                                  No included items.
                                </div>
                              ) : (
                                <div className="included-items-list">
                                  {item.includedItems.map(
                                    (
                                      includedItem,
                                      includedIndex
                                    ) => (
                                      <div
                                        className="included-item-card"
                                        key={
                                          includedItem.id
                                        }
                                      >
                                        <div className="included-item-number">
                                          {includedIndex +
                                            1}
                                        </div>

                                        <div className="included-item-fields">
                                          <div className="form-group">
                                            <label>
                                              Item Name
                                            </label>

                                            <input
                                              type="text"
                                              value={
                                                includedItem.name
                                              }
                                              placeholder="Item name"
                                              onChange={(
                                                e
                                              ) =>
                                                updateIncludedItem(
                                                  item.id,
                                                  includedItem.id,
                                                  "name",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            />
                                          </div>

                                          <div className="form-group">
                                            <label>
                                              Description
                                            </label>

                                            <input
                                              type="text"
                                              value={
                                                includedItem.description
                                              }
                                              placeholder="Description"
                                              onChange={(
                                                e
                                              ) =>
                                                updateIncludedItem(
                                                  item.id,
                                                  includedItem.id,
                                                  "description",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            />
                                          </div>

                                          <div className="form-group">
                                            <label>
                                              Quantity
                                            </label>

                                            <input
                                              type="number"
                                              min="0"
                                              value={
                                                includedItem.quantity
                                              }
                                              onChange={(
                                                e
                                              ) =>
                                                updateIncludedItem(
                                                  item.id,
                                                  includedItem.id,
                                                  "quantity",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            />
                                          </div>

                                          <div className="form-group">
                                            <label>
                                              Unit
                                            </label>

                                            <input
                                              type="text"
                                              value={
                                                includedItem.unit
                                              }
                                              placeholder="Nos"
                                              onChange={(
                                                e
                                              ) =>
                                                updateIncludedItem(
                                                  item.id,
                                                  includedItem.id,
                                                  "unit",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            />
                                          </div>

                                          <div className="form-group">
                                            <label>
                                              Status
                                            </label>

                                            <select
                                              value={
                                                includedItem.status
                                              }
                                              onChange={(
                                                e
                                              ) =>
                                                updateIncludedItem(
                                                  item.id,
                                                  includedItem.id,
                                                  "status",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            >
                                              <option value="Included">
                                                Included
                                              </option>

                                              <option value="Optional">
                                                Optional
                                              </option>

                                              <option value="Extra">
                                                Extra
                                              </option>
                                            </select>
                                          </div>

                                          <div className="included-delete-wrap">
                                            <button
                                              type="button"
                                              className="delete-button"
                                              onClick={() =>
                                                deleteIncludedItem(
                                                  item.id,
                                                  includedItem.id
                                                )
                                              }
                                            >
                                              Delete
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                            </div>

                            {/* =================================================
                                TECHNICAL CONTENT BUILDER
                            ================================================= */}

                            <div className="custom-block technical-content-custom-block">

                              <div className="custom-block-header">
                                <div>
                                  <h4>
                                    Technical Content
                                  </h4>

                                  <span>
                                    Product Master content
                                    is copied here as a
                                    quotation-specific
                                    snapshot.
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  className="small-primary-button"
                                  onClick={() =>
                                    addTechnicalContentBlock(
                                      item.id
                                    )
                                  }
                                >
                                  + Add Block
                                </button>
                              </div>

                              {item.technicalContentBlocks
                                .length ===
                              0 ? (
                                <div className="empty-custom-box">
                                  <strong>
                                    No technical content
                                    blocks.
                                  </strong>

                                  <div>
                                    Add a custom block
                                    using the button
                                    above.
                                  </div>

                                  <button
                                    type="button"
                                    className="small-primary-button"
                                    style={{
                                      marginTop:
                                        "12px",
                                    }}
                                    onClick={() =>
                                      addTechnicalContentBlock(
                                        item.id
                                      )
                                    }
                                  >
                                    + Add First Block
                                  </button>
                                </div>
                              ) : (
                                <div className="technical-content-blocks-list">

                                  {item.technicalContentBlocks.map(
                                    (
                                      block,
                                      blockIndex
                                    ) => (
                                      <div
                                        className="technical-content-block-card"
                                        key={
                                          block.id ||
                                          `${item.id}-technical-${blockIndex}`
                                        }
                                      >

                                        {/* BLOCK HEADER */}

                                        <div className="technical-content-block-header">
                                          <div>
                                            <div className="technical-content-block-title">
                                              <strong>
                                                Technical Block{" "}
                                                {blockIndex +
                                                  1}
                                              </strong>

                                              <span>
                                                {
                                                  getTechnicalBlockLabel(
                                                    block.type
                                                  )
                                                }
                                              </span>
                                            </div>

                                            <small>
                                              Block{" "}
                                              {blockIndex +
                                                1}{" "}
                                              of{" "}
                                              {
                                                item
                                                  .technicalContentBlocks
                                                  .length
                                              }
                                            </small>
                                          </div>

                                          <div className="technical-content-block-controls">

                                            <button
                                              type="button"
                                              className="secondary-button"
                                              disabled={
                                                blockIndex ===
                                                0
                                              }
                                              onClick={() =>
                                                moveTechnicalContentBlock(
                                                  item.id,
                                                  blockIndex,
                                                  "up"
                                                )
                                              }
                                            >
                                              ↑ Move Up
                                            </button>

                                            <button
                                              type="button"
                                              className="secondary-button"
                                              disabled={
                                                blockIndex ===
                                                item
                                                  .technicalContentBlocks
                                                  .length -
                                                  1
                                              }
                                              onClick={() =>
                                                moveTechnicalContentBlock(
                                                  item.id,
                                                  blockIndex,
                                                  "down"
                                                )
                                              }
                                            >
                                              ↓ Move Down
                                            </button>

                                            <button
                                              type="button"
                                              className="secondary-button"
                                              onClick={() =>
                                                duplicateTechnicalContentBlock(
                                                  item.id,
                                                  blockIndex
                                                )
                                              }
                                            >
                                              Duplicate
                                            </button>

                                            <button
                                              type="button"
                                              className="delete-button"
                                              onClick={() =>
                                                removeTechnicalContentBlock(
                                                  item.id,
                                                  blockIndex
                                                )
                                              }
                                            >
                                              Delete
                                            </button>

                                          </div>
                                        </div>

                                        {/* TYPE / TITLE */}

                                        <div className="form-grid technical-block-meta-grid">

                                          <div className="form-group">
                                            <label>
                                              Block Type
                                            </label>

                                            <select
                                              value={
                                                block.type
                                              }
                                              onChange={(
                                                e
                                              ) => {
                                                const nextType =
                                                  e.target
                                                    .value;

                                                updateTechnicalBlock(
                                                  item.id,
                                                  blockIndex,
                                                  (
                                                    currentBlock
                                                  ) => {
                                                    const oldContent =
                                                      currentBlock.content ||
                                                      {};

                                                    let rows =
                                                      Array.isArray(
                                                        oldContent.rows
                                                      )
                                                        ? oldContent.rows
                                                        : [];

                                                    if (
                                                      nextType ===
                                                        "table" &&
                                                      rows.length ===
                                                        0
                                                    ) {
                                                      rows =
                                                        createEmptyTable();
                                                    }

                                                    let bullets =
                                                      Array.isArray(
                                                        oldContent.bullets
                                                      )
                                                        ? oldContent.bullets
                                                        : [];

                                                    if (
                                                      nextType ===
                                                        "bullet_list" &&
                                                      bullets.length ===
                                                        0
                                                    ) {
                                                      bullets =
                                                        [
                                                          "",
                                                        ];
                                                    }

                                                    return {
                                                      ...currentBlock,

                                                      type:
                                                        nextType,

                                                      content:
                                                        {
                                                          ...oldContent,

                                                          rows,

                                                          bullets,

                                                          parts:
                                                            Array.isArray(
                                                              oldContent.parts
                                                            )
                                                              ? oldContent.parts
                                                              : [],
                                                        },
                                                    };
                                                  }
                                                );
                                              }}
                                            >
                                              <option value="rich_paragraph">
                                                Rich Paragraph
                                              </option>

                                              <option value="bullet_list">
                                                Bullet List
                                              </option>

                                              <option value="table">
                                                Table
                                              </option>

                                              <option value="image_machine_part">
                                                Machine Part Image
                                              </option>

                                              <option value="mixed">
                                                Mixed Content
                                              </option>
                                            </select>
                                          </div>

                                          <div className="form-group">
                                            <label>
                                              Title
                                            </label>

                                            <input
                                              type="text"
                                              value={
                                                block
                                                  .content
                                                  ?.title ||
                                                ""
                                              }
                                              placeholder="Technical Specifications"
                                              onChange={(
                                                e
                                              ) =>
                                                updateTechnicalBlockContent(
                                                  item.id,
                                                  blockIndex,
                                                  "title",
                                                  e.target
                                                    .value
                                                )
                                              }
                                            />
                                          </div>

                                        </div>

                                        {/* TYPE SPECIFIC */}

                                        {renderTechnicalBlockEditor(
                                          item,
                                          block,
                                          blockIndex
                                        )}

                                      </div>
                                    )
                                  )}

                                  <div className="add-block-bottom-wrap" style={{ marginTop: '16px', display: 'flex', justifyContent: 'center' }}>
                                    <button
                                      type="button"
                                      className="small-primary-button"
                                      onClick={() =>
                                        addTechnicalContentBlock(
                                          item.id
                                        )
                                      }
                                    >
                                      + Add Block
                                    </button>
                                  </div>

                                </div>
                              )}

                            </div>

                            <div className="customization-note">
                              <strong>
                                Note:
                              </strong>{" "}
                              Technical content,
                              specifications and
                              included items edited
                              here belong only to
                              this quotation.
                              Product Master remains
                              unchanged.
                            </div>

                          </div>
                        )}
                      </div>
                    )}

                  </div>
                );
              }
            )}
          </div>
        )}
      </section>

      {/* =================================================
          04 ADDITIONAL ITEMS
      ================================================= */}

      <section className="quotation-card">

        <div className="section-title">

          <span className="section-number">
            04
          </span>

          <div>
            <h2>
              Additional Items
            </h2>

            <p>
              Add customer-specific
              extra items
            </p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={
              addAdditionalItem
            }
          >
            + Add Item
          </button>

        </div>

        {additionalItemsLoading && (
          <div className="helper-text">
            Loading saved additional
            items...
          </div>
        )}

        {additionalItems.length === 0 &&
        attachmentChargeItems.length === 0 ? (
          <div className="empty-custom-box">
            No additional items added.
          </div>
        ) : (
          <div className="additional-items-list">

            {additionalItems.map(
              (
                item,
                index
              ) => (
                <div
                  className="additional-item-row"
                  key={
                    item.id
                  }
                >

                  <div className="item-index">
                    {index +
                      1}
                  </div>

                  {availableAdditionalItems.length >
                    0 && (
                    <div className="form-group">
                      <label>
                        Saved Item
                      </label>

                      <select
                        value={
                          item.additionalItemId
                        }
                        onChange={(e) =>
                          selectAdditionalItem(
                            item.id,
                            e.target
                              .value
                          )
                        }
                      >
                        <option value="">
                          Custom Item
                        </option>

                        {availableAdditionalItems.map(
                          (
                            availableItem
                          ) => (
                            <option
                              key={
                                availableItem.id
                              }
                              value={
                                availableItem.id
                              }
                            >
                              {
                                availableItem.name
                              }
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  )}

                  <div className="form-group">
                    <label>
                      Item Name
                    </label>

                    <input
                      type="text"
                      value={
                        item.name
                      }
                      placeholder="Item name"
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "name",
                          e.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label>
                      Description
                    </label>

                    <input
                      type="text"
                      value={
                        item.description
                      }
                      placeholder="Description"
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "description",
                          e.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="form-group small-field">
                    <label>
                      Qty
                    </label>

                    <input
                      type="number"
                      min="1"
                      value={
                        item.quantity
                      }
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "quantity",
                          e.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="form-group small-field">
                    <label>
                      Unit
                    </label>

                    <input
                      type="text"
                      value={
                        item.unit
                      }
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "unit",
                          e.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="form-group price-field">
                    <label>
                      Unit Price
                    </label>

                    <input
                      type="number"
                      min="0"
                      value={
                        item.unitPrice
                      }
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "unitPrice",
                          e.target
                            .value
                        )
                      }
                    />
                  </div>

                  <div className="amount-box">
                    <span>
                      Amount
                    </span>

                    <strong>
                      {formatCurrency(
                        item.amount
                      )}
                    </strong>
                  </div>

                  <button
                    type="button"
                    className="delete-button"
                    onClick={() =>
                      removeAdditionalItem(
                        item.id
                      )
                    }
                  >
                    Delete
                  </button>

                </div>
              )
            )}

            {attachmentChargeItems.map((item, index) => (
              <div
                className="additional-item-row attachment-charge-row"
                key={`attachment-${item.clientId || item.sourceProductId}-${index}`}
              >
                <div className="item-index">
                  {additionalItems.length + index + 1}
                </div>
                <div className="form-group">
                  <label>Attach Product</label>
                  <input
                    type="text"
                    readOnly
                    value={`${item.productName}${item.model ? ` — ${item.model}` : ""}`}
                  />
                </div>
                <div className="form-group">
                  <label>Description</label>
                  <input type="text" readOnly value={item.description || ""} />
                </div>
                <div className="form-group small-field">
                  <label>Qty</label>
                  <input type="number" readOnly value={item.quantity} />
                </div>
                <div className="form-group small-field">
                  <label>Unit</label>
                  <input type="text" readOnly value={item.unit || "Nos"} />
                </div>
                <div className="form-group price-field">
                  <label>Unit Price</label>
                  <input type="number" readOnly value={item.unitPrice} />
                </div>
                <div className="amount-box">
                  <span>Amount</span>
                  <strong>{formatCurrency(item.amount)}</strong>
                </div>
              </div>
            ))}

          </div>
        )}

      </section>

      {/* =================================================
          05 SUMMARY
      ================================================= */}

      <section className="quotation-card">

        <div className="section-title">

          <span className="section-number">
            05
          </span>

          <div>
            <h2>
              Quotation Summary
            </h2>

            <p>
              Pricing and tax calculation
            </p>
          </div>

        </div>

        <div className="summary-layout">

          <div className="summary-spacer">

            <div className="summary-info">
              <span>
                Main Machines
              </span>

              <strong>
                {formatCurrency(
                  mainItemsSubtotal
                )}
              </strong>
            </div>

            <div className="summary-info">
              <span>
                Additional Items
              </span>

              <strong>
                {formatCurrency(
                  additionalItemsSubtotal
                )}
              </strong>
            </div>

          </div>

          <div className="summary-box">

            <div className="summary-row">
              <span>
                Subtotal
              </span>

              <strong>
                {formatCurrency(
                  subtotal
                )}
              </strong>
            </div>

            <div className="summary-row">
              <span>
                Discount
              </span>

              <input
                type="number"
                min="0"
                value={
                  discount
                }
                placeholder="0"
                onChange={(e) =>
                  setDiscount(
                    e.target
                      .value
                  )
                }
              />
            </div>

            <div className="summary-row">
              <span>
                Taxable Amount
              </span>

              <strong>
                {formatCurrency(
                  taxableAmount
                )}
              </strong>
            </div>

            <div className="summary-row">
              <span>
                GST (%)
              </span>

              <input
                type="number"
                min="0"
                value={
                  gst
                }
                placeholder="0"
                onChange={(e) =>
                  setGst(
                    e.target
                      .value
                  )
                }
              />
            </div>

            <div className="summary-row">
              <span>
                GST Amount
              </span>

              <strong>
                {formatCurrency(
                  gstAmount
                )}
              </strong>
            </div>

            <div className="summary-grand-total">
              <span>
                Grand Total
              </span>

              <strong>
                {formatCurrency(
                  grandTotal
                )}
              </strong>
            </div>

          </div>

        </div>
      </section>

      {/* =================================================
          06 ADDITIONAL DETAILS
      ================================================= */}

      <section className="quotation-card">

        <div className="section-title">

          <span className="section-number">
            06
          </span>

          <div>
            <h2>
              Additional Details
            </h2>

            <p>
              Terms, notes and amount
              information
            </p>
          </div>

        </div>

        <div className="form-grid">

          <div className="form-group full-width salesperson-selector">
            <label htmlFor="create-salesperson">Sales Team</label>
            <select
              id="create-salesperson"
              value={salespersonId}
              onChange={(e) => {
                const selected = salespeople.find(
                  (person) => String(person.id) === e.target.value
                );
                setSalespersonId(e.target.value);
                if (selected) {
                  setSalespersonName(selected.name);
                  setSalespersonMobile(selected.mobile);
                }
              }}
            >
              <option value="">Choose a salesperson (optional)</option>
              {salespeople.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} — {person.mobile}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>Salesperson Name</label>
            <input
              type="text"
              value={salespersonName}
              onChange={(e) => {
                setSalespersonId("");
                setSalespersonName(e.target.value);
              }}
            />
          </div>

          <div className="form-group">
            <label>Salesperson Mobile Number</label>
            <input
              type="text"
              value={salespersonMobile}
              onChange={(e) => {
                setSalespersonId("");
                setSalespersonMobile(e.target.value);
              }}
            />
          </div>

          <div className="form-group full-width">
            <label>Time of Shipment</label>
            <textarea
              rows="3"
              value={timeOfShipment}
              onChange={(e) => setTimeOfShipment(e.target.value)}
            />
          </div>

          <div className="form-group full-width">
            <label>Terms of Payment</label>
            <textarea
              rows="3"
              value={termsOfPayment}
              onChange={(e) => setTermsOfPayment(e.target.value)}
            />
          </div>

          <div className="form-group full-width">
            <label>
              Amount in Words
            </label>

            <textarea
              rows="2"
              placeholder="Enter amount in words"
              value={
                amountInWords
              }
              onChange={(e) =>
                setAmountInWords(
                  e.target
                    .value
                )
              }
            />
          </div>

          <div className="form-group full-width">
            <label>
              Terms & Conditions
            </label>

            <textarea
              rows="5"
              placeholder="Enter terms and conditions"
              value={
                terms
              }
              onChange={(e) =>
                setTerms(
                  e.target
                    .value
                )
              }
            />
          </div>

          <div className="form-group full-width">
            <label>
              Notes
            </label>

            <textarea
              rows="4"
              placeholder="Enter additional notes"
              value={
                notes
              }
              onChange={(e) =>
                setNotes(
                  e.target
                    .value
                )
              }
            />
          </div>

        </div>
      </section>

      {/* =================================================
          ACTIONS
      ================================================= */}

      <div className="quotation-actions">

        <button
          type="button"
          className="secondary-button large-button"
          onClick={() =>
            window.print()
          }
        >
          Preview
        </button>

        <button
          type="button"
          className="primary-button large-button"
          onClick={
            handleSaveQuotation
          }
          disabled={
            saving
          }
        >
          {saving
            ? "Saving..."
            : "Save Quotation"}
        </button>

        <button
          type="button"
          className="secondary-button large-button"
          onClick={() =>
            window.print()
          }
        >
          Generate PDF
        </button>

      </div>

    </div>
  );
}

export default CreateQuotation;