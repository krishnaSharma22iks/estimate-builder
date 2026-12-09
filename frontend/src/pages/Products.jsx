import { useCallback, useEffect, useRef, useState } from "react";
import "./Product.css";
import {
  useLocation,
  useMatch,
  useNavigate,
  useParams,
} from "react-router-dom";
import { normalizeRichTextPaste } from "../utils/technicalRichText.js";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import AttachProductSelector from "../components/AttachProductSelector.jsx";

const PRODUCT_API = `${API_BASE_URL}/products`;
const PRODUCT_LIST_API = `${PRODUCT_API}/list`;
const CATEGORY_API = `${API_BASE_URL}/categories`;
const ATTACH_PRODUCT_CATEGORY_API = `${API_BASE_URL}/attach-product-categories`;

const EMPTY_FORM = {
  name: "",
  description: "",
  unit: "Nos",
  price: "",

  categoryId: "",
  attachProductCategoryId: "",
  model: "",

  effectiveWidth: "",
  effectiveLength: "",
  fullWidth: "",
  sourcePower: "",
  fullLength: "",

  machineImage: "",

  customSpecifications: [],
  includedItems: [],
  technicalContentBlocks: [],
  attachments: [],
};

/* =========================================================
   HELPERS
========================================================= */

const createEmptyTable = () => [
  ["", ""],
  ["", ""],
];

const createTechnicalBlock = (type = "text", sortOrder = 0) => ({
  type,
  sortOrder,
  content: {
    title: "",
    html: "",
    text: "",
    rows: type === "table" ? createEmptyTable() : [],
    imageUrl: "",
    imageName: "",
  },
});

/*
  Saved technical block types may come from older/newer versions.
  Keep them compatible with the current Product UI without changing
  the actual stored content.
*/
const normalizeTechnicalBlockType = (type) => {
  const normalized = String(type || "")
    .trim()
    .toLowerCase();

  switch (normalized) {
    case "rich_paragraph":
      return "text";

    case "bullet_list":
      return "text";

    case "image_machine_part":
      return "image";

    case "mixed":
      return "text";

    case "text":
    case "heading":
    case "specification":
    case "table":
    case "image":
      return normalized;

    default:
      return "text";
  }
};

/* =========================================================
   RICH TEXT EDITOR
========================================================= */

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

    if (!editor) return;

    const incomingValue = value || "";

    if (document.activeElement !== editor) {
      if (editor.innerHTML !== incomingValue) {
        editor.innerHTML = incomingValue;
      }

      lastValueRef.current = incomingValue;
    }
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
      document.execCommand("insertHTML", false, html);
      emitChange();
    }
  };

  const runCommand = (command, commandValue = null) => {
    const editor = editorRef.current;

    if (!editor) return;

    editor.focus();
    restoreSelection();

    try {
      document.execCommand(command, false, commandValue);
    } catch (error) {
      console.error("Rich text command error:", error);
    }

    emitChange();
  };

  const handleKeyDown = (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === "b") {
      e.preventDefault();
      runCommand("bold");
    }

    if (e.ctrlKey && e.key.toLowerCase() === "i") {
      e.preventDefault();
      runCommand("italic");
    }

    if (e.ctrlKey && e.key.toLowerCase() === "u") {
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

/* =========================================================
   MAIN PRODUCT COMPONENT
========================================================= */

function Product({ productType = "MAIN" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { productId } = useParams();
  const isAttachEditRoute = useMatch(
    "/attach-products/:productId/edit"
  );
  const isAttachDuplicateRoute = useMatch(
    "/attach-products/:productId/duplicate"
  );
  const action = isAttachEditRoute
    ? "edit"
    : isAttachDuplicateRoute
      ? "duplicate"
      : undefined;
  const isAttachProduct = productType === "ATTACH";
  const [products, setProducts] = useState([]);
  const [showProductForm, setShowProductForm] = useState(true);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(false);
  const [attachProductLoadStatus, setAttachProductLoadStatus] = useState("idle");
  const [saving, setSaving] = useState(false);
  const [categoryLoading, setCategoryLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);

  const [machineImage, setMachineImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [isDuplicating, setIsDuplicating] = useState(false);


  /* =========================================================
     PRODUCT SEARCH
  ========================================================= */

  const [productSearch, setProductSearch] = useState("");

  /* =========================================================
     FETCH PRODUCTS
  ========================================================= */

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);

      const response = await fetch(PRODUCT_LIST_API);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to fetch products"
        );
      }

      setProducts(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Fetch products error:", error);

      setError(
        error.message || "Failed to fetch products"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  /* =========================================================
     FETCH CATEGORIES
  ========================================================= */

  const fetchCategories = useCallback(async () => {
    try {
      setCategoryLoading(true);

      const response = await fetch(
        isAttachProduct ? ATTACH_PRODUCT_CATEGORY_API : CATEGORY_API
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Failed to fetch categories"
        );
      }

      setCategories(
        Array.isArray(data) ? data : []
      );
    } catch (error) {
      console.error(
        "Fetch categories error:",
        error
      );

      setError(
        error.message ||
          "Failed to fetch categories"
      );
    } finally {
      setCategoryLoading(false);
    }
  }, [isAttachProduct]);

  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {
    if (!isAttachProduct) {
      fetchProducts();
    }
    fetchCategories();
  }, [fetchCategories, fetchProducts, isAttachProduct]);

  /* =========================================================
     BASIC INPUT
  ========================================================= */

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  /* =========================================================
     CATEGORY
  ========================================================= */

  const handleCategoryChange = (e) => {
    const categoryId = e.target.value;
    const category = categories.find(
      (item) => String(item.id) === categoryId
    );

    if (isAttachProduct) {
      setForm((prev) => ({
        ...prev,
        attachProductCategoryId: categoryId,
        model: prev.model || category?.modelNumber || "",
      }));
      return;
    }

    const models = Array.isArray(category?.models)
      ? category.models.map((model) => String(model || "").trim()).filter(Boolean)
      : [];
    const description = String(category?.description || "").trim();

    setForm((prev) => {
      const currentModel = String(prev.model || "").trim();

      return {
        ...prev,
        categoryId,
        model: models.includes(currentModel) ? prev.model : "",
        ...(description ? { description } : {}),
      };
    });
  };



  /* =========================================================
     MACHINE IMAGE
  ========================================================= */

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError(
        "Please select a valid image file."
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError(
        "Machine image must be less than 5MB."
      );
      return;
    }

    setError("");

    setMachineImage(file);

    const previewUrl =
      URL.createObjectURL(file);

    setImagePreview(previewUrl);
  };

  /* =========================================================
     INCLUDED ITEMS
  ========================================================= */

  const addIncludedItem = () => {
    setForm((prev) => ({
      ...prev,

      includedItems: [
        ...prev.includedItems,

        {
          itemNumber:
            prev.includedItems.length + 1,

          name: "",
          description: "",
          quantity: "",
          unit: "Nos",
          price: "",
          status: "Included",
        },
      ],
    }));
  };

  const updateIncludedItem = (
    index,
    field,
    value
  ) => {
    setForm((prev) => {
      const items = [
        ...prev.includedItems,
      ];

      items[index] = {
        ...items[index],
        [field]: value,
      };

      return {
        ...prev,
        includedItems: items,
      };
    });
  };

  const removeIncludedItem = (index) => {
    setForm((prev) => {
      const items =
        prev.includedItems.filter(
          (_, itemIndex) =>
            itemIndex !== index
        );

      return {
        ...prev,

        includedItems: items.map(
          (item, itemIndex) => ({
            ...item,
            itemNumber: itemIndex + 1,
          })
        ),
      };
    });
  };

  /* =========================================================
     TECHNICAL CONTENT BLOCKS
  ========================================================= */

  const addTechnicalContentBlock = () => {
    setForm((prev) => {
      const nextIndex =
        prev.technicalContentBlocks.length;

      return {
        ...prev,

        technicalContentBlocks: [
          ...prev.technicalContentBlocks,
          createTechnicalBlock(
            "text",
            nextIndex
          ),
        ],
      };
    });
  };

  const updateTechnicalContentBlock = (
    index,
    field,
    value
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const currentBlock = blocks[index];

      if (!currentBlock) {
        return prev;
      }

      let updatedBlock = {
        ...currentBlock,
        [field]: value,
      };

      if (field === "type") {
        const oldContent =
          currentBlock.content || {};

        updatedBlock = {
          ...updatedBlock,

          content: {
            title:
              oldContent.title || "",

            html:
              oldContent.html || "",

            text:
              oldContent.text || "",

            rows:
              value === "table"
                ? Array.isArray(
                    oldContent.rows
                  ) &&
                  oldContent.rows.length
                  ? oldContent.rows
                  : createEmptyTable()
                : Array.isArray(
                    oldContent.rows
                  )
                  ? oldContent.rows
                  : [],

            imageUrl:
              oldContent.imageUrl || "",

            imageName:
              oldContent.imageName || "",
          },
        };
      }

      blocks[index] = updatedBlock;

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const updateTechnicalContentBlockContent = (
    index,
    field,
    value
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      if (!blocks[index]) {
        return prev;
      }

      blocks[index] = {
        ...blocks[index],

        content: {
          ...(blocks[index].content || {}),
          [field]: value,
        },
      };

      return {
        ...prev,
        technicalContentBlocks: blocks,
      };
    });
  };

  const removeTechnicalContentBlock = (
    index
  ) => {
    setForm((prev) => {
      const blocks =
        prev.technicalContentBlocks
          .filter(
            (_, itemIndex) =>
              itemIndex !== index
          )
          .map((block, itemIndex) => ({
            ...block,
            sortOrder: itemIndex,
          }));

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const moveTechnicalContentBlock = (
    index,
    direction
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const targetIndex =
        direction === "up"
          ? index - 1
          : index + 1;

      if (
        targetIndex < 0 ||
        targetIndex >= blocks.length
      ) {
        return prev;
      }

      [
        blocks[index],
        blocks[targetIndex],
      ] = [
        blocks[targetIndex],
        blocks[index],
      ];

      return {
        ...prev,

        technicalContentBlocks:
          blocks.map(
            (block, itemIndex) => ({
              ...block,
              sortOrder: itemIndex,
            })
          ),
      };
    });
  };

  /* =========================================================
     TABLE FUNCTIONS
  ========================================================= */

  const ensureTableRows = (rows) => {
    if (
      !Array.isArray(rows) ||
      rows.length === 0
    ) {
      return createEmptyTable();
    }

    return rows.map((row) =>
      Array.isArray(row)
        ? row
        : [String(row || "")]
    );
  };

  const updateTableCell = (
    blockIndex,
    rowIndex,
    columnIndex,
    value
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block = blocks[blockIndex];

      if (!block) {
        return prev;
      }

      const rows = ensureTableRows(
        block.content?.rows
      ).map((row) => [...row]);

      if (!rows[rowIndex]) {
        rows[rowIndex] = [];
      }

      rows[rowIndex][columnIndex] =
        value;

      blocks[blockIndex] = {
        ...block,

        content: {
          ...(block.content || {}),
          rows,
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const addTableRow = (blockIndex) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block = blocks[blockIndex];

      if (!block) {
        return prev;
      }

      const rows = ensureTableRows(
        block.content?.rows
      ).map((row) => [...row]);

      const columnCount =
        rows[0]?.length || 2;

      rows.push(
        Array(columnCount).fill("")
      );

      blocks[blockIndex] = {
        ...block,

        content: {
          ...(block.content || {}),
          rows,
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const removeTableRow = (
    blockIndex,
    rowIndex
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block = blocks[blockIndex];

      if (!block) {
        return prev;
      }

      const rows = ensureTableRows(
        block.content?.rows
      ).map((row) => [...row]);

      if (rows.length <= 1) {
        return prev;
      }

      rows.splice(rowIndex, 1);

      blocks[blockIndex] = {
        ...block,

        content: {
          ...(block.content || {}),
          rows,
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const addTableColumn = (blockIndex) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block = blocks[blockIndex];

      if (!block) {
        return prev;
      }

      const rows = ensureTableRows(
        block.content?.rows
      ).map((row) => [...row]);

      rows.forEach((row) => {
        row.push("");
      });

      blocks[blockIndex] = {
        ...block,

        content: {
          ...(block.content || {}),
          rows,
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  const removeTableColumn = (
    blockIndex,
    columnIndex
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block = blocks[blockIndex];

      if (!block) {
        return prev;
      }

      const rows = ensureTableRows(
        block.content?.rows
      ).map((row) => [...row]);

      const columnCount =
        rows[0]?.length || 0;

      if (columnCount <= 1) {
        return prev;
      }

      rows.forEach((row) => {
        row.splice(columnIndex, 1);
      });

      blocks[blockIndex] = {
        ...block,

        content: {
          ...(block.content || {}),
          rows,
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  /* =========================================================
     TECHNICAL IMAGE
  ========================================================= */

  const compressImageToDataUrl = (
    file
  ) => {
    return new Promise(
      (resolve, reject) => {
        const reader =
          new FileReader();

        reader.onload = () => {
          const img =
            new Image();

          img.onload = () => {
            const MAX_SIZE = 1800;

            let width =
              img.width;

            let height =
              img.height;

            if (
              width > MAX_SIZE ||
              height > MAX_SIZE
            ) {
              if (
                width > height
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
                0.85
              );

            if (
              !dataUrl.startsWith(
                "data:image/webp"
              )
            ) {
              dataUrl =
                canvas.toDataURL(
                  "image/jpeg",
                  0.85
                );
            }

            resolve(dataUrl);
          };

          img.onerror = () => {
            reject(
              new Error(
                "Could not read image."
              )
            );
          };

          img.src =
            reader.result;
        };

        reader.onerror = () => {
          reject(
            new Error(
              "Could not load image."
            )
          );
        };

        reader.readAsDataURL(file);
      }
    );
  };

  const handleTechnicalImageChange = async (
    index,
    file
  ) => {
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError(
        "Please select a valid image file."
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError(
        "Technical image must be less than 5MB."
      );
      return;
    }

    try {
      setError("");

      const dataUrl =
        await compressImageToDataUrl(
          file
        );

      setForm((prev) => {
        const blocks = [
          ...prev.technicalContentBlocks,
        ];

        const block =
          blocks[index];

        if (!block) {
          return prev;
        }

        blocks[index] = {
          ...block,

          content: {
            ...(block.content || {}),
            imageUrl: dataUrl,
            imageName: file.name,
          },
        };

        return {
          ...prev,
          technicalContentBlocks:
            blocks,
        };
      });
    } catch (error) {
      console.error(
        "Technical image error:",
        error
      );

      setError(
        error.message ||
          "Failed to process technical image."
      );
    }
  };

  const removeTechnicalImage = (
    index
  ) => {
    setForm((prev) => {
      const blocks = [
        ...prev.technicalContentBlocks,
      ];

      const block =
        blocks[index];

      if (!block) {
        return prev;
      }

      blocks[index] = {
        ...block,

        content: {
          ...(block.content || {}),
          imageUrl: "",
          imageName: "",
        },
      };

      return {
        ...prev,
        technicalContentBlocks:
          blocks,
      };
    });
  };

  /* =========================================================
     RESET
  ========================================================= */

  const resetForm = () => {
    setForm({
      ...EMPTY_FORM,

      customSpecifications: [],
      includedItems: [],
      technicalContentBlocks: [],
    });

    setMachineImage(null);
    setImagePreview("");
    setEditingId(null);
    setIsDuplicating(false);

    const fileInput =
      document.getElementById(
        "machineImage"
      );

    if (fileInput) {
      fileInput.value = "";
    }
  };

  /* =========================================================
     SUBMIT PRODUCT
  ========================================================= */

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      /* -----------------------------------------------------
         VALIDATION
      ----------------------------------------------------- */

      if (!form.name.trim()) {
        setError(
          "Product name is required."
        );

        setSaving(false);
        return;
      }

      if (isAttachProduct && !form.attachProductCategoryId) {
        setError("Attach Product Category is required.");
        setSaving(false);
        return;
      }

      if (
        form.price === "" ||
        form.price === null ||
        form.price === undefined
      ) {
        if (!isAttachProduct) {
        setError(
          "Product price is required."
        );

        setSaving(false);
        return;
        }
      }

      if (
        form.price !== "" &&
        Number.isNaN(
          Number(form.price)
        )
      ) {
        setError(
          "Product price must be a valid number."
        );

        setSaving(false);
        return;
      }

      /* -----------------------------------------------------
         PREPARE TECHNICAL BLOCKS
      ----------------------------------------------------- */

      const technicalContentBlocks =
        Array.isArray(
          form.technicalContentBlocks
        )
          ? form.technicalContentBlocks
              .filter(
                (block) =>
                  block &&
                  String(
                    block.type || ""
                  ).trim()
              )
              .map(
                (block, index) => {
                  const content =
                    block.content ||
                    {};

                  const cleanedContent =
                    {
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

                      imageUrl:
                        content.imageUrl ||
                        "",

                      imageName:
                        content.imageName ||
                        "",
                    };

                  if (
                    block.type ===
                    "table"
                  ) {
                    cleanedContent.rows =
                      ensureTableRows(
                        content.rows
                      ).map(
                        (row) =>
                          row.map(
                            (cell) =>
                              String(
                                cell ||
                                  ""
                              )
                          )
                      );
                  } else {
                    cleanedContent.rows =
                      [];
                  }

                  return {
                    type:
                      String(
                        block.type ||
                          "text"
                      ).trim(),

                    sortOrder:
                      Number(
                        block.sortOrder ??
                          index
                      ),

                    content:
                      cleanedContent,
                  };
                }
              )
          : [];

      /* -----------------------------------------------------
         PRODUCT DATA
      ----------------------------------------------------- */

      const productData = {
        name: form.name.trim(),
        productType: isAttachProduct ? "ATTACH" : "MAIN",

        description:
          form.description?.trim() ||
          null,

        unit:
          form.unit?.trim() || "Nos",

        price: form.price === "" ? "" : Number(form.price),

        /* CATEGORY */

        categoryId:
          !isAttachProduct &&
          form.categoryId !== "" &&
          form.categoryId !== null &&
          form.categoryId !== undefined
            ? Number(
                form.categoryId
              )
            : null,
        attachProductCategoryId:
          isAttachProduct &&
          form.attachProductCategoryId !== "" &&
          form.attachProductCategoryId !== null &&
          form.attachProductCategoryId !== undefined
            ? Number(form.attachProductCategoryId)
            : null,

        /* MODEL */

        model:
          form.model?.trim() ||
          null,

        /* FIXED SPECIFICATIONS */

        effectiveWidth:
          form.effectiveWidth?.trim() ||
          null,

        effectiveLength:
          form.effectiveLength?.trim() ||
          null,

        fullWidth:
          form.fullWidth?.trim() ||
          null,

        sourcePower:
          form.sourcePower?.trim() ||
          null,

        fullLength:
          form.fullLength?.trim() ||
          null,

        /* EXISTING MACHINE IMAGE */

        machineImage:
          (editingId || isDuplicating) && !machineImage
            ? form.machineImage ||
              null
            : null,

        /* CUSTOM SPECIFICATIONS */

        customSpecifications:
          Array.isArray(
            form.customSpecifications
          )
            ? form.customSpecifications
                .filter(
                  (spec) =>
                    spec &&
                    (
                      String(
                        spec.name ||
                          ""
                      ).trim() ||
                      String(
                        spec.value ||
                          ""
                      ).trim()
                    )
                )
                .map((spec) => ({
                  name:
                    String(
                      spec.name ||
                        ""
                    ).trim(),

                  value:
                    String(
                      spec.value ||
                        ""
                    ).trim(),
                }))
            : [],

        /* INCLUDED ITEMS */

        includedItems:
          Array.isArray(
            form.includedItems
          )
            ? form.includedItems
                .filter(
                  (item) =>
                    item &&
                    String(
                      item.name ||
                        ""
                    ).trim()
                )
                .map(
                  (item, index) => ({
                    itemNumber:
                      Number(
                        item.itemNumber ||
                          index + 1
                      ),

                    name:
                      String(
                        item.name ||
                          ""
                      ).trim(),

                    description:
                      String(
                        item.description ||
                          ""
                      ).trim(),

                    quantity:
                      item.quantity ===
                        "" ||
                      item.quantity ===
                        null ||
                      item.quantity ===
                        undefined
                        ? null
                        : Number(
                            item.quantity
                          ),

                    unit:
                      String(
                        item.unit ||
                          "Nos"
                      ).trim(),

                    price:
                      item.price ===
                        "" ||
                      item.price ===
                        null ||
                      item.price ===
                        undefined
                        ? 0
                        : Number(
                            item.price
                          ),

                    status:
                      String(
                        item.status ||
                          "Included"
                      ).trim(),
                  })
                )
            : [],

        /* TECHNICAL CONTENT */

        technicalContentBlocks,
        ...(isAttachProduct
          ? {}
          : {
              attachments: form.attachments.map(
                (attachment, index) => ({
                  attachProductId: Number(attachment.attachProductId),
                  quantity: Number(attachment.quantity || 1),
                  includeTechnicalContent:
                    attachment.includeTechnicalContent !== false,
                  sortOrder: index,
                })
              ),
            }),
      };

      /* -----------------------------------------------------
         URL / METHOD
      ----------------------------------------------------- */

      const url = editingId
        ? `${PRODUCT_API}/${editingId}`
        : PRODUCT_API;

      const method = editingId
        ? "PUT"
        : "POST";

      /* -----------------------------------------------------
         FORM DATA
      ----------------------------------------------------- */

      const formData =
        new FormData();

      formData.append(
        "productData",
        JSON.stringify(
          productData
        )
      );

      /* -----------------------------------------------------
         MACHINE IMAGE
      ----------------------------------------------------- */

      if (
        machineImage instanceof
        File
      ) {
        formData.append(
          "machineImage",
          machineImage
        );
      }

      /* -----------------------------------------------------
         API REQUEST
      ----------------------------------------------------- */

      const response =
        await fetch(
          url,
          {
            method,

            headers: {
              Accept:
                "application/json",
            },

            body: formData,
          }
        );

      /* -----------------------------------------------------
         RESPONSE
      ----------------------------------------------------- */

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

      /* -----------------------------------------------------
         API ERROR
      ----------------------------------------------------- */

      if (!response.ok) {
        throw new Error(
          data?.message ||
            "Failed to save product"
        );
      }

      /* -----------------------------------------------------
         SUCCESS
      ----------------------------------------------------- */

      setSuccess(
        isDuplicating
          ? "Product duplicated successfully."
          : editingId
          ? "Product updated successfully."
          : "Product created successfully."
      );

      /* -----------------------------------------------------
         RESET
      ----------------------------------------------------- */

      resetForm();

      /* -----------------------------------------------------
         REFRESH
      ----------------------------------------------------- */

      if (isAttachProduct) {
        navigate("/attach-products", { replace: true });
      } else {
        await fetchProducts();
      }
    } catch (error) {
      console.error(
        "Save product error:",
        error
      );

      setError(
        error?.message ||
          "Failed to save product."
      );
    } finally {
      setSaving(false);
    }
  };

  /* =========================================================
     EDIT PRODUCT
  ========================================================= */

  const handleEdit = useCallback((product, duplicate = false) => {
    setEditingId(duplicate ? null : product.id);
    setIsDuplicating(duplicate);

    const categoryId =
      product.categoryId ??
      product.category?.id ??
      "";
    const attachProductCategoryId =
      product.attachProductCategoryId ??
      (isAttachProduct ? categoryId : "");

      

    /* -------------------------------------------------------
       TECHNICAL BLOCKS
    ------------------------------------------------------- */

    const technicalBlocks =
      Array.isArray(
        product.technicalContentBlocks
      )
        ? product.technicalContentBlocks.map(
            (block, index) => {
              let content =
                block?.content;

              /*
                Backend normally returns content as JSON string.
                Parse it without destroying any existing data.
              */
              if (
                typeof content ===
                "string"
              ) {
                try {
                  content =
                    JSON.parse(
                      content
                    );
                } catch (error) {
                  console.warn(
                    "Could not parse technical block content:",
                    error
                  );

                  /*
                    If parsing fails, preserve the original
                    string as text instead of replacing it
                    with an empty object.
                  */
                  content = {
                    title: "",
                    html: "",
                    text: content,
                    rows: [],
                    imageUrl: "",
                    imageName: "",
                  };
                }
              }

              content =
                content || {};

              /*
                Keep the current editor compatible with
                previously saved technical block types.
              */
              const uiType =
                normalizeTechnicalBlockType(
                  block?.type
                );

              let rows =
                Array.isArray(
                  content.rows
                )
                  ? content.rows
                  : [];

              if (
                uiType === "table" &&
                rows.length === 0
              ) {
                rows =
                  createEmptyTable();
              }

              /*
                For canonical bullet_list blocks, preserve
                the HTML/text exactly as stored.
              */
              let html =
                content.html || "";

              let text =
                content.text || "";

              /*
                If a saved rich block contains an HTML-like
                content field instead of html, preserve it.
              */
              if (
                !html &&
                typeof content.content ===
                  "string"
              ) {
                if (
                  /<[^>]+>/.test(
                    content.content
                  )
                ) {
                  html =
                    content.content;
                } else if (!text) {
                  text =
                    content.content;
                }
              }

              return {
                type: uiType,

                sortOrder:
                  block?.sortOrder ??
                  index,

                content: {
                  title:
                    content.title ||
                    "",

                  html,

                  text,

                  rows,

                  imageUrl:
                    content.imageUrl ||
                    "",

                  imageName:
                    content.imageName ||
                    "",
                },
              };
            }
          )
        : [];

    console.log(
      "EDIT PRODUCT:",
      product
    );

    console.log(
      "TECHNICAL BLOCKS FROM PRODUCT:",
      product.technicalContentBlocks
    );

    console.log(
      "NORMALIZED TECHNICAL BLOCKS:",
      technicalBlocks
    );

    /* -------------------------------------------------------
       PRODUCT FORM
    ------------------------------------------------------- */

    setForm({
      name: product.name || "",

      description:
        product.description || "",

      unit:
        product.unit || "Nos",

      price:
        product.priceEntered === false
          ? ""
          : product.price ?? "",

      categoryId: isAttachProduct ? "" : categoryId,

      attachProductCategoryId: isAttachProduct
        ? attachProductCategoryId
        : "",

      model:
        product.model || "",

      effectiveWidth:
        product.effectiveWidth || "",

      effectiveLength:
        product.effectiveLength || "",

      fullWidth:
        product.fullWidth || "",

      sourcePower:
        product.sourcePower || "",

      fullLength:
        product.fullLength || "",

      machineImage:
        product.machineImage || "",

      customSpecifications:
        Array.isArray(
          product.customSpecifications
        )
          ? product.customSpecifications
          : [],

      includedItems:
        Array.isArray(
          product.includedItems
        )
          ? product.includedItems.map(
              (item, index) => ({
                itemNumber:
                  item.itemNumber ??
                  index + 1,

                name:
                  item.name || "",

                description:
                  item.description ||
                  "",

                quantity:
                  item.quantity ?? "",

                unit:
                  item.unit || "Nos",

                price:
                  item.price ?? "",

                status:
                  item.status ||
                  "Included",
              })
            )
          : [],

      technicalContentBlocks:
        technicalBlocks,

      attachments:
        Array.isArray(product.attachments)
          ? product.attachments.map((attachment, index) => ({
              attachProductId:
                attachment.attachProductId ||
                attachment.attachProduct?.id ||
                "",
              name:
                attachment.attachProduct?.name ||
                attachment.productName ||
                "",
              model:
                attachment.attachProduct?.model ||
                attachment.model ||
                "",
              categoryName:
                attachment.attachProduct?.category?.name ||
                attachment.category?.name ||
                "",
              quantity:
                attachment.quantity ?? 1,
              includeTechnicalContent:
                attachment.includeTechnicalContent !== false,
              sortOrder:
                attachment.sortOrder ?? index,
            }))
          : [],
    });

    /*
      Do NOT clear the saved machine image.
      The backend stores uploaded machine images as
      Base64 data URLs, so the value can be used directly.
    */
    setMachineImage(null);

    if (product.machineImage) {
      setImagePreview(
        product.machineImage
      );
    } else {
      setImagePreview("");
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }, [isAttachProduct]);
  
  useEffect(() => {
    if (!isAttachProduct) return;
    if (action !== "edit" && action !== "duplicate") return;
    if (!productId) return;

    const routeProduct =
      action === "duplicate"
        ? location.state?.duplicateProduct
        : location.state?.attachProductForEdit;
    if (
      routeProduct &&
      String(routeProduct.id) === String(productId) &&
      routeProduct.productType === "ATTACH"
    ) {
      setLoading(false);
      setError("");
      handleEdit(routeProduct, action === "duplicate");
      setAttachProductLoadStatus("loaded");
      return;
    }

    let active = true;
    const loadAttachProduct = async () => {
      try {
        setLoading(true);
        setAttachProductLoadStatus("loading");
        setError("");

        const response = await fetch(`${PRODUCT_API}/${productId}`);
        const product = await response.json();
        if (!response.ok) {
          throw new Error(
            product?.message || "Failed to fetch Attach Product"
          );
        }
        if (product.productType !== "ATTACH") {
          throw new Error("The requested record is not an Attach Product.");
        }

        if (active) {
          handleEdit(product, action === "duplicate");
          setAttachProductLoadStatus("loaded");
        }
      } catch (loadError) {
        console.error("Fetch Attach Product error:", loadError);
        if (active) {
          setAttachProductLoadStatus("failed");
          setError(loadError.message || "Failed to fetch Attach Product.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadAttachProduct();
    return () => {
      active = false;
    };
  }, [
    action,
    handleEdit,
    isAttachProduct,
    location.state,
    productId,
  ]);

  useEffect(() => {
    if (isAttachProduct) return;

    const duplicateProduct = location.state?.duplicateProduct;
    const editProduct = location.state?.editProduct;

    if (duplicateProduct) {
      handleEdit(duplicateProduct, true);
    } else if (editProduct) {
      handleEdit(editProduct);
    }
  }, [handleEdit, isAttachProduct, location.state]);

  /* =========================================================
     DELETE PRODUCT
  ========================================================= */

  const handleDelete = async (id) => {
    const confirmed =
      window.confirm(
        "Are you sure you want to delete this product?"
      );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response =
        await fetch(
          `${PRODUCT_API}/${id}`,
          {
            method: "DELETE",
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to delete product"
        );
      }

      setSuccess(
        "Product deleted successfully."
      );

      await fetchProducts();
    } catch (error) {
      console.error(
        "Delete product error:",
        error
      );

      setError(
        error.message ||
          "Failed to delete product."
      );
    }
  };

  /* =========================================================
     PRICE FORMAT
  ========================================================= */

  const formatPrice = (price) => {
    return Number(
      price || 0
    ).toLocaleString("en-IN");
  };

  /* =========================================================
     CATEGORY NAME
  ========================================================= */

  const getCategoryName = (product) => {
    if (product.category?.name) {
      return product.category.name;
    }

    if (product.categoryId) {
      const category =
        categories.find(
          (item) =>
            item.id ===
            Number(
              product.categoryId
            )
        );

      return (
        category?.name ||
        "General"
      );
    }

    return "General";
    
  };

  
  /* =========================================================
     PRODUCT SEARCH FILTER
  ========================================================= */

  const filteredProducts =
    products.filter((product) => {
      const search =
        productSearch
          .trim()
          .toLowerCase();

      if (!search) {
        return true;
      }

      const productName =
        String(
          product.name || ""
        ).toLowerCase();

      const model =
        String(
          product.model || ""
        ).toLowerCase();

      const description =
        String(
          product.description || ""
        ).toLowerCase();

      const category =
        String(
          getCategoryName(product) ||
            ""
        ).toLowerCase();

      return (
        productName.includes(
          search
        ) ||
        model.includes(
          search
        ) ||
        description.includes(
          search
        ) ||
        category.includes(
          search
        )
      );
    });

  /* =========================================================
     RENDER TECHNICAL BLOCK CONTENT
  ========================================================= */

  const renderTechnicalBlockContent = (
    block,
    index
  ) => {
    const content =
      block.content || {};

    /* -------------------------------------------------------
       TEXT
    ------------------------------------------------------- */

    if (block.type === "text") {
      return (
        <div className="form-group full-width">
          <label>
            Content
          </label>

          <RichTextEditor
            value={
              content.html || ""
            }
            onChange={(html) =>
              updateTechnicalContentBlockContent(
                index,
                "html",
                html
              )
            }
            placeholder="Write technical content with bold, italic, headings, lists and alignment..."
          />
        </div>
      );
    }

    /* -------------------------------------------------------
       HEADING
    ------------------------------------------------------- */

    if (
      block.type === "heading"
    ) {
      return (
        <div className="form-group full-width">
          <label>
            Heading Content
          </label>

          <RichTextEditor
            value={
              content.html || ""
            }
            onChange={(html) =>
              updateTechnicalContentBlockContent(
                index,
                "html",
                html
              )
            }
            placeholder="Enter heading or formatted technical text..."
          />
        </div>
      );
    }

    /* -------------------------------------------------------
       SPECIFICATION
    ------------------------------------------------------- */

    if (
      block.type ===
      "specification"
    ) {
      return (
        <div className="form-group full-width">
          <label>
            Specification Content
          </label>

          <RichTextEditor
            value={
              content.html || ""
            }
            onChange={(html) =>
              updateTechnicalContentBlockContent(
                index,
                "html",
                html
              )
            }
            placeholder="Enter formatted specification content..."
          />
        </div>
      );
    }

    /* -------------------------------------------------------
       TABLE
    ------------------------------------------------------- */

    if (block.type === "table") {
      const rows =
        ensureTableRows(
          content.rows
        );

      const columnCount =
        rows[0]?.length || 2;

      return (
        <div className="technical-table-builder">
          <div className="technical-table-toolbar">
            <div className="technical-table-meta">
              <strong className="technical-table-heading">
                Table Builder
              </strong>

              <span>
                {rows.length} Rows ×{" "}
                {columnCount} Columns
              </span>
            </div>

            <div className="technical-table-actions">
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  addTableRow(
                    index
                  )
                }
              >
                + Add Row
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  addTableColumn(
                    index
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
                      key={
                        rowIndex
                      }
                    >
                      {row.map(
                        (
                          cell,
                          columnIndex
                        ) => (
                          <td
                            key={
                              columnIndex
                            }
                          >
                            <input
                              type="text"
                              value={
                                cell
                              }
                              onChange={(
                                e
                              ) =>
                                updateTableCell(
                                  index,
                                  rowIndex,
                                  columnIndex,
                                  e.target
                                    .value
                                )
                              }
                              placeholder={
                                rowIndex ===
                                0
                                  ? `Header ${columnIndex + 1}`
                                  : "Enter value"
                              }
                            />
                          </td>
                        )
                      )}

                      <td className="table-row-actions">
                        <button
                          type="button"
                          className="table-delete-btn"
                          disabled={
                            rows.length <=
                            1
                          }
                          onClick={() =>
                            removeTableRow(
                              index,
                              rowIndex
                            )
                          }
                          title="Delete row"
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>

              <tfoot>
                <tr>
                  {Array.from({
                    length:
                      columnCount,
                  }).map(
                    (
                      _,
                      columnIndex
                    ) => (
                      <td
                        key={
                          columnIndex
                        }
                        className="table-column-action"
                      >
                        <button
                          type="button"
                          className="table-delete-column-btn"
                          disabled={
                            columnCount <=
                            1
                          }
                          onClick={() =>
                            removeTableColumn(
                              index,
                              columnIndex
                            )
                          }
                          title="Delete column"
                        >
                          Remove Column
                        </button>
                      </td>
                    )
                  )}

                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="table-builder-help">
            First row ko table heading ke liye use
            kar sakte ho. Har cell directly editable hai.
          </div>
        </div>
      );
    }

    /* -------------------------------------------------------
       IMAGE
    ------------------------------------------------------- */

    if (block.type === "image") {
      return (
        <div className="technical-image-builder">
          <div className="technical-image-upload-area">
            <label
              htmlFor={`technical-image-${index}`}
              className="technical-image-upload"
            >
              <div className="technical-upload-icon">
                ↑
              </div>

              <div className="technical-image-upload-copy">
                <strong>
                  Upload Technical Image
                </strong>

                <span>
                  Click to browse from
                  your computer
                </span>

                <small>
                  JPG, PNG or WEBP • Max 5MB
                </small>
              </div>

              <input
                id={`technical-image-${index}`}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleTechnicalImageChange(
                    index,
                    e.target.files?.[0]
                  )
                }
              />
            </label>
          </div>

          {content.imageUrl && (
            <div className="technical-image-preview-card">
              <div className="technical-image-preview-header">
                <div>
                  <strong>
                    Image Preview
                  </strong>

                  {content.imageName && (
                    <span>
                      {content.imageName}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="delete-btn"
                  onClick={() =>
                    removeTechnicalImage(
                    )
                  }
                >
                  Remove
                </button>
              </div>

              <div className="technical-image-preview">
                <img
                  src={
                    content.imageUrl
                  }
                  alt={
                    content.title ||
                    "Technical content"
                  }
                />
              </div>
            </div>
          )}
        </div>
      );
    }

    return null;
  };

  /* =========================================================
     PAGE
  ========================================================= */

  const selectedCategory = categories.find(
    (category) =>
      String(category.id) ===
      String(
        isAttachProduct
          ? form.attachProductCategoryId
          : form.categoryId
      )
  );
  const categoryModels = !isAttachProduct && Array.isArray(selectedCategory?.models)
    ? selectedCategory.models.map((model) => String(model || "").trim()).filter(Boolean)
    : [];
  const hasUnlistedModel =
    Boolean(form.model) && !categoryModels.includes(form.model);

  return (
    <div className="product-page">

      {/* =====================================================
          HEADER
      ===================================================== */}

      <div className="product-header">

        <div>
          <h1>
            {isDuplicating
              ? `Duplicate ${isAttachProduct ? "Attach Product" : "Product"}`
              : editingId
                ? `Edit ${isAttachProduct ? "Attach Product" : "Product"}`
                : isAttachProduct
                  ? "Attach Product Master"
                  : "Products"}
          </h1>

          <p>
            {isAttachProduct
              ? "Create reusable attachments with the same image, pricing and technical-content tools as machine products."
              : "Manage machine categories, models, specifications and included items."}
          </p>
        </div>

        <div className="product-header-badge">
          {isDuplicating
            ? "Creating Duplicate"
            : editingId
              ? `Editing ${isAttachProduct ? "Attach Product" : "Product"}`
              : `${isAttachProduct ? "Attach Product" : "Product"} Form`}
        </div>

      </div>

      {/* =====================================================
          ALERTS
      ===================================================== */}

      {error && (
        <div className="product-alert product-alert-error">
          <span>!</span>
          {error}
        </div>
      )}

      {success && (
        <div className="product-alert product-alert-success">
          <span>✓</span>
          {success}
        </div>
      )}

      {loading && isAttachProduct && (
        <div className="product-alert">
          Loading Attach Product details...
        </div>
      )}

      {/* =====================================================
          PRODUCT FORM
      ===================================================== */}

      <form
        className="product-form-card"
        onSubmit={handleSubmit}
      >

        {/* =================================================
            BASIC DETAILS
        ================================================= */}

        <div className="form-section">

          <div className="section-title">

            <span className="section-number">
              01
            </span>

            <div>
              <h3>
                {isAttachProduct
                  ? "Attach Product Details"
                  : "Product / Machine Details"}
              </h3>

              <p>
                {isAttachProduct
                  ? "Attach Product category, model and basic information"
                  : "Category, model and basic product information"}
              </p>
            </div>

          </div>

          <div className="form-grid">

            {/* PRODUCT NAME */}

            <div className="form-group">

              <label>
                Product Name
                <span>*</span>
              </label>

              <input
                type="text"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="Please Fill Product Name "
              />

            </div>

            {/* CATEGORY */}

            <div className="form-group">

              <label>
                {isAttachProduct ? "Attach Product Category" : "Category"}
                {isAttachProduct && <span>*</span>}
              </label>

              <div className="category-select-row">

                <select
                  name="categoryId"
                  value={
                    isAttachProduct
                      ? form.attachProductCategoryId
                      : form.categoryId
                  }
                  onChange={
                    handleCategoryChange
                  }
                  required={isAttachProduct}
                >

                  <option value="">
                    Select Category
                  </option>

                  {categories.map(
                    (category) => (
                      <option
                        key={
                          category.id
                        }
                        value={
                          category.id
                        }
                      >
                        {category.name}
                        {isAttachProduct && category.modelNumber
                          ? ` — ${category.modelNumber}`
                          : ""}
                      </option>
                    )
                  )}

                </select>


              </div>

              {categoryLoading && (
                <small>
                  Loading categories...
                </small>
              )}

            </div>

            {/* MODEL */}

            <div className="form-group">

              <label>
                {isAttachProduct ? "Attach Product Model Number" : "Model Number"}
              </label>

              {!isAttachProduct && categoryModels.length > 0 ? (
                <select
                  className="model-select"
                  name="model"
                  value={form.model}
                  onChange={handleChange}
                >
                  <option value="">Select Model Number</option>
                  {categoryModels.map((model, index) => (
                    <option key={`${model}-${index}`} value={model}>
                      {model}
                    </option>
                  ))}
                  {hasUnlistedModel && (
                    <option value={form.model}>
                      {form.model} (not in category models)
                    </option>
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  name="model"
                  value={form.model}
                  onChange={handleChange}
                  placeholder={
                    isAttachProduct
                      ? "Enter Attach Product model number"
                      : "Please Fill Model Number "
                  }
                />
              )}

            </div>

            {/* UNIT */}

            <div className="form-group">

              <label>
                Unit
              </label>

              <input
                type="text"
                name="unit"
                value={form.unit}
                onChange={handleChange}
                placeholder="Nos"
              />

            </div>

            {/* PRICE */}

            <div className="form-group">

              <label>
                Price
                {!isAttachProduct && <span>*</span>}
              </label>

              <div className="price-input">

                <span>₹</span>

                <input
                  type="number"
                  name="price"
                  value={form.price}
                  onChange={handleChange}
                  placeholder="550000"
                  min="0"
                  step="0.01"
                  required={!isAttachProduct}
                />

              </div>

            </div>

          </div>

          {/* DESCRIPTION */}

          <div className="form-group full-width">

            <label>
              Description
            </label>

            <textarea
              name="description"
              value={
                form.description
              }
              onChange={handleChange}
              rows="4"
              placeholder="Enter machine description..."
            />

          </div>

        </div>

        {/* =================================================
            MACHINE SPECIFICATIONS
        ================================================= */}

        {!isAttachProduct && (
          <>
            <div className="form-section">

          <div className="section-title">

            <span className="section-number">
              02
            </span>

            <div>
              <h3>
                Machine Specifications
              </h3>

              <p>
                Fixed specifications
                for this model
              </p>
            </div>

          </div>

          <div className="spec-grid">

            <div className="spec-field">

              <label>
                Effective Width
              </label>

              <input
                type="text"
                name="effectiveWidth"
                value={
                  form.effectiveWidth
                }
                onChange={handleChange}
                placeholder="1500 mm"
              />

            </div>

            <div className="spec-field">

              <label>
                Effective Length
              </label>

              <input
                type="text"
                name="effectiveLength"
                value={
                  form.effectiveLength
                }
                onChange={handleChange}
                placeholder="3000 mm"
              />

            </div>

            <div className="spec-field">

              <label>
                Full Width
              </label>

              <input
                type="text"
                name="fullWidth"
                value={
                  form.fullWidth
                }
                onChange={handleChange}
                placeholder="1500 mm"
              />

            </div>

            <div className="spec-field">

              <label>
                Source Power
              </label>

              <input
                type="text"
                name="sourcePower"
                value={
                  form.sourcePower
                }
                onChange={handleChange}
                placeholder="3 KW"
              />

            </div>

            <div className="spec-field">

              <label>
                Full Length
              </label>

              <input
                type="text"
                name="fullLength"
                value={
                  form.fullLength
                }
                onChange={handleChange}
                placeholder="3000 mm"
              />

            </div>

          </div>

            </div>

        {/* =================================================
            INCLUDED ITEMS
        ================================================= */}

            <div className="form-section">

          <div className="section-title">

            <span className="section-number">
              03
            </span>

            <div>
              <h3>
                Included Items
              </h3>

              <p>
                Machine ke saath kya-kya
                provide karoge
              </p>
            </div>

          </div>

          <div className="included-items-box">

            <div className="included-items-header">

              <div>
                <strong>
                  Included Components
                </strong>

                <p>
                  Included / Optional /
                  Extra items
                </p>
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={
                  addIncludedItem
                }
              >
                + Add Item
              </button>

            </div>

            {form.includedItems
              .length === 0 ? (
              <div className="included-empty">

                <div>
                  No included items
                  added yet.
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={
                    addIncludedItem
                  }
                >
                  + Add First Item
                </button>

              </div>
            ) : (
              <div className="included-items-list">

                {form.includedItems.map(
                  (item, index) => (
                    <div
                      className="included-item-row"
                      key={index}
                    >

                      <div className="item-number">
                        {String(
                          index + 1
                        ).padStart(
                          2,
                          "0"
                        )}
                      </div>

                      <div className="item-fields">

                        <div className="form-grid">

                          <div className="form-group">

                            <label>
                              Item Name
                              <span>*</span>
                            </label>

                            <input
                              type="text"
                              value={
                                item.name
                              }
                              onChange={(e) =>
                                updateIncludedItem(
                                  index,
                                  "name",
                                  e.target
                                    .value
                                )
                              }
                              placeholder="Auto Focus Cutting Head"
                            />

                          </div>

                          <div className="form-group">

                            <label>
                              Status
                            </label>

                            <select
                              value={
                                item.status ||
                                "Included"
                              }
                              onChange={(e) =>
                                updateIncludedItem(
                                  index,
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

                          <div className="form-group">

                            <label>
                              Quantity
                            </label>

                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={
                                item.quantity
                              }
                              onChange={(e) =>
                                updateIncludedItem(
                                  index,
                                  "quantity",
                                  e.target
                                    .value
                                )
                              }
                              placeholder="1"
                            />

                          </div>

                          <div className="form-group">

                            <label>
                              Unit
                            </label>

                            <input
                              type="text"
                              value={
                                item.unit
                              }
                              onChange={(e) =>
                                updateIncludedItem(
                                  index,
                                  "unit",
                                  e.target
                                    .value
                                )
                              }
                              placeholder="Nos"
                            />

                          </div>

                          <div className="form-group">

                            <label>
                              Item Price
                            </label>

                            <div className="price-input">

                              <span>
                                ₹
                              </span>

                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={
                                  item.price
                                }
                                onChange={(e) =>
                                  updateIncludedItem(
                                    index,
                                    "price",
                                    e.target
                                      .value
                                  )
                                }
                                placeholder="Optional"
                              />

                            </div>

                          </div>

                        </div>

                        <div className="form-group full-width">

                          <label>
                            Item Description
                          </label>

                          <textarea
                            rows="2"
                            value={
                              item.description
                            }
                            onChange={(e) =>
                              updateIncludedItem(
                                index,
                                "description",
                                e.target
                                  .value
                              )
                            }
                            placeholder="Enter item description..."
                          />

                        </div>

                      </div>

                      <button
                        type="button"
                        className="delete-btn"
                        onClick={() =>
                          removeIncludedItem(
                            index
                          )
                        }
                      >
                        Remove
                      </button>

                    </div>
                  )
                )}

              </div>
            )}

          </div>

            </div>
          </>
        )}

        {/* =================================================
            TECHNICAL CONTENT BUILDER
        ================================================= */}

        <div className="form-section">

          <div className="section-title">

            <span className="section-number">
              04
            </span>

            <div>
              <h3>
                Technical Content
              </h3>

              <p>
                Build the technical section
                for quotation
              </p>
            </div>

          </div>

          <div className="included-items-box">

            <div className="included-items-header">

              <div>
                <strong>
                  Technical Content Blocks
                </strong>

                <p>
                  Add formatted text,
                  tables and images
                </p>
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={
                  addTechnicalContentBlock
                }
              >
                + Add Block
              </button>

            </div>

            {form.technicalContentBlocks
              .length === 0 ? (

              <div className="included-empty">

                <div>
                  No technical content
                  blocks added yet.
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  onClick={
                    addTechnicalContentBlock
                  }
                >
                  + Add First Block
                </button>

              </div>

            ) : (

              <div className="included-items-list">

                {form.technicalContentBlocks.map(
                  (block, index) => (

                    <div
                      className="included-item-row technical-content-row"
                      key={index}
                    >

                      <div className="item-number">
                        {String(
                          index + 1
                        ).padStart(
                          2,
                          "0"
                        )}
                      </div>

                      <div className="item-fields">

                        {/* BLOCK HEADER */}

                        <div className="technical-block-header">

                          <div className="technical-block-header-copy">
                            <strong className="technical-block-heading">
                              Technical Block{" "}
                              {index + 1}
                            </strong>

                            <span className="technical-block-pill">
                              {block.type}
                            </span>
                          </div>

                        </div>

                        {/* TYPE + TITLE */}

                        <div className="form-grid">

                          <div className="form-group technical-block-field">

                            <label>
                              Block Type
                            </label>

                            <select
                              value={
                                block.type ||
                                "text"
                              }
                              onChange={(e) =>
                                updateTechnicalContentBlock(
                                  index,
                                  "type",
                                  e.target.value
                                )
                              }
                            >

                              <option value="text">
                                Text
                              </option>

                              <option value="heading">
                                Heading
                              </option>

                              <option value="specification">
                                Specification
                              </option>

                              <option value="table">
                                Table
                              </option>

                              <option value="image">
                                Image
                              </option>

                            </select>

                          </div>

                          <div className="form-group technical-block-field">

                            <label>
                              Title
                            </label>

                            <input
                              type="text"
                              value={
                                block.content
                                  ?.title ||
                                ""
                              }
                              onChange={(e) =>
                                updateTechnicalContentBlockContent(
                                  index,
                                  "title",
                                  e.target
                                    .value
                                )
                              }
                              placeholder="Technical Specifications"
                            />

                          </div>

                        </div>

                        {/* TYPE-SPECIFIC EDITOR */}

                        {renderTechnicalBlockContent(
                          block,
                          index
                        )}

                        {/* BLOCK CONTROLS */}

                        <div
                          className="technical-content-move-actions"
                        >

                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={
                              index === 0
                            }
                            onClick={() =>
                              moveTechnicalContentBlock(
                                index,
                                "up"
                              )
                            }
                          >
                            ↑ Move Up
                          </button>

                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={
                              index ===
                              form
                                .technicalContentBlocks
                                .length -
                                1
                            }
                            onClick={() =>
                              moveTechnicalContentBlock(
                                index,
                                "down"
                              )
                            }
                          >
                            ↓ Move Down
                          </button>

                        </div>

                      </div>

                      <button
                        type="button"
                        className="delete-btn"
                        onClick={() =>
                          removeTechnicalContentBlock(
                            index
                          )
                        }
                      >
                        Remove
                      </button>

                    </div>

                  )
                )}

                <div className="add-block-bottom-wrap" style={{ marginTop: '16px', display: 'flex', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={addTechnicalContentBlock}
                  >
                    + Add Block
                  </button>
                </div>

              </div>

            )}

          </div>

        </div>

        {!isAttachProduct && (
          <div className="form-section">
            <div className="section-title">
              <span className="section-number">04</span>
              <div>
                <h3>Attach Products</h3>
                <p>Link reusable attachment masters without copying or changing their data</p>
              </div>
            </div>

            <AttachProductSelector
              products={products.filter((product) => product.productType === "ATTACH")}
              categories={products
                .filter((product) => product.productType === "ATTACH")
                .map((product) => product.attachProductCategory || product.category)
                .filter(Boolean)}
              onAttach={(product) => {
                setForm((current) => {
                  if (
                    current.attachments.some(
                      (attachment) =>
                        String(attachment.attachProductId) === String(product.id)
                    )
                  ) {
                    return current;
                  }
                  return {
                    ...current,
                    attachments: [
                      ...current.attachments,
                      {
                        attachProductId: product.id,
                        name: product.name,
                        model: product.model,
                        categoryName:
                          typeof product.category === "string"
                            ? product.category
                            : product.category?.name || "",
                        quantity: 1,
                        includeTechnicalContent: true,
                      },
                    ],
                  };
                });
              }}
            />

            <div className="product-master-attachments">
              {form.attachments.map((attachment, index) => (
                <div className="product-master-attachment" key={attachment.attachProductId}>
                  <div>
                    <strong>{attachment.name}</strong>
                    <span>
                      {attachment.categoryName || "Uncategorized"} ·{" "}
                      {attachment.model || "No model"} · Order {index + 1}
                    </span>
                  </div>
                  <label>
                    Quantity
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={attachment.quantity}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          attachments: current.attachments.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, quantity: event.target.value }
                              : item
                          ),
                        }))
                      }
                    />
                  </label>
                  <label className="product-master-include">
                    <input
                      type="checkbox"
                      checked={attachment.includeTechnicalContent !== false}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          attachments: current.attachments.map((item, itemIndex) =>
                            itemIndex === index
                              ? { ...item, includeTechnicalContent: event.target.checked }
                              : item
                          ),
                        }))
                      }
                    />
                    Include technical content
                  </label>
                  <div className="product-master-attachment-actions">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() =>
                        setForm((current) => {
                          const ordered = [...current.attachments];
                          [ordered[index - 1], ordered[index]] = [
                            ordered[index],
                            ordered[index - 1],
                          ];
                          return { ...current, attachments: ordered };
                        })
                      }
                    >
                      Move up
                    </button>
                    <button
                      type="button"
                      disabled={index === form.attachments.length - 1}
                      onClick={() =>
                        setForm((current) => {
                          const ordered = [...current.attachments];
                          [ordered[index + 1], ordered[index]] = [
                            ordered[index],
                            ordered[index + 1],
                          ];
                          return { ...current, attachments: ordered };
                        })
                      }
                    >
                      Move down
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          attachments: current.attachments.filter(
                            (item) => item.attachProductId !== attachment.attachProductId
                          ),
                        }))
                      }
                    >
                      Detach
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =================================================
            MACHINE IMAGE
        ================================================= */}

        <div className="form-section">

          <div className="section-title">

            <span className="section-number">
              05
            </span>

            <div>
              <h3>
                Machine Image
              </h3>

              <p>
                Upload machine image
              </p>
            </div>

          </div>

          <div className="upload-layout">

            <label
              htmlFor="machineImage"
              className="upload-box"
            >

              <div className="upload-icon">
                ↑
              </div>

              <div className="upload-title">
                Upload Machine Image
              </div>

              <div className="upload-subtitle">
                Click to browse from
                your computer
              </div>

              <div className="upload-format">
                JPG, PNG or WEBP •
                Max 5MB
              </div>

              <input
                id="machineImage"
                type="file"
                accept="image/*"
                onChange={
                  handleImageChange
                }
              />

            </label>

            {imagePreview && (
              <div className="image-preview-card">

                <div className="preview-header">

                  <span>
                    Image Preview
                  </span>

                  <span className="preview-status">
                    Ready
                  </span>

                </div>

                <div className="preview-image-wrap">

                  <img
                    src={imagePreview}
                    alt="Machine preview"
                  />

                </div>

              </div>
            )}

          </div>

        </div>

        {/* =================================================
            ACTIONS
        ================================================= */}

        <div className="form-actions">

          <button
            type="submit"
            disabled={
              saving ||
              (isAttachProduct &&
                (action === "edit" || action === "duplicate") &&
                attachProductLoadStatus !== "loaded")
            }
            className="btn-primary"
          >

            {saving ? (
              <>
                <span className="spinner" />
                Saving...
              </>
            ) : (
              <>
                {isDuplicating
                  ? "+ Save as New Product"
                  : editingId
                    ? "✓ Update Product"
                    : "+ Save Product"}
              </>
            )}

          </button>

          {(editingId || isDuplicating || isAttachProduct) && (
            <button
              type="button"
              onClick={() =>
                isAttachProduct
                  ? navigate("/attach-products")
                  : resetForm()
              }
              className="btn-secondary"
            >
              Cancel
            </button>
          )}

        </div>

      </form>

    </div>
  );
}

export default Product;