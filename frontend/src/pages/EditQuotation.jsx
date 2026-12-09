import { useEffect, useMemo, useRef, useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
} from "react-router-dom";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";
import QuotationAttachments from "../components/QuotationAttachments.jsx";
import { createQuotationAttachmentSnapshot } from "../utils/quotationAttachments.js";

import "./EditQuotation.css";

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

// =====================================================
// SNAPSHOT HELPERS
// =====================================================

const parseSnapshot = (value) => {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return [];
  }

  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);

      return Array.isArray(parsed)
        ? parsed
        : [];
    } catch {
      return [];
    }
  }

  return [];
};

const normalizeSpecifications = (specifications) => {
  return parseSnapshot(specifications).map(
    (spec) => {
      const label =
        spec.label ||
        spec.name ||
        "";
      const normalizedLabel = label.trim().toLowerCase();
      return {
        id: spec.id || createId(),
        label:
          normalizedLabel === "plate thickness"
            ? "Full Width"
            : normalizedLabel === "melting point"
              ? "Full Length"
              : label,
        value: spec.value || "",
      };
    }
  );
};

const normalizeIncludedItems = (
  includedItems
) => {
  return parseSnapshot(includedItems).map(
    (item, index) => ({
      id:
        item.id ||
        createId(),

      itemNumber:
        item.itemNumber ||
        index + 1,

      name:
        item.name ||
        "",

      description:
        item.description ||
        "",

      quantity:
        item.quantity ?? 1,

      unit:
        item.unit ||
        "Nos",

      price:
        Number(item.price || 0),

      status:
        item.status ||
        "Included",
    })
  );
};

const createEstimateTechnicalBlock = (type = "text", sortOrder = 0) => ({
  id: createId(),
  type,
  sortOrder,
  content: {
    title: "",
    html: "",
    text: "",
    rows: type === "table" ? [["", ""], ["", ""]] : [],
    imageUrl: "",
    imageName: "",
  },
});

const normalizeEstimateTechnicalBlockType = (type) => {
  const normalized = String(type || "").trim().toLowerCase();
  if (normalized === "rich_paragraph" || normalized === "bullet_list" || normalized === "mixed") return "text";
  if (normalized === "image_machine_part") return "image";
  return ["text", "heading", "specification", "table", "image"].includes(normalized)
    ? normalized
    : "text";
};

function EstimateRichTextEditor({ value, onChange }) {
  const editorRef = useRef(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && document.activeElement !== editor && editor.innerHTML !== (value || "")) {
      editor.innerHTML = value || "";
    }
  }, [value]);

  const runCommand = (command, commandValue = null) => {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    onChange(editorRef.current?.innerHTML || "");
  };

  return (
    <div className="estimate-rich-editor">
      <div className="estimate-rich-toolbar">
        <select
          defaultValue=""
          onChange={(event) => {
            if (event.target.value) runCommand("formatBlock", event.target.value);
            event.target.value = "";
          }}
          title="Paragraph style"
        >
          <option value="" disabled>Style</option>
          <option value="p">Paragraph</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
        </select>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("bold")}><b>B</b></button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("italic")}><i>I</i></button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("underline")}><u>U</u></button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertUnorderedList")}>• List</button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertOrderedList")}>1. List</button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("justifyLeft")}>Left</button>
        <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("justifyCenter")}>Center</button>
      </div>
      <div
        ref={editorRef}
        className="estimate-rich-editor-area"
        contentEditable
        suppressContentEditableWarning
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
      />
    </div>
  );
}

const normalizeAdditionalItem = (
  item
) => ({
  id:
    item.id ||
    createId(),

  additionalItemId:
    item.additionalItemId ||
    "",

  name:
    item.name ||
    "",

  description:
    item.description ||
    "",

  quantity:
    item.quantity ?? 1,

  unit:
    item.unit ||
    "Nos",

  unitPrice:
    Number(item.unitPrice || 0),

  amount:
    Number(item.amount || 0),
});

const normalizeQuotationAttachment = (attachment) => ({
  ...attachment,
  clientId: createId(),
  sourceProductId: attachment.sourceProductId ?? null,
  specifications: parseSnapshot(attachment.specifications),
  includedItems: parseSnapshot(attachment.includedItems),
  technicalContentBlocks: parseSnapshot(
    attachment.technicalContentBlocks
  ).map((block, blockIndex) => ({
    ...block,
    content:
      typeof block.content === "string"
        ? (() => {
            try {
              return JSON.parse(block.content);
            } catch {
              return { text: block.content };
            }
          })()
        : block.content,
    sortOrder: block.sortOrder ?? blockIndex,
  })),
  quantity: attachment.quantity ?? 1,
  unitPrice: attachment.unitPrice ?? "",
  includeTechnicalContent: attachment.includeTechnicalContent !== false,
  chargeSeparately: attachment.chargeSeparately === true,
});

// =====================================================
// COMPONENT
// =====================================================

function EditQuotation() {
  const { id } = useParams();
  const navigate = useNavigate();

  // ===================================================
  // LOADING / ERROR
  // ===================================================

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState("");

  // ===================================================
  // QUOTATION DETAILS
  // ===================================================

  const [quotationNumber, setQuotationNumber] =
    useState("");

  const [quotationHeading, setQuotationHeading] =
    useState("ESTIMATE");

  const [quotationDate, setQuotationDate] =
    useState("");

  const [validUntil, setValidUntil] =
    useState("");

  // ===================================================
  // CUSTOMER DETAILS
  // ===================================================

  const [customerName, setCustomerName] =
    useState("");

  const [company, setCompany] =
    useState("");

  const [phone, setPhone] =
    useState("");

  const [email, setEmail] =
    useState("");

  const [gstin, setGstin] =
    useState("");

  const [address, setAddress] =
    useState("");

  // ===================================================
  // PRODUCTS
  // ===================================================

  const [products, setProducts] =
    useState([]);

  const [productDetails, setProductDetails] =
    useState({});

  const [productsLoading, setProductsLoading] =
    useState(true);

  const [productsError, setProductsError] =
    useState("");

  // ===================================================
  // ITEMS
  // ===================================================

  const [items, setItems] =
    useState([]);

  const [refreshModalItemId, setRefreshModalItemId] =
    useState(null);

  const [refreshingItem, setRefreshingItem] =
    useState(false);

  // ===================================================
  // ADDITIONAL ITEMS
  // ===================================================

  const [additionalItems, setAdditionalItems] =
    useState([]);

  // ===================================================
  // SUMMARY
  // ===================================================

  const [discount, setDiscount] =
    useState("");

  const [gst, setGst] =
    useState("");

  // ===================================================
  // ADDITIONAL DETAILS
  // ===================================================

  const [amountInWords, setAmountInWords] =
    useState("");

  const [salespersonName, setSalespersonName] =
    useState(DEFAULT_SALESPERSON_NAME);

  const [salespersonId, setSalespersonId] = useState("");

  const [salespeople, setSalespeople] = useState([]);

  const [salespersonMobile, setSalespersonMobile] =
    useState(DEFAULT_SALESPERSON_MOBILE);

  const [timeOfShipment, setTimeOfShipment] =
    useState(DEFAULT_TIME_OF_SHIPMENT);

  const [termsOfPayment, setTermsOfPayment] =
    useState(DEFAULT_TERMS_OF_PAYMENT);

  const [terms, setTerms] =
    useState("");

  const [notes, setNotes] =
    useState("");

  // ===================================================
  // FETCH PRODUCTS
  // ===================================================

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setProductsLoading(true);
        setProductsError("");

        const response = await fetch(
          `${API_BASE}/products/list`
        );

        const data =
          await response.json();

        if (!response.ok) {
          throw new Error(
            data.message ||
              "Failed to fetch products"
          );
        }

        const productList =
          Array.isArray(data)
            ? data
            : Array.isArray(data.products)
            ? data.products
            : Array.isArray(data.data)
            ? data.data
            : [];

        setProducts(productList);
      } catch (error) {
        console.error(
          "Products fetch error:",
          error
        );

        setProductsError(
          "Unable to load products."
        );
      } finally {
        setProductsLoading(false);
      }
    };

    fetchProducts();
  }, []);

  // ===================================================
  // CATEGORIES
  // ===================================================

  const categories = useMemo(() => {
    const categoryMap =
      new Map();

    products.forEach((product) => {
      if (product.productType === "ATTACH") return;
      let category = "";

      if (
        typeof product.category ===
        "string"
      ) {
        category =
          product.category;
      } else {
        category =
          product.category?.name ||
          "";
      }

      if (category) {
        categoryMap.set(
          category,
          category
        );
      }
    });

    return Array.from(
      categoryMap.values()
    ).sort();
  }, [products]);

  // ===================================================
  // FIND PRODUCT
  // ===================================================

  const findProduct = (
    productId
  ) => {
    const cachedProduct = productDetails[String(productId)];
    if (cachedProduct) return cachedProduct;

    return products.find(
      (product) =>
        String(product.id) ===
        String(productId)
    );
  };

  const fetchProductDetails = async (productId) => {
    const cachedProduct = productDetails[String(productId)];
    if (cachedProduct) return cachedProduct;

    const response = await fetch(
      `${API_BASE}/products/${productId}`
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.message || "Failed to fetch product details"
      );
    }

    const product = data.product || data;
    if (Number(product?.id) !== Number(productId)) {
      throw new Error("Product details were not returned");
    }

    setProductDetails((current) => ({
      ...current,
      [String(productId)]: product,
    }));
    return product;
  };

  // ===================================================
  // CATEGORY NAME
  // ===================================================

  const getCategoryName = (
    product
  ) => {
    if (!product) {
      return "";
    }

    if (
      typeof product.category ===
      "string"
    ) {
      return product.category;
    }

    return (
      product.category?.name ||
      ""
    );
  };

  useEffect(() => {
    fetch(`${API_BASE}/sales-team`)
      .then((response) => response.ok ? response.json() : [])
      .then((data) => setSalespeople(Array.isArray(data) ? data : []))
      .catch((fetchError) => console.error("Sales team fetch error:", fetchError));
  }, []);

  // ===================================================
  // FETCH QUOTATION
  // ===================================================

  useEffect(() => {
    const fetchQuotation = async () => {
      try {
        setLoading(true);
        setError("");

        const response =
          await fetch(
            `${API_BASE}/quotations/${id}`
          );

        const data =
          await response.json();

        if (!response.ok) {
          throw new Error(
            data.message ||
              "Failed to fetch quotation"
          );
        }

        if (!data.canEdit) {
          throw new Error("You are not permitted to edit this estimate.");
        }

        // =============================================
        // QUOTATION DETAILS
        // =============================================

        setQuotationNumber(
          data.quotationNumber ||
            ""
        );

        setQuotationHeading(
          data.quotationHeading ||
            "ESTIMATE"
        );

        setQuotationDate(
          data.date
            ? data.date.substring(
                0,
                10
              )
            : ""
        );

        setValidUntil(
          data.validUntil
            ? data.validUntil.substring(
                0,
                10
              )
            : ""
        );

        // =============================================
        // CUSTOMER
        // =============================================

        setCustomerName(
          data.customer?.name ||
            ""
        );

        setCompany(
          data.customer?.company ||
            ""
        );

        setPhone(
          data.customer?.phone ||
            ""
        );

        setEmail(
          data.customer?.email ||
            ""
        );

        setGstin(
          data.customer?.gstin ||
            ""
        );

        setAddress(
          data.customer?.address ||
            ""
        );

        // =============================================
        // MAIN ITEMS
        // =============================================

        const quotationItems =
          (data.items || []).map(
            (item) => {
              const product =
                item.product ||
                findProduct(
                  item.productId
                );

              const specifications =
                normalizeSpecifications(
                  item.specifications
                );

              const includedItems =
                normalizeIncludedItems(
                  item.includedItems
                );

              return {
                id:
                  createId(),

                quotationItemId:
                  item.id || null,

                category:
                  getCategoryName(
                    product
                  ),

                product:
                  item.productName ||
                  "",

                productId:
                  item.productId ||
                  "",

                model:
                  item.model ||
                  "",

                machineImage:
                  item.machineImage ||
                  "",

                description:
                  item.description ||
                  "",

                quantity:
                  item.quantity ??
                  1,

                unitPrice:
                  item.unitPrice ??
                  "",

                specifications,

                includedItems,

                technicalContentBlocks:
                  Array.isArray(
                    item.technicalContentBlocks
                  )
                    ? item.technicalContentBlocks.map(
                        (block) => ({
                          ...block,
                      type: normalizeEstimateTechnicalBlockType(block.type),
                          content:
                            typeof block.content === "string"
                              ? (() => {
                                  try {
                                    return JSON.parse(block.content);
                                  } catch {
                                    return block.content;
                                  }
                                })()
                              : block.content,
                        })
                      )
                    : [],

                attachments: Array.isArray(item.attachments)
                  ? item.attachments.map(normalizeQuotationAttachment)
                  : [],

                customizeOpen:
                  false,

                descriptionManuallyEdited:
                  true,
              };
            }
          );

        setItems(
          quotationItems.length > 0
            ? quotationItems
            : [
                {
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
                  attachments: [],
                  customizeOpen: false,
                  descriptionManuallyEdited: false,
                },
              ]
        );

        // =============================================
        // ADDITIONAL ITEMS
        // =============================================

        setAdditionalItems(
          Array.isArray(
            data.additionalItems
          )
            ? data.additionalItems
                .filter((item) => !item.isAttachment)
                .map(
                normalizeAdditionalItem
              )
            : []
        );

        // =============================================
        // SUMMARY
        // =============================================

        setDiscount(
          data.discount ??
            ""
        );

        /*
          IMPORTANT:
          Backend stores GST amount in quotation.
          For editing, we calculate the GST
          percentage from saved grand total/
          subtotal/discount where possible.

          If your quotation was created with
          CreateQuotation, `gst` is the GST amount.
        */

        const savedSubtotal =
          Number(
            data.subtotal || 0
          );

        const savedDiscount =
          Number(
            data.discount || 0
          );

        const savedGstAmount =
          Number(
            data.gst || 0
          );

        const savedTaxable =
          Math.max(
            savedSubtotal -
              savedDiscount,
            0
          );

        if (
          savedTaxable > 0 &&
          savedGstAmount >= 0
        ) {
          const calculatedRate =
            (savedGstAmount /
              savedTaxable) *
            100;

          setGst(
            Number.isFinite(
              calculatedRate
            )
              ? String(
                  Number(
                    calculatedRate.toFixed(
                      2
                    )
                  )
                )
              : ""
          );
        } else {
          setGst("");
        }

        // =============================================
        // ADDITIONAL DETAILS
        // =============================================

        setAmountInWords(
          data.amountInWords ||
            ""
        );

        setSalespersonName(
          data.salespersonName ?? DEFAULT_SALESPERSON_NAME
        );

        setSalespersonId(data.salespersonId ?? "");

        setSalespersonMobile(
          data.salespersonMobile ?? DEFAULT_SALESPERSON_MOBILE
        );

        setTimeOfShipment(
          data.timeOfShipment ?? DEFAULT_TIME_OF_SHIPMENT
        );

        setTermsOfPayment(
          data.termsOfPayment ?? DEFAULT_TERMS_OF_PAYMENT
        );

        setTerms(
          data.terms ||
            ""
        );

        setNotes(
          data.notes ||
            ""
        );
      } catch (error) {
        console.error(
          "Quotation fetch error:",
          error
        );

        setError(
          error.message ||
            "Unable to load quotation."
        );
      } finally {
        setLoading(false);
      }
    };

    if (id) {
      fetchQuotation();
    }
  }, [id]);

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
            item.id === itemId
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

  const handleCategoryChange = (
    itemId,
    category
  ) => {
    setItems(
      (currentItems) =>
        currentItems.map(
          (item) => {
            if (
              item.id !== itemId
            ) {
              return item;
            }

            return {
              ...item,

              category,

              product: "",

              productId: "",

              model: "",

              machineImage: "",

              description: "",

              specifications: [],

              includedItems: [],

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
  // PRODUCT CHANGE
  // ===================================================

  const handleProductChange = async (
    itemId,
    productId
  ) => {
    if (!productId) return;

    try {
      const selectedProduct =
        await fetchProductDetails(productId);

      if (!selectedProduct) return;

      const specifications =
        getProductSpecifications(
          selectedProduct
        );

      const includedItems =
        getProductIncludedItems(
          selectedProduct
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

      const description =
        generateDescription(
          selectedProduct,
          specifications,
          includedItems
        );

      setItems(
        (currentItems) =>
          currentItems.map(
            (item) => {
              if (
                item.id !== itemId
              ) {
                return item;
              }

              return {
                ...item,

                category:
                  getCategoryName(
                    selectedProduct
                  ),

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
                  item.quantity || 1,

                unitPrice:
                  selectedProduct.price ??
                  "",

                specifications,

                includedItems,

                attachments,

                customizeOpen:
                  false,

                descriptionManuallyEdited:
                  false,
              };
            }
          )
      );
    } catch (error) {
      console.error("Product details fetch error:", error);
      setProductsError("Unable to load selected product details.");
    }
  };

  const attachProductToQuotationItem = async (itemId, product) => {
    try {
      const fullProduct = await fetchProductDetails(product.id);
      setItems((currentItems) =>
        currentItems.map((item) => {
          if (item.id !== itemId) return item;
          const attachments = item.attachments || [];
          if (
            attachments.some(
              (attachment) =>
                Number(attachment.sourceProductId) === Number(fullProduct.id)
            )
          ) {
            return item;
          }
          return {
            ...item,
            attachments: [
              ...attachments,
              createQuotationAttachmentSnapshot(
                fullProduct,
                {},
                attachments.length
              ),
            ],
          };
        })
      );
    } catch (error) {
      console.error("Attach product details fetch error:", error);
      setProductsError("Unable to load selected attachment details.");
    }
  };

  // ===================================================
  // PRODUCT SPECIFICATIONS
  // ===================================================

  const getProductSpecifications = (
    product
  ) => {
    if (!product) {
      return [];
    }

    const specifications = [];

    if (
      product.effectiveWidth
    ) {
      specifications.push({
        id: createId(),
        label:
          "Effective Width",
        value:
          product.effectiveWidth,
      });
    }

    if (
      product.effectiveLength
    ) {
      specifications.push({
        id: createId(),
        label:
          "Effective Length",
        value:
          product.effectiveLength,
      });
    }

    if (
      product.fullWidth
    ) {
      specifications.push({
        id: createId(),
        label:
          "Full Width",
        value:
          product.fullWidth,
      });
    }

    if (
      product.sourcePower
    ) {
      specifications.push({
        id: createId(),
        label:
          "Source Power",
        value:
          product.sourcePower,
      });
    }

    if (
      product.fullLength
    ) {
      specifications.push({
        id: createId(),
        label:
          "Full Length",
        value:
          product.fullLength,
      });
    }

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

          const exists =
            specifications.some(
              (existing) =>
                existing.label
                  ?.toLowerCase() ===
                (
                  spec.label ||
                  spec.name ||
                  ""
                ).toLowerCase()
            );

          if (!exists) {
            specifications.push({
              id: createId(),
              label:
                spec.label ||
                spec.name ||
                "",
              value:
                spec.value ||
                "",
            });
          }
        }
      );
    }

    return specifications;
  };

  // ===================================================
  // PRODUCT INCLUDED ITEMS
  // ===================================================

  const getProductIncludedItems = (
    product
  ) => {
    if (
      !product ||
      !Array.isArray(
        product.includedItems
      )
    ) {
      return [];
    }

    return product.includedItems.map(
      (item) => ({
        id: createId(),

        itemNumber:
          item.itemNumber ||
          "",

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

  // ===================================================
  // DESCRIPTION GENERATOR
  // ===================================================

  const generateDescription = (
    product,
    specifications,
    includedItems
  ) => {
    if (!product) {
      return "";
    }

    let description = "";

    if (product.description) {
      description +=
        product.description;
    }

    if (
      specifications.length > 0
    ) {
      description += description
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
            description +=
              `\n${spec.label}: ${spec.value}`;
          }
        }
      );
    }

    if (
      includedItems.length > 0
    ) {
      description +=
        "\n\nINCLUDED WITH MACHINE";

      includedItems.forEach(
        (item, index) => {
          const number =
            item.itemNumber ||
            index + 1;

          const quantity =
            item.quantity || 1;

          const unit =
            item.unit || "Nos";

          const status =
            item.status ||
            "Included";

          description +=
            `\n${number}. ${item.name} × ${quantity} ${unit} [${status}]`;

          if (
            item.description
          ) {
            description +=
              `\n   ${item.description}`;
          }
        }
      );
    }

    return description.trim();
  };

  // ===================================================
  // RESET PRODUCT DETAILS
  // ===================================================

  const resetProductDetails = async (itemId) => {
    const item = items.find((quotationItem) => quotationItem.id === itemId);
    if (!item?.productId) return;

    try {
      const product = await fetchProductDetails(item.productId);
      const specifications = getProductSpecifications(product);
      const includedItems = getProductIncludedItems(product);

      setItems((currentItems) =>
        currentItems.map((currentItem) => {
          if (currentItem.id !== itemId) return currentItem;

          return {
            ...currentItem,
            specifications,
            includedItems,
            machineImage:
              currentItem.machineImage || product.machineImage || "",
            model:
              product.model ||
              currentItem.model ||
              product.name ||
              "",
            description: generateDescription(
              product,
              specifications,
              includedItems
            ),
            descriptionManuallyEdited: false,
          };
        })
      );
    } catch (error) {
      console.error("Product details fetch error:", error);
      setProductsError("Unable to load selected product details.");
    }
  };

  const updateTechnicalBlock = (itemId, blockIndex, updater) => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) return item;
        const blocks = Array.isArray(item.technicalContentBlocks)
          ? item.technicalContentBlocks.map((block, index) =>
              index === blockIndex ? updater(block) : block
            )
          : [];
        return { ...item, technicalContentBlocks: blocks };
      })
    );
  };

  const addTechnicalBlock = (itemId, type = "text") => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) return item;
        const blocks = Array.isArray(item.technicalContentBlocks)
          ? item.technicalContentBlocks
          : [];
        return {
          ...item,
          technicalContentBlocks: [
            ...blocks,
            createEstimateTechnicalBlock(type, blocks.length),
          ],
        };
      })
    );
  };

  const removeTechnicalBlock = (itemId, blockIndex) => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) return item;
        const blocks = (item.technicalContentBlocks || [])
          .filter((_, index) => index !== blockIndex)
          .map((block, index) => ({ ...block, sortOrder: index }));
        return { ...item, technicalContentBlocks: blocks };
      })
    );
  };

  const moveTechnicalBlock = (itemId, blockIndex, direction) => {
    setItems((currentItems) =>
      currentItems.map((item) => {
        if (item.id !== itemId) return item;
        const blocks = [...(item.technicalContentBlocks || [])];
        const targetIndex = direction === "up" ? blockIndex - 1 : blockIndex + 1;
        if (targetIndex < 0 || targetIndex >= blocks.length) return item;
        [blocks[blockIndex], blocks[targetIndex]] = [blocks[targetIndex], blocks[blockIndex]];
        return {
          ...item,
          technicalContentBlocks: blocks.map((block, index) => ({ ...block, sortOrder: index })),
        };
      })
    );
  };

  const updateTechnicalTableCell = (itemId, blockIndex, rowIndex, columnIndex, value) => {
    updateTechnicalBlock(itemId, blockIndex, (block) => ({
      ...block,
      content: {
        ...(block.content || {}),
        rows: (block.content?.rows || [["", ""]]).map((row, rIndex) =>
          rIndex === rowIndex
            ? row.map((cell, cIndex) => (cIndex === columnIndex ? value : cell))
            : row
        ),
      },
    }));
  };

  const addTechnicalTableRow = (itemId, blockIndex) => {
    updateTechnicalBlock(itemId, blockIndex, (block) => {
      const rows = block.content?.rows?.length ? block.content.rows : [["", ""]];
      return {
        ...block,
        content: {
          ...(block.content || {}),
          rows: [...rows, Array(rows[0]?.length || 2).fill("")],
        },
      };
    });
  };

  const addTechnicalTableColumn = (itemId, blockIndex) => {
    updateTechnicalBlock(itemId, blockIndex, (block) => ({
      ...block,
      content: {
        ...(block.content || {}),
        rows: (block.content?.rows?.length ? block.content.rows : [["", ""]]).map((row) => [...row, ""]),
      },
    }));
  };

  // ===================================================
  // REFRESH ONE ITEM FROM MASTER PRODUCT
  // ===================================================

  const confirmRefreshFromMaster = async () => {
    const item = items.find(
      (currentItem) => currentItem.id === refreshModalItemId
    );

    if (!item?.quotationItemId) {
      setError("This estimate item is not linked to a saved product record.");
      setRefreshModalItemId(null);
      return;
    }

    try {
      setRefreshingItem(true);

      const token = localStorage.getItem("estimate-builder-session");
      const response = await fetch(
        `${API_BASE}/quotations/${id}/items/${item.quotationItemId}/refresh-from-master`,
        {
          method: "POST",
          headers: {
            Authorization: token ? `Bearer ${token}` : "",
          },
        }
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to refresh product");
      }

      const refreshed = data.item;
      setItems((currentItems) =>
        currentItems.map((currentItem) => {
          if (currentItem.id !== refreshModalItemId) return currentItem;

          return {
            ...currentItem,
            product: refreshed.productName || "",
            model: refreshed.model || "",
            machineImage: refreshed.machineImage || "",
            description: refreshed.description || "",
            unitPrice: refreshed.unitPrice ?? "",
            specifications: normalizeSpecifications(refreshed.specifications),
            includedItems: normalizeIncludedItems(refreshed.includedItems),
            technicalContentBlocks: Array.isArray(refreshed.technicalContentBlocks)
              ? refreshed.technicalContentBlocks.map((block) => ({
                  ...block,
                  type: normalizeEstimateTechnicalBlockType(block.type),
                  content:
                    typeof block.content === "string"
                      ? (() => {
                          try {
                            return JSON.parse(block.content);
                          } catch {
                            return block.content;
                          }
                        })()
                      : block.content,
                }))
              : [],
          };
        })
      );
      setRefreshModalItemId(null);
    } catch (refreshError) {
      setError(refreshError.message);
    } finally {
      setRefreshingItem(false);
    }
  };

  // ===================================================
  // INCLUDED ITEM UPDATE
  // ===================================================

  const updateIncludedItem = (
    itemId,
    includedItemId,
    field,
    value
  ) => {
    setItems(
      (currentItems) =>
        currentItems.map(
          (item) => {
            if (
              item.id !== itemId
            ) {
              return item;
            }

            return {
              ...item,

              includedItems:
                item.includedItems.map(
                  (includedItem) =>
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

  // ===================================================
  // ADD INCLUDED ITEM
  // ===================================================

  const addIncludedItem = (
    itemId
  ) => {
    setItems(
      (currentItems) =>
        currentItems.map(
          (item) =>
            item.id === itemId
              ? {
                  ...item,

                  includedItems: [
                    ...item.includedItems,

                    {
                      id: createId(),

                      itemNumber:
                        item
                          .includedItems
                          .length + 1,

                      name: "",

                      description:
                        "",

                      quantity: 1,

                      unit: "Nos",

                      price: 0,

                      status:
                        "Included",
                    },
                  ],
                }
              : item
        )
    );
  };

  // ===================================================
  // DELETE INCLUDED ITEM
  // ===================================================

  const deleteIncludedItem = (
    itemId,
    includedItemId
  ) => {
    setItems(
      (currentItems) =>
        currentItems.map(
          (item) =>
            item.id === itemId
              ? {
                  ...item,

                  includedItems:
                    item.includedItems.filter(
                      (
                        includedItem
                      ) =>
                        includedItem.id !==
                        includedItemId
                    ),
                }
              : item
        )
    );
  };

  // ===================================================
  // RESET DESCRIPTION
  // ===================================================

  const resetDescription = async (itemId) => {
    const item = items.find((quotationItem) => quotationItem.id === itemId);
    if (!item?.productId) return;

    try {
      const product = await fetchProductDetails(item.productId);
      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === itemId
            ? {
                ...currentItem,
                description: generateDescription(
                  product,
                  currentItem.specifications,
                  currentItem.includedItems
                ),
                descriptionManuallyEdited: false,
              }
            : currentItem
        )
      );
    } catch (error) {
      console.error("Product details fetch error:", error);
      setProductsError("Unable to load selected product details.");
    }
  };

  // ===================================================
  // ADD MAIN ITEM
  // ===================================================

  const addItem = () => {
    setItems(
      (currentItems) => [
        ...currentItems,

        {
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
          customizeOpen: false,
          descriptionManuallyEdited: false,
        },
      ]
    );
  };

  // ===================================================
  // REMOVE MAIN ITEM
  // ===================================================

  const removeItem = (
    itemId
  ) => {
    if (items.length === 1) {
      return;
    }

    setItems(
      (currentItems) =>
        currentItems.filter(
          (item) =>
            item.id !== itemId
        )
    );
  };

  // ===================================================
  // ADDITIONAL ITEM
  // ===================================================

  const addAdditionalItem = () => {
    setAdditionalItems(
      (currentItems) => [
        ...currentItems,

        {
          id: createId(),

          additionalItemId: "",

          name: "",

          description: "",

          quantity: 1,

          unit: "Nos",

          unitPrice: "",

          amount: 0,
        },
      ]
    );
  };

  // ===================================================
  // UPDATE ADDITIONAL ITEM
  // ===================================================

  const updateAdditionalItem = (
    itemId,
    field,
    value
  ) => {
    setAdditionalItems(
      (currentItems) =>
        currentItems.map(
          (item) => {
            if (
              item.id !== itemId
            ) {
              return item;
            }

            const updated = {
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
              updated.amount =
                Number(
                  updated.quantity ||
                    0
                ) *
                Number(
                  updated.unitPrice ||
                    0
                );
            }

            return updated;
          }
        )
    );
  };

  // ===================================================
  // REMOVE ADDITIONAL ITEM
  // ===================================================

  const removeAdditionalItem = (
    itemId
  ) => {
    setAdditionalItems(
      (currentItems) =>
        currentItems.filter(
          (item) =>
            item.id !== itemId
        )
    );
  };

  // ===================================================
  // MAIN ITEM TOTAL
  // ===================================================

  const mainItemsSubtotal =
    items.reduce(
      (total, item) => {
        const quantity =
          Number(
            item.quantity || 0
          );

        const unitPrice =
          Number(
            item.unitPrice || 0
          );

        return (
          total +
          quantity *
            unitPrice
        );
      },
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
        quantity: Number(attachment.quantity),
        unitPrice: Number(attachment.unitPrice),
        amount:
          Number(attachment.quantity) *
          Number(attachment.unitPrice),
      }))
  );

  const attachmentItemsSubtotal = attachmentChargeItems.reduce(
    (total, attachment) => total + attachment.amount,
    0
  );

  // ===================================================
  // ADDITIONAL ITEMS TOTAL
  // ===================================================

  const additionalItemsSubtotal =
    additionalItems.reduce(
      (total, item) =>
        total +
        Number(
          item.amount || 0
        ),
      0
    ) + attachmentItemsSubtotal;

  // ===================================================
  // SUBTOTAL
  // ===================================================

  const subtotal =
    mainItemsSubtotal +
    additionalItemsSubtotal;

  // ===================================================
  // DISCOUNT
  // ===================================================

  const discountAmount =
    Number(discount || 0);

  const taxableAmount =
    Math.max(
      subtotal -
        discountAmount,
      0
    );

  // ===================================================
  // GST
  // ===================================================

  const gstAmount =
    taxableAmount *
    (Number(gst || 0) /
      100);

  // ===================================================
  // GRAND TOTAL
  // ===================================================

  const grandTotal =
    taxableAmount +
    gstAmount;

  // ===================================================
  // UPDATE QUOTATION
  // ===================================================

  const handleUpdateQuotation =
    async () => {
      try {
        // ---------------------------------------------
        // VALIDATION
        // ---------------------------------------------

        if (
          !customerName.trim()
        ) {
          alert(
            "Please enter customer name."
          );
          return;
        }

        if (!quotationDate) {
          alert(
            "Please select quotation date."
          );
          return;
        }

        if (
          items.length === 0
        ) {
          alert(
            "Please add at least one item."
          );
          return;
        }

        const invalidItem =
          items.find(
            (item) =>
              !item.productId ||
              Number(
                item.quantity
              ) <= 0 ||
              Number(
                item.unitPrice
              ) < 0
          );

        if (invalidItem) {
          alert(
            "Please select a product and enter valid quantity and price."
          );
          return;
        }

        // ---------------------------------------------
        // PREPARE MAIN ITEMS
        // ---------------------------------------------

        const quotationItems =
          items.map(
            (item) => {
              const selectedProduct =
                findProduct(item.productId);

              return {
                productId:
                  Number(
                    item.productId
                  ),

              // ---------------------------------------
              // SNAPSHOT FIELDS
              // ---------------------------------------

              productName:
                item.product ||
                null,

              model:
                item.model ||
                null,

              machineImage:
                item.machineImage ||
                null,

              specifications:
                item.specifications ||
                [],

              includedItems:
                item.includedItems ||
                [],

              technicalContentBlocks:
                Array.isArray(item.technicalContentBlocks)
                  ? item.technicalContentBlocks
                  : [],

              attachments: (item.attachments || []).map(
                (attachment, index) => ({
                  sourceProductId: attachment.sourceProductId
                    ? Number(attachment.sourceProductId)
                    : null,
                  productName: attachment.productName,
                  model: attachment.model || null,
                  categoryName: attachment.categoryName || null,
                  description: attachment.description || null,
                  machineImage: attachment.machineImage || null,
                  specifications: attachment.specifications || [],
                  includedItems: attachment.includedItems || [],
                  technicalContentBlocks:
                    attachment.technicalContentBlocks || [],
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

              // ---------------------------------------
              // EXISTING FIELDS
              // ---------------------------------------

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
          );

        // ---------------------------------------------
        // PREPARE ADDITIONAL ITEMS
        // ---------------------------------------------

        const quotationAdditionalItems =
          additionalItems.map(
            (item) => ({
              additionalItemId:
                item.additionalItemId
                  ? Number(
                      item.additionalItemId
                    )
                  : null,

              name:
                item.name ||
                "Additional Item",

              description:
                item.description ||
                null,

              quantity:
                Number(
                  item.quantity ||
                    1
                ),

              unit:
                item.unit ||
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
          );

        // ---------------------------------------------
        // REQUEST DATA
        // ---------------------------------------------

        const quotationData = {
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
            quotationItems,

          additionalItems:
            quotationAdditionalItems,

          subtotal:
            Number(subtotal),

          discount:
            Number(
              discountAmount
            ),

          // IMPORTANT:
          // CreateQuotation sends GST AMOUNT
          // to backend, not GST percentage.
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
          "Updating quotation:",
          quotationData
        );

        // ---------------------------------------------
        // API REQUEST
        // ---------------------------------------------

        setSaving(true);

        const response =
          await fetch(
            `${API_BASE}/quotations/${id}`,
            {
              method: "PUT",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body:
                JSON.stringify(
                  quotationData
                ),
            }
          );

        const data =
          await response.json();

        // ---------------------------------------------
        // ERROR
        // ---------------------------------------------

        if (!response.ok) {
          console.error(
            "Update quotation error:",
            data
          );

          alert(
            data.message ||
              "Failed to update quotation."
          );

          return;
        }

        // ---------------------------------------------
        // SUCCESS
        // ---------------------------------------------

        console.log(
          "Quotation updated:",
          data
        );

        alert(
          `${data.quotation.quotationNumber} updated successfully!`
        );

        navigate(
          `/quotations/${id}`
        );
      } catch (error) {
        console.error(
          "Update quotation error:",
          error
        );

        alert(
          "Unable to update quotation. Please check backend server."
        );
      } finally {
        setSaving(false);
      }
    };

  // ===================================================
  // LOADING
  // ===================================================

  if (loading) {
    return (
      <div className="edit-quotation-page">
        <h1>
          Edit Quotation
        </h1>

        <p>
          Loading quotation...
        </p>
      </div>
    );
  }

  // ===================================================
  // ERROR
  // ===================================================

  if (error) {
    return (
      <div className="edit-quotation-page">
        <h1>
          Edit Quotation
        </h1>

        <p>
          {error}
        </p>

        <Link to="/quotations">
          Back to Quotations
        </Link>
      </div>
    );
  }

  // ===================================================
  // PAGE
  // ===================================================

  return (
    <div className="edit-quotation-page">

      {/* =================================================
          HEADER
      ================================================= */}

      <div className="page-header">

        <div>
          <Link
            to="/quotations"
            className="back-link"
          >
            ← Back to Quotations
          </Link>

          <h1>
            Edit Quotation
          </h1>

          <p>
            {quotationNumber}
          </p>
        </div>

        <div className="header-actions">
          <Link
            to={`/quotations/${id}`}
            className="secondary-button"
          >
            View Quotation
          </Link>
        </div>

      </div>

      {/* =================================================
          QUOTATION DETAILS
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
          CUSTOMER DETAILS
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
              Customer information
            </p>
          </div>
        </div>

        <div className="form-grid">

          <div className="form-group">
            <label>
              Customer Name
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
          PRODUCTS / MACHINES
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
              Edit all quotation-specific machine details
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

        {productsLoading && (
          <p>
            Loading products...
          </p>
        )}

        {productsError && (
          <p className="error-text">
            {productsError}
          </p>
        )}

        {items.map(
          (item, index) => {

            const categoryProducts =
              item.category
                ? products.filter(
                    (product) =>
                      product.productType !== "ATTACH" &&
                      getCategoryName(
                        product
                      ) ===
                      item.category
                  )
                : [];

            const itemAmount =
              Number(
                item.quantity || 0
              ) *
              Number(
                item.unitPrice || 0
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

            return (
              <div
                className="quotation-item-card"
                key={item.id}
              >

                <div className="item-card-header">

                  <h3>
                    Machine / Item{" "}
                    {index + 1}
                  </h3>

                  {items.length >
                    1 && (
                    <button
                      type="button"
                      className="delete-button"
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

                {/* PRODUCT ROW */}

                <div className="product-row">

                  <div className="form-group">
                    <label>
                      Machine Category
                    </label>

                    <select
                      value={
                        item.category
                      }
                      onChange={(e) =>
                        handleCategoryChange(
                          item.id,
                          e.target.value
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
                          e.target.value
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

                  <div className="form-group">
                    <label>
                      Model
                    </label>

                    <input
                      type="text"
                      value={
                        item.model
                      }
                      onChange={(e) =>
                        updateItem(
                          item.id,
                          "model",
                          e.target.value
                        )
                      }
                    />
                  </div>

                  <div className="form-group small-field">
                    <label>
                      Quantity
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
                          e.target.value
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
                        updateItem(
                          item.id,
                          "unitPrice",
                          e.target.value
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

                {/* MACHINE IMAGE */}

                <div className="form-group">
                  <label>
                    Machine Image
                  </label>

                  <input
                    type="text"
                    placeholder="Machine image path / URL"
                    value={
                      item.machineImage ||
                      ""
                    }
                    onChange={(e) =>
                      updateItem(
                        item.id,
                        "machineImage",
                        e.target.value
                      )
                    }
                  />

                  {item.machineImage && (
                    <div className="machine-image-preview">
                      <img
                        src={
                          item.machineImage
                        }
                        alt={
                          item.product ||
                          "Machine"
                        }
                        onError={(e) => {
                          e.currentTarget.style.display =
                            "none";
                        }}
                      />
                    </div>
                  )}
                </div>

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
                    value={
                      item.description
                    }
                    onChange={(e) =>
                      updateItem(
                        item.id,
                        "description",
                        e.target.value
                      )
                    }
                  />

                  <small className="helper-text">
                    You can edit this description
                    for this quotation only.
                  </small>

                </div>

                {/* CUSTOMIZATION */}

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
                              Customize Machine Details
                            </h3>

                            <p>
                              These changes apply
                              only to this quotation.
                            </p>
                          </div>

                          <button
                            type="button"
                            className="refresh-master-button"
                            onClick={() =>
                              setRefreshModalItemId(item.id)
                            }
                          >
                            Refresh from Master
                          </button>

                        </div>

                        <div className="custom-block estimate-product-master-fields">
                          <div className="custom-block-header">
                            <div>
                              <h4>Product Details</h4>
                              <span>Complete estimate-specific product snapshot</span>
                            </div>
                          </div>
                          <div className="estimate-product-fields-grid">
                            <div className="form-group">
                              <label>Product Name</label>
                              <input
                                type="text"
                                value={item.product || ""}
                                onChange={(event) => updateItem(item.id, "product", event.target.value)}
                              />
                            </div>
                            <div className="form-group">
                              <label>Model</label>
                              <input
                                type="text"
                                value={item.model || ""}
                                onChange={(event) => updateItem(item.id, "model", event.target.value)}
                              />
                            </div>
                            <div className="form-group">
                              <label>Unit Price</label>
                              <input
                                type="number"
                                min="0"
                                value={item.unitPrice ?? ""}
                                onChange={(event) => updateItem(item.id, "unitPrice", event.target.value)}
                              />
                            </div>
                            <div className="form-group">
                              <label>Machine Image</label>
                              <input
                                type="text"
                                value={item.machineImage || ""}
                                onChange={(event) => updateItem(item.id, "machineImage", event.target.value)}
                              />
                            </div>
                            <div className="form-group full-width">
                              <label>Description</label>
                              <textarea
                                rows="5"
                                value={item.description || ""}
                                onChange={(event) => {
                                  updateItem(item.id, "description", event.target.value);
                                  updateItem(item.id, "descriptionManuallyEdited", true);
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="custom-block">
                          <div className="custom-block-header">
                            <div>
                              <h4>Technical Specifications</h4>
                              <span>All saved estimate-specific parameters</span>
                            </div>
                            <button
                              type="button"
                              className="small-primary-button"
                              onClick={() =>
                                updateItem(item.id, "specifications", [
                                  ...(item.specifications || []),
                                  { id: createId(), label: "", value: "" },
                                ])
                              }
                            >
                              + Add Specification
                            </button>
                          </div>
                          <div className="specifications-list">
                            {(item.specifications || []).map((spec, specIndex) => (
                              <div className="specification-row" key={spec.id || specIndex}>
                                <input
                                  type="text"
                                  value={spec.label || ""}
                                  placeholder="Specification"
                                  onChange={(event) => {
                                    const specifications = [...item.specifications];
                                    specifications[specIndex] = {
                                      ...specifications[specIndex],
                                      label: event.target.value,
                                    };
                                    updateItem(item.id, "specifications", specifications);
                                  }}
                                />
                                <input
                                  type="text"
                                  value={spec.value || ""}
                                  placeholder="Value"
                                  onChange={(event) => {
                                    const specifications = [...item.specifications];
                                    specifications[specIndex] = {
                                      ...specifications[specIndex],
                                      value: event.target.value,
                                    };
                                    updateItem(item.id, "specifications", specifications);
                                  }}
                                />
                                <button
                                  type="button"
                                  className="delete-button"
                                  onClick={() => {
                                    const specifications = item.specifications.filter(
                                      (_, index) => index !== specIndex
                                    );
                                    updateItem(item.id, "specifications", specifications);
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* INCLUDED ITEMS */}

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
                            .length === 0 ? (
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
                                          onChange={(e) =>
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
                                          onChange={(e) =>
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
                                          onChange={(e) =>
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
                                          onChange={(e) =>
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
                                          onChange={(e) =>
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

                        <div className="custom-block">
                          <div className="custom-block-header">
                            <div>
                              <h4>Technical Content Builder</h4>
                              <span>Rich text, lists, headings and tables</span>
                            </div>
                            <div className="technical-block-add-actions">
                              <button type="button" className="small-primary-button" onClick={() => addTechnicalBlock(item.id, "text")}>+ Rich Paragraph</button>
                              <button type="button" className="small-primary-button" onClick={() => addTechnicalBlock(item.id, "heading")}>+ Heading</button>
                              <button type="button" className="small-primary-button" onClick={() => addTechnicalBlock(item.id, "table")}>+ Table</button>
                              <button type="button" className="small-primary-button" onClick={() => addTechnicalBlock(item.id, "specification")}>+ Specification</button>
                              <button type="button" className="small-primary-button" onClick={() => addTechnicalBlock(item.id, "image")}>+ Image</button>
                            </div>
                          </div>

                          {(item.technicalContentBlocks || []).length === 0 ? (
                            <div className="empty-custom-box">No technical content blocks saved in this estimate.</div>
                          ) : (
                            <div className="estimate-technical-block-list">
                              {item.technicalContentBlocks.map((block, blockIndex) => {
                                const content = block.content || {};
                                return (
                                  <div className="estimate-technical-block" key={block.id || blockIndex}>
                                    <div className="estimate-technical-block-header">
                                      <strong>Block {blockIndex + 1}</strong>
                                      <select
                                        value={block.type || "text"}
                                        onChange={(event) =>
                                          updateTechnicalBlock(item.id, blockIndex, (current) => ({
                                            ...current,
                                            type: event.target.value,
                                            content: {
                                              ...(current.content || {}),
                                              rows:
                                                event.target.value === "table"
                                                  ? (current.content?.rows?.length ? current.content.rows : [["", ""], ["", ""]])
                                                  : (current.content?.rows || []),
                                            },
                                          }))
                                        }
                                      >
                                        <option value="text">Rich Paragraph / Bullet List</option>
                                        <option value="heading">Heading</option>
                                        <option value="specification">Specification</option>
                                        <option value="table">Table</option>
                                        <option value="image">Image</option>
                                      </select>
                                      <div>
                                        <button type="button" className="text-button" disabled={blockIndex === 0} onClick={() => moveTechnicalBlock(item.id, blockIndex, "up")}>Move Up</button>
                                        <button type="button" className="text-button" disabled={blockIndex === item.technicalContentBlocks.length - 1} onClick={() => moveTechnicalBlock(item.id, blockIndex, "down")}>Move Down</button>
                                        <button type="button" className="delete-button" onClick={() => removeTechnicalBlock(item.id, blockIndex)}>Delete</button>
                                      </div>
                                    </div>

                                    <div className="form-group full-width">
                                      <label>Block Title</label>
                                      <input
                                        type="text"
                                        value={content.title || ""}
                                        onChange={(event) =>
                                          updateTechnicalBlock(item.id, blockIndex, (current) => ({
                                            ...current,
                                            content: { ...(current.content || {}), title: event.target.value },
                                          }))
                                        }
                                      />
                                    </div>

                                    {block.type === "table" ? (
                                      <div className="estimate-table-builder">
                                        <div className="technical-table-actions">
                                          <button type="button" className="small-primary-button" onClick={() => addTechnicalTableRow(item.id, blockIndex)}>+ Add Row</button>
                                          <button type="button" className="small-primary-button" onClick={() => addTechnicalTableColumn(item.id, blockIndex)}>+ Add Column</button>
                                        </div>
                                        <div className="technical-table-scroll">
                                          <table className="technical-builder-table">
                                            <tbody>
                                              {(content.rows?.length ? content.rows : [["", ""]]).map((row, rowIndex) => (
                                                <tr key={rowIndex}>
                                                  {row.map((cell, columnIndex) => (
                                                    <td key={columnIndex}>
                                                      <input
                                                        type="text"
                                                        value={cell}
                                                        onChange={(event) =>
                                                          updateTechnicalTableCell(item.id, blockIndex, rowIndex, columnIndex, event.target.value)
                                                        }
                                                      />
                                                    </td>
                                                  ))}
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      </div>
                                    ) : block.type === "image" ? (
                                      <div className="form-group full-width">
                                        <label>Image URL</label>
                                        <input
                                          type="text"
                                          value={content.imageUrl || ""}
                                          onChange={(event) =>
                                            updateTechnicalBlock(item.id, blockIndex, (current) => ({
                                              ...current,
                                              content: { ...(current.content || {}), imageUrl: event.target.value },
                                            }))
                                          }
                                        />
                                      </div>
                                    ) : (
                                      <EstimateRichTextEditor
                                        value={content.html || content.text || ""}
                                        onChange={(html) =>
                                          updateTechnicalBlock(item.id, blockIndex, (current) => ({
                                            ...current,
                                            content: { ...(current.content || {}), html, text: html },
                                          }))
                                        }
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="customization-note">
                          <strong>
                            Note:
                          </strong>{" "}
                          These changes are
                          quotation-specific.
                          Product Master will
                          not be modified.
                        </div>

                      </div>
                    )}

                  </div>
                )}

              </div>
            );
          }
        )}

      </section>

      {/* =================================================
          ADDITIONAL ITEMS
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
              Add customer-specific extra items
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
                  key={item.id}
                >

                  <div className="item-index">
                    {index + 1}
                  </div>

                  <div className="form-group">
                    <label>
                      Item Name
                    </label>

                    <input
                      type="text"
                      value={
                        item.name
                      }
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "name",
                          e.target.value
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
                      onChange={(e) =>
                        updateAdditionalItem(
                          item.id,
                          "description",
                          e.target.value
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
                          e.target.value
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
                          e.target.value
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
                          e.target.value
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
          SUMMARY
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
                onChange={(e) =>
                  setDiscount(
                    e.target.value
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
                onChange={(e) =>
                  setGst(
                    e.target.value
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
          ADDITIONAL DETAILS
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
              Terms, notes and amount in words
            </p>
          </div>

        </div>

        <div className="form-grid">

          <div className="form-group full-width salesperson-selector">
            <label htmlFor="edit-salesperson">Sales Team</label>
            <select
              id="edit-salesperson"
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
              <option value="">Keep saved signature details</option>
              {salespeople.map((person) => {
                const isSelected = String(person.id) === String(salespersonId);
                const name = isSelected ? salespersonName : person.name;
                const mobile = isSelected ? salespersonMobile : person.mobile;
                return (
                  <option key={person.id} value={person.id}>
                    {name} — {mobile}
                  </option>
                );
              })}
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
              rows="3"
              value={
                amountInWords
              }
              onChange={(e) =>
                setAmountInWords(
                  e.target.value
                )
              }
            />
          </div>

          <div className="form-group full-width">
            <label>
              Terms & Conditions
            </label>

            <textarea
              rows="6"
              value={
                terms
              }
              onChange={(e) =>
                setTerms(
                  e.target.value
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
              value={
                notes
              }
              onChange={(e) =>
                setNotes(
                  e.target.value
                )
              }
            />
          </div>

        </div>

      </section>

      {/* =================================================
          ACTIONS
      ================================================= */}
      {refreshModalItemId && (
        <div className="refresh-modal-backdrop" role="presentation">
          <div
            className="refresh-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="refresh-master-title"
          >
            <h2 id="refresh-master-title">
              Replace Product with Latest Master Version?
            </h2>
            <p>
              This will replace the current estimate-specific product details with
              the latest saved version from Product Master. Current customized
              specifications, description, price, customer scope, accessories and
              technical content blocks may be overwritten. The original Product
              Master will not be modified.
            </p>
            <p><strong>Are you sure you want to continue?</strong></p>
            <div className="refresh-modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setRefreshModalItemId(null)}
                disabled={refreshingItem}
              >
                Cancel
              </button>
              <button
                type="button"
                className="refresh-confirm-button"
                onClick={confirmRefreshFromMaster}
                disabled={refreshingItem}
              >
                {refreshingItem ? "Refreshing..." : "Confirm Replacement"}
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="quotation-actions">

        <button
          type="button"
          className="primary-button"
          onClick={
            handleUpdateQuotation
          }
          disabled={
            saving
          }
        >
          {saving
            ? "Updating..."
            : "Update Quotation"}
        </button>

        <Link
          to={`/quotations/${id}`}
          className="secondary-button"
        >
          Cancel
        </Link>

      </section>

    </div>
  );
}

export default EditQuotation;