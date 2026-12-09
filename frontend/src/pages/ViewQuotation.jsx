import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { apiFetch as fetch, API_BASE_URL } from "../services/api";

function ViewQuotation() {
  const { id } = useParams();

  const [quotation, setQuotation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);

  // ========================================
  // FETCH QUOTATION
  // ========================================

  useEffect(() => {
    const fetchQuotation = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(
          `${API_BASE_URL}/quotations/${id}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Failed to fetch quotation"
          );
        }

        setQuotation(data);
      } catch (error) {
        console.error("Quotation fetch error:", error);

        setError(
          error.message || "Unable to load quotation."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchQuotation();
  }, [id]);

  // ========================================
  // HELPERS
  // ========================================

  const formatCurrency = (value) => {
    return `₹ ${Number(value || 0).toLocaleString("en-IN")}`;
  };

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const safeText = (value) => {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return "-";
    }

    return value;
  };

  const getProductName = (item) => {
    return (
      item?.productName ||
      item?.product?.name ||
      "-"
    );
  };

  const getModel = (item) => {
    return item?.model || "-";
  };

  const getMachineImage = (item) => {
    return (
      item?.machineImage ||
      item?.product?.machineImage ||
      item?.product?.image ||
      item?.product?.imageUrl ||
      ""
    );
  };

  const getSpecifications = (item) => {
    if (!item?.specifications) return [];

    if (Array.isArray(item.specifications)) {
      return item.specifications;
    }

    if (typeof item.specifications === "object") {
      return Object.entries(item.specifications).map(
        ([key, value]) => ({
          key,
          value,
        })
      );
    }

    if (typeof item.specifications === "string") {
      return item.specifications
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
          const separator = line.indexOf(":");

          if (separator === -1) {
            return {
              key: "",
              value: line,
            };
          }

          return {
            key: line
              .slice(0, separator)
              .trim(),
            value: line
              .slice(separator + 1)
              .trim(),
          };
        });
    }

    return [];
  };

  const getDescription = (item) => {
    return (
      item?.description ||
      item?.product?.description ||
      ""
    );
  };

  const getIncludedItems = (item) => {
    /*
      New quotation snapshot may already contain
      included items inside description.
      This helper intentionally does not alter
      the saved description.
    */

    if (!item?.includedItems) {
      return [];
    }

    if (Array.isArray(item.includedItems)) {
      return item.includedItems;
    }

    return [];
  };

  // ========================================
  // GENERATE PDF
  // ========================================

  const handleGeneratePDF = async () => {
    if (!quotation?.id) return;

    try {
      setPdfLoading(true);
      const response = await fetch(
        `${API_BASE_URL}/quotations/${quotation.id}/pdf`,
      );
      if (!response.ok) throw new Error("Unable to generate PDF.");
      const file = await response.blob();
      const downloadUrl = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `Quotation_${quotation.quotationNumber || quotation.id}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error("PDF error:", error);
      alert(error.message || "Unable to generate PDF.");
    } finally {
      setTimeout(() => {
        setPdfLoading(false);
      }, 800);
    }
  };

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div className="view-page">
        <div className="loading-card">
          <div className="loading-spinner"></div>

          <h2>Loading quotation</h2>

          <p>
            Please wait while we fetch the quotation details.
          </p>
        </div>

        <style>{styles}</style>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (error) {
    return (
      <div className="view-page">
        <div className="error-card">
          <div className="error-icon">!</div>

          <h2>Unable to load quotation</h2>

          <p>{error}</p>

          <Link
            to="/quotations"
            className="primary-btn"
          >
            ← Back to Quotations
          </Link>
        </div>

        <style>{styles}</style>
      </div>
    );
  }

  // ========================================
  // NOT FOUND
  // ========================================

  if (!quotation) {
    return (
      <div className="view-page">
        <div className="error-card">
          <div className="error-icon">!</div>

          <h2>Quotation not found</h2>

          <p>
            The requested quotation could not be found.
          </p>

          <Link
            to="/quotations"
            className="primary-btn"
          >
            ← Back to Quotations
          </Link>
        </div>

        <style>{styles}</style>
      </div>
    );
  }

  // ========================================
  // PAGE
  // ========================================

  return (
    <div className="view-page">

      {/* ==================================
          PAGE HEADER
      ================================== */}

      <div className="view-header">

        <div className="header-left">

          <Link
            to="/quotations"
            className="back-link"
          >
            ← Back to Quotations
          </Link>

          <div className="title-row">
            <div>
              <h1>
                Quotation Details
              </h1>

              <p>
                Review quotation information,
                customer details and pricing.
              </p>
            </div>
          </div>

        </div>

        {/* HEADER ACTIONS */}

        <div className="header-actions">

          <Link
            to={`/quotations/${id}/edit`}
            className="secondary-btn"
          >
            <span>✎</span>
            Edit Quotation
          </Link>

          <button
            type="button"
            className="pdf-btn"
            onClick={handleGeneratePDF}
            disabled={pdfLoading}
          >
            <span>
              {pdfLoading ? "..." : "↓"}
            </span>

            {pdfLoading
              ? "Generating..."
              : "Generate PDF"}
          </button>

        </div>

      </div>

      {/* ==================================
          QUOTATION TOP CARD
      ================================== */}

      <div className="quotation-main-card">

        <div className="quotation-main-left">

          <div className="quotation-icon">
            Q
          </div>

          <div>

            <span className="small-label">
              QUOTATION NUMBER
            </span>

            <h2>
              {quotation.quotationNumber}
            </h2>

            <p className="small-label">
              QUOTATION HEADING: {quotation.quotationHeading || "ESTIMATE"}
            </p>

            <div className="status-badge">
              Active Quotation
            </div>

          </div>

        </div>

        <div className="quotation-dates">

          <div className="date-box">

            <span>
              QUOTATION DATE
            </span>

            <strong>
              {formatDate(quotation.date)}
            </strong>

          </div>

          <div className="date-divider"></div>

          <div className="date-box">

            <span>
              VALID UNTIL
            </span>

            <strong>
              {formatDate(
                quotation.validUntil
              )}
            </strong>

          </div>

        </div>

      </div>

      {/* ==================================
          CUSTOMER + SUMMARY
      ================================== */}

      <div className="two-column-grid">

        {/* CUSTOMER CARD */}

        <div className="content-card">

          <div className="card-heading">

            <div className="card-heading-icon">
              C
            </div>

            <div>
              <h2>
                Customer Details
              </h2>

              <p>
                Customer information
              </p>
            </div>

          </div>

          <div className="customer-profile">

            <div className="customer-avatar">
              {quotation.customer?.name
                ?.charAt(0)
                ?.toUpperCase() || "C"}
            </div>

            <div>

              <h3>
                {quotation.customer?.name ||
                  "-"}
              </h3>

              <span>
                {quotation.customer?.company ||
                  "Individual Customer"}
              </span>

            </div>

          </div>

          <div className="details-list">

            <div className="detail-row">

              <span className="detail-label">
                Phone
              </span>

              <strong>
                {quotation.customer?.phone ||
                  "-"}
              </strong>

            </div>

            <div className="detail-row">

              <span className="detail-label">
                Email
              </span>

              <strong>
                {quotation.customer?.email ||
                  "-"}
              </strong>

            </div>

            <div className="detail-row">

              <span className="detail-label">
                GSTIN
              </span>

              <strong>
                {quotation.customer?.gstin ||
                  "-"}
              </strong>

            </div>

            <div className="detail-row address-row">

              <span className="detail-label">
                Address
              </span>

              <strong>
                {quotation.customer?.address ||
                  "-"}
              </strong>

            </div>

          </div>

        </div>

        {/* SUMMARY CARD */}

        <div className="content-card summary-card">

          <div className="card-heading">

            <div className="card-heading-icon">
              ₹
            </div>

            <div>

              <h2>
                Quotation Summary
              </h2>

              <p>
                Pricing breakdown
              </p>

            </div>

          </div>

          <div className="summary-list">

            <div className="summary-row">

              <span>
                Subtotal
              </span>

              <strong>
                {formatCurrency(
                  quotation.subtotal
                )}
              </strong>

            </div>

            <div className="summary-row">

              <span>
                Discount
              </span>

              <strong className="discount-value">
                -{" "}
                {formatCurrency(
                  quotation.discount
                )}
              </strong>

            </div>

            <div className="summary-row">

              <span>
                GST
              </span>

              <strong>
                {quotation.gst || 0}%
              </strong>

            </div>

            <div className="summary-divider"></div>

            <div className="grand-total-row">

              <span>
                Grand Total
              </span>

              <strong>
                {formatCurrency(
                  quotation.grandTotal
                )}
              </strong>

            </div>

          </div>

        </div>

      </div>

      {/* ==================================
          PRODUCTS / ITEMS
      ================================== */}

      <div className="content-card items-card">

        <div className="card-heading items-heading">

          <div className="card-heading-icon">
            #
          </div>

          <div>

            <h2>
              Products / Items
            </h2>

            <p>
              Products included in this quotation
            </p>

          </div>

          <div className="items-count">
            {quotation.items?.length || 0}{" "}
            {(quotation.items?.length || 0) === 1
              ? "Item"
              : "Items"}
          </div>

        </div>

        {/* PRODUCT DETAIL CARDS */}

        <div className="product-details-container">

          {quotation.items?.map(
            (item, index) => {

              const productName =
                getProductName(item);

              const model =
                getModel(item);

              const image =
                getMachineImage(item);

              const specifications =
                getSpecifications(item);

              const description =
                getDescription(item);

              const includedItems =
                getIncludedItems(item);

              return (
                <div
                  className="product-detail-card"
                  key={item.id || index}
                >

                  {/* PRODUCT HEADER */}

                  <div className="product-detail-header">

                    <div className="product-detail-number">
                      {String(index + 1).padStart(
                        2,
                        "0"
                      )}
                    </div>

                    <div className="product-detail-title">

                      <span>
                        PRODUCT / MACHINE
                      </span>

                      <h3>
                        {productName}
                      </h3>

                    </div>

                    {model !== "-" && (
                      <div className="model-badge">
                        Model: {model}
                      </div>
                    )}

                  </div>

                  {/* PRODUCT BODY */}

                  <div className="product-detail-body">

                    {/* IMAGE */}

                    <div className="machine-image-section">

                      <span className="detail-section-label">
                        MACHINE IMAGE
                      </span>

                      {image ? (
                        <div className="machine-image-box">

                          <img
                            src={image}
                            alt={productName}
                            onError={(event) => {
                              event.currentTarget.style.display =
                                "none";

                              const parent =
                                event.currentTarget
                                  .parentElement;

                              if (parent) {
                                parent.classList.add(
                                  "image-error"
                                );
                              }
                            }}
                          />

                          <div className="image-error-text">
                            Image unavailable
                          </div>

                        </div>
                      ) : (
                        <div className="machine-image-box no-image">

                          <div className="no-image-icon">
                            P
                          </div>

                          <span>
                            No image available
                          </span>

                        </div>
                      )}

                    </div>

                    {/* BASIC DETAILS */}

                    <div className="product-basic-details">

                      <div className="detail-mini-box">

                        <span>
                          PRODUCT
                        </span>

                        <strong>
                          {productName}
                        </strong>

                      </div>

                      <div className="detail-mini-box">

                        <span>
                          MODEL
                        </span>

                        <strong>
                          {model}
                        </strong>

                      </div>

                      <div className="detail-mini-box">

                        <span>
                          QUANTITY
                        </span>

                        <strong>
                          {safeText(
                            item.quantity
                          )}
                        </strong>

                      </div>

                      <div className="detail-mini-box">

                        <span>
                          UNIT PRICE
                        </span>

                        <strong>
                          {formatCurrency(
                            item.unitPrice
                          )}
                        </strong>

                      </div>

                      <div className="detail-mini-box amount-mini-box">

                        <span>
                          AMOUNT
                        </span>

                        <strong>
                          {formatCurrency(
                            item.amount
                          )}
                        </strong>

                      </div>

                    </div>

                  </div>

                  {/* DESCRIPTION */}

                  <div className="product-section">

                    <div className="product-section-heading">
                      <span>
                        DESCRIPTION
                      </span>
                    </div>

                    <div className="description-content">

                      {description ? (
                        description
                          .split("\n")
                          .map(
                            (line, lineIndex) => (
                              <p key={lineIndex}>
                                {line || "\u00A0"}
                              </p>
                            )
                          )
                      ) : (
                        <p className="muted">
                          No description added.
                        </p>
                      )}

                    </div>

                  </div>

                  {/* SPECIFICATIONS */}

                  {specifications.length > 0 && (
                    <div className="product-section">

                      <div className="product-section-heading">
                        <span>
                          SPECIFICATIONS
                        </span>
                      </div>

                      <div className="specifications-view">

                        {specifications.map(
                          (spec, specIndex) => {

                            if (
                              typeof spec ===
                              "string"
                            ) {
                              return (
                                <div
                                  className="specification-view-row"
                                  key={specIndex}
                                >
                                  <span>
                                    {spec}
                                  </span>
                                </div>
                              );
                            }

                            return (
                              <div
                                className="specification-view-row"
                                key={specIndex}
                              >

                                <span className="spec-key">
                                  {safeText(
                                    spec?.key ||
                                      spec?.name ||
                                      spec?.label
                                  )}
                                </span>

                                <strong className="spec-value">
                                  {safeText(
                                    spec?.value
                                  )}
                                </strong>

                              </div>
                            );
                          }
                        )}

                      </div>

                    </div>
                  )}

                  {/* INCLUDED WITH MACHINE */}

                  {includedItems.length > 0 && (
                    <div className="product-section">

                      <div className="product-section-heading">
                        <span>
                          INCLUDED WITH MACHINE
                        </span>
                      </div>

                      <div className="included-view-list">

                        {includedItems.map(
                          (included, includedIndex) => (
                            <div
                              className="included-view-row"
                              key={
                                included?.id ||
                                includedIndex
                              }
                            >

                              <span className="included-number">
                                {includedIndex + 1}
                              </span>

                              <div className="included-view-content">

                                <strong>
                                  {safeText(
                                    included?.name ||
                                      included?.productName
                                  )}
                                </strong>

                                {included?.description && (
                                  <span>
                                    {
                                      included.description
                                    }
                                  </span>
                                )}

                              </div>

                              {included?.quantity && (
                                <span className="included-qty">
                                  ×{" "}
                                  {
                                    included.quantity
                                  }{" "}
                                  {included?.unit ||
                                    "Nos"}
                                </span>
                              )}

                              {included?.included !==
                                false && (
                                <span className="included-badge">
                                  Included
                                </span>
                              )}

                            </div>
                          )
                        )}

                      </div>

                    </div>
                  )}

                  {/* SAVED DESCRIPTION NOTICE */}

                  {description &&
                    description.includes(
                      "INCLUDED WITH MACHINE"
                    ) &&
                    includedItems.length === 0 && (
                      <div className="saved-description-note">

                        <strong>
                          Included items
                        </strong>

                        <span>
                          Included machine items are
                          preserved inside the saved
                          quotation description.
                        </span>

                      </div>
                    )}

                </div>
              );
            }
          )}

          {(!quotation.items ||
            quotation.items.length === 0) && (
            <div className="empty-items">
              No products/items found in this quotation.
            </div>
          )}

        </div>

        {/* ORIGINAL TABLE STYLE SUMMARY */}

        <div className="items-table-wrapper">

          <table className="items-table">

            <thead>

              <tr>

                <th>
                  #
                </th>

                <th>
                  Product
                </th>

                <th>
                  Quantity
                </th>

                <th>
                  Unit Price
                </th>

                <th>
                  Amount
                </th>

              </tr>

            </thead>

            <tbody>

              {quotation.items?.map(
                (item, index) => (
                  <tr key={`summary-${item.id || index}`}>

                    <td>
                      <span className="item-number">
                        {String(
                          index + 1
                        ).padStart(2, "0")}
                      </span>
                    </td>

                    <td>

                      <div className="item-product">

                        <div className="item-avatar">

                          {getProductName(item)
                            ?.charAt(0)
                            ?.toUpperCase() ||
                            "P"}

                        </div>

                        <div>

                          <strong>
                            {getProductName(
                              item
                            )}
                          </strong>

                          {item?.model && (
                            <small className="table-model">
                              {item.model}
                            </small>
                          )}

                        </div>

                      </div>

                    </td>

                    <td>

                      <span className="quantity-badge">
                        {item.quantity}
                      </span>

                    </td>

                    <td>
                      {formatCurrency(
                        item.unitPrice
                      )}
                    </td>

                    <td>

                      <strong className="amount-value">
                        {formatCurrency(
                          item.amount
                        )}
                      </strong>

                    </td>

                  </tr>
                )
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ==================================
          ADDITIONAL ITEMS
      ================================== */}

      {quotation.additionalItems &&
        quotation.additionalItems.length > 0 && (

          <div className="content-card additional-items-card">

            <div className="card-heading">

              <div className="card-heading-icon">
                +
              </div>

              <div>

                <h2>
                  Additional Items
                </h2>

                <p>
                  Additional items included in
                  this quotation
                </p>

              </div>

              <div className="items-count">
                {quotation.additionalItems.length}{" "}
                {quotation.additionalItems.length === 1
                  ? "Item"
                  : "Items"}
              </div>

            </div>

            <div className="additional-items-view">

              {quotation.additionalItems.map(
                (item, index) => (

                  <div
                    className="additional-item-view"
                    key={
                      item.id || index
                    }
                  >

                    <div className="additional-item-number">
                      {index + 1}
                    </div>

                    <div className="additional-item-info">

                      <strong>
                        {item.name ||
                          item.additionalItem
                            ?.name ||
                          "-"}
                      </strong>

                      <span>
                        {item.description ||
                          item.additionalItem
                            ?.description ||
                          "-"}
                      </span>

                    </div>

                    <div className="additional-item-meta">

                      <div>
                        <span>
                          QTY
                        </span>

                        <strong>
                          {item.quantity || 0}
                        </strong>
                      </div>

                      <div>
                        <span>
                          UNIT
                        </span>

                        <strong>
                          {item.unit || "Nos"}
                        </strong>
                      </div>

                      <div>
                        <span>
                          UNIT PRICE
                        </span>

                        <strong>
                          {formatCurrency(
                            item.unitPrice
                          )}
                        </strong>
                      </div>

                      <div className="additional-amount">

                        <span>
                          AMOUNT
                        </span>

                        <strong>
                          {formatCurrency(
                            item.amount
                          )}
                        </strong>

                      </div>

                    </div>

                  </div>

                )
              )}

            </div>

          </div>

        )}

      {/* ==================================
          AMOUNT IN WORDS
      ================================== */}

      <div className="amount-words-card">

        <div className="amount-words-icon">
          ₹
        </div>

        <div>

          <span>
            AMOUNT IN WORDS
          </span>

          <p>
            {quotation.amountInWords ||
              "-"}
          </p>

        </div>

      </div>

      {/* ==================================
          TERMS + NOTES
      ================================== */}

      <div className="two-column-grid bottom-grid">

        {/* TERMS */}

        <div className="content-card text-card">

          <div className="card-heading">

            <div className="card-heading-icon">
              T
            </div>

            <div>

              <h2>
                Terms & Conditions
              </h2>

              <p>
                Applicable quotation terms
              </p>

            </div>

          </div>

          <div className="text-content">

            {quotation.terms ? (
              quotation.terms
                .split("\n")
                .map((term, index) => (
                  <p key={index}>
                    {term}
                  </p>
                ))
            ) : (
              <p className="muted">
                No terms added.
              </p>
            )}

          </div>

        </div>

        {/* NOTES */}

        <div className="content-card text-card">

          <div className="card-heading">

            <div className="card-heading-icon">
              N
            </div>

            <div>

              <h2>
                Notes
              </h2>

              <p>
                Additional quotation notes
              </p>

            </div>

          </div>

          <div className="text-content">

            {quotation.notes ? (
              quotation.notes
                .split("\n")
                .map((note, index) => (
                  <p key={index}>
                    {note}
                  </p>
                ))
            ) : (
              <p className="muted">
                No additional notes.
              </p>
            )}

          </div>

        </div>

      </div>

      {/* ==================================
          BOTTOM ACTIONS
      ================================== */}

      <div className="bottom-actions">

        <Link
          to="/quotations"
          className="secondary-btn"
        >
          ← Back to Quotations
        </Link>

        <div>

          <Link
            to={`/quotations/${id}/edit`}
            className="secondary-btn"
          >
            ✎ Edit Quotation
          </Link>

          <button
            type="button"
            className="pdf-btn"
            onClick={handleGeneratePDF}
            disabled={pdfLoading}
          >
            ↓{" "}
            {pdfLoading
              ? "Generating..."
              : "Generate PDF"}
          </button>

        </div>

      </div>

      <style>{styles}</style>

    </div>
  );
}

const styles = `

/* ========================================
   PAGE
======================================== */

.view-page {
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
  padding: 30px;
  box-sizing: border-box;
}

/* ========================================
   HEADER
======================================== */

.view-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 25px;
  margin-bottom: 24px;
}

.header-left {
  min-width: 0;
}

.back-link {
  display: inline-block;
  margin-bottom: 12px;
  color: #71717a;
  text-decoration: none;
  font-size: 12px;
  font-weight: 600;
  transition: color 0.18s ease;
}

.back-link:hover {
  color: #b5121b;
}

.title-row h1 {
  margin: 0;
  color: #18181b;
  font-size: 29px;
  line-height: 1.15;
  font-weight: 750;
  letter-spacing: -0.7px;
}

.title-row p {
  margin: 7px 0 0;
  color: #71717a;
  font-size: 13px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-shrink: 0;
}

/* ========================================
   BUTTONS
======================================== */

.secondary-btn,
.pdf-btn,
.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 38px;
  padding: 9px 14px;
  box-sizing: border-box;
  border-radius: 8px;
  font-family: inherit;
  font-size: 12px;
  font-weight: 650;
  text-decoration: none;
  cursor: pointer;
  transition:
    background 0.18s ease,
    border-color 0.18s ease,
    transform 0.18s ease,
    box-shadow 0.18s ease;
}

.secondary-btn {
  border: 1px solid #d4d4d8;
  background: #ffffff;
  color: #3f3f46;
}

.secondary-btn:hover {
  background: #fff7f7;
  border-color: #b5121b;
  color: #b5121b;
  transform: translateY(-1px);
}

.pdf-btn {
  border: 1px solid #b5121b;
  background: #b5121b;
  color: #ffffff;
  box-shadow:
    0 4px 12px rgba(181, 18, 27, 0.15);
}

.pdf-btn:hover:not(:disabled) {
  background: #8f0d14;
  transform: translateY(-1px);
  box-shadow:
    0 7px 16px rgba(181, 18, 27, 0.2);
}

.pdf-btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.primary-btn {
  background: #b5121b;
  color: #ffffff;
  border: 1px solid #b5121b;
}

/* ========================================
   MAIN QUOTATION CARD
======================================== */

.quotation-main-card {
  background: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 15px;
  padding: 22px 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 30px;
  margin-bottom: 20px;
  box-shadow:
    0 3px 12px rgba(0, 0, 0, 0.035);
}

.quotation-main-left {
  display: flex;
  align-items: center;
  gap: 14px;
}

.quotation-icon {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  font-weight: 800;
}

.small-label {
  display: block;
  color: #a1a1aa;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.8px;
  margin-bottom: 3px;
}

.quotation-main-left h2 {
  margin: 0;
  color: #18181b;
  font-size: 21px;
  font-weight: 750;
}

.status-badge {
  display: inline-flex;
  margin-top: 6px;
  padding: 4px 8px;
  border-radius: 5px;
  background: #fff0f1;
  color: #b5121b;
  font-size: 10px;
  font-weight: 650;
}

.quotation-dates {
  display: flex;
  align-items: center;
  gap: 24px;
}

.date-box span {
  display: block;
  color: #a1a1aa;
  font-size: 9px;
  font-weight: 750;
  letter-spacing: 0.7px;
  margin-bottom: 5px;
}

.date-box strong {
  color: #27272a;
  font-size: 13px;
  font-weight: 700;
}

.date-divider {
  height: 35px;
  width: 1px;
  background: #e4e4e7;
}

/* ========================================
   GRID
======================================== */

.two-column-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-bottom: 20px;
}

/* ========================================
   CARD
======================================== */

.content-card {
  background: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 15px;
  overflow: hidden;
  box-shadow:
    0 3px 12px rgba(0, 0, 0, 0.03);
}

.card-heading {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 18px 21px;
  border-bottom: 1px solid #eeeeef;
}

.card-heading-icon {
  width: 35px;
  height: 35px;
  flex-shrink: 0;
  border-radius: 9px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 800;
}

.card-heading h2 {
  margin: 0;
  color: #27272a;
  font-size: 15px;
  font-weight: 700;
}

.card-heading p {
  margin: 3px 0 0;
  color: #a1a1aa;
  font-size: 10px;
}

/* ========================================
   CUSTOMER
======================================== */

.customer-profile {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 19px 21px;
  background: #fffafa;
}

.customer-avatar {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #b5121b;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 750;
}

.customer-profile h3 {
  margin: 0;
  color: #27272a;
  font-size: 14px;
  font-weight: 700;
}

.customer-profile span {
  display: block;
  margin-top: 3px;
  color: #71717a;
  font-size: 11px;
}

.details-list {
  padding: 5px 21px 13px;
}

.detail-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding: 11px 0;
  border-bottom: 1px solid #f0f0f1;
}

.detail-row:last-child {
  border-bottom: none;
}

.detail-label {
  color: #a1a1aa;
  font-size: 11px;
  flex-shrink: 0;
}

.detail-row strong {
  color: #3f3f46;
  font-size: 11px;
  font-weight: 650;
  text-align: right;
  word-break: break-word;
}

.address-row strong {
  max-width: 65%;
}

/* ========================================
   SUMMARY
======================================== */

.summary-list {
  padding: 11px 21px 17px;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 11px 0;
}

.summary-row span {
  color: #71717a;
  font-size: 12px;
}

.summary-row strong {
  color: #3f3f46;
  font-size: 12px;
}

.discount-value {
  color: #71717a !important;
}

.summary-divider {
  height: 1px;
  background: #e4e4e7;
  margin: 5px 0;
}

.grand-total-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0 4px;
}

.grand-total-row span {
  color: #27272a;
  font-size: 13px;
  font-weight: 700;
}

.grand-total-row strong {
  color: #b5121b;
  font-size: 19px;
  font-weight: 800;
}

/* ========================================
   ITEMS
======================================== */

.items-card {
  margin-bottom: 20px;
}

.items-heading {
  position: relative;
}

.items-count {
  margin-left: auto;
  background: #fff0f1;
  color: #b5121b;
  padding: 5px 9px;
  border-radius: 6px;
  font-size: 10px;
  font-weight: 700;
}

/* ========================================
   PRODUCT DETAIL
======================================== */

.product-details-container {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.product-detail-card {
  border: 1px solid #e8e8ea;
  border-radius: 14px;
  background: #ffffff;
  overflow: hidden;
  box-shadow:
    0 5px 18px rgba(0, 0, 0, 0.035);
}

.product-detail-header {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 17px 18px;
  background:
    linear-gradient(
      135deg,
      #fff7f7,
      #ffffff
    );
  border-bottom: 1px solid #eeeeef;
}

.product-detail-number {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 9px;
  background: #b5121b;
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
}

.product-detail-title {
  min-width: 0;
  flex: 1;
}

.product-detail-title span {
  display: block;
  color: #a1a1aa;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.7px;
  margin-bottom: 3px;
}

.product-detail-title h3 {
  margin: 0;
  color: #27272a;
  font-size: 16px;
  font-weight: 750;
}

.model-badge {
  padding: 7px 10px;
  border-radius: 7px;
  background: #fff0f1;
  border: 1px solid #f3d4d6;
  color: #b5121b;
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}

.product-detail-body {
  display: grid;
  grid-template-columns: 230px 1fr;
  gap: 20px;
  padding: 20px;
}

.detail-section-label {
  display: block;
  margin-bottom: 8px;
  color: #a1a1aa;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.7px;
}

.machine-image-box {
  width: 100%;
  height: 170px;
  border: 1px solid #e5e5e7;
  border-radius: 11px;
  background: #fafafa;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  position: relative;
}

.machine-image-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.machine-image-box.no-image {
  flex-direction: column;
  gap: 8px;
  color: #a1a1aa;
  font-size: 10px;
}

.no-image-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 800;
}

.image-error-text {
  display: none;
  color: #a1a1aa;
  font-size: 10px;
}

.machine-image-box.image-error img {
  display: none !important;
}

.machine-image-box.image-error .image-error-text {
  display: block;
}

.product-basic-details {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 10px;
  align-content: start;
}

.detail-mini-box {
  min-height: 70px;
  padding: 12px;
  border: 1px solid #eeeeef;
  border-radius: 10px;
  background: #fcfcfc;
}

.detail-mini-box span {
  display: block;
  margin-bottom: 5px;
  color: #a1a1aa;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.6px;
}

.detail-mini-box strong {
  color: #3f3f46;
  font-size: 12px;
  font-weight: 700;
  word-break: break-word;
}

.amount-mini-box {
  background: #fff7f7;
  border-color: #f0d8da;
}

.amount-mini-box strong {
  color: #b5121b;
}

/* ========================================
   PRODUCT SECTIONS
======================================== */

.product-section {
  padding: 18px 20px;
  border-top: 1px solid #eeeeef;
}

.product-section-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.product-section-heading::before {
  content: "";
  width: 3px;
  height: 15px;
  border-radius: 5px;
  background: #b5121b;
}

.product-section-heading span {
  color: #52525b;
  font-size: 9px;
  font-weight: 850;
  letter-spacing: 0.7px;
}

.description-content {
  padding: 13px 14px;
  border-radius: 9px;
  background: #fafafa;
  border: 1px solid #eeeeef;
}

.description-content p {
  margin: 0 0 7px;
  color: #52525b;
  font-size: 11px;
  line-height: 1.65;
  white-space: pre-wrap;
}

.description-content p:last-child {
  margin-bottom: 0;
}

.description-content .muted {
  color: #a1a1aa;
}

/* ========================================
   SPECIFICATIONS
======================================== */

.specifications-view {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.specification-view-row {
  min-height: 43px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 9px 11px;
  border: 1px solid #eeeeef;
  border-radius: 8px;
  background: #fafafa;
}

.spec-key {
  color: #71717a;
  font-size: 10px;
}

.spec-value {
  color: #27272a;
  font-size: 10px;
  font-weight: 700;
  text-align: right;
  word-break: break-word;
}

/* ========================================
   INCLUDED ITEMS
======================================== */

.included-view-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.included-view-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 11px;
  border: 1px solid #eeeeef;
  border-radius: 9px;
  background: #fafafa;
}

.included-number {
  width: 27px;
  height: 27px;
  flex-shrink: 0;
  border-radius: 7px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 800;
}

.included-view-content {
  flex: 1;
  min-width: 0;
}

.included-view-content strong {
  display: block;
  color: #3f3f46;
  font-size: 11px;
}

.included-view-content span {
  display: block;
  margin-top: 2px;
  color: #a1a1aa;
  font-size: 9px;
}

.included-qty {
  color: #71717a;
  font-size: 10px;
  white-space: nowrap;
}

.included-badge {
  padding: 4px 7px;
  border-radius: 5px;
  background: #fff0f1;
  color: #b5121b;
  font-size: 8px;
  font-weight: 800;
}

.saved-description-note {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin: 0 20px 18px;
  padding: 10px 12px;
  border-left: 3px solid #b5121b;
  border-radius: 0 7px 7px 0;
  background: #fff7f7;
}

.saved-description-note strong {
  color: #b5121b;
  font-size: 9px;
}

.saved-description-note span {
  color: #777;
  font-size: 9px;
}

/* ========================================
   TABLE
======================================== */

.items-table-wrapper {
  overflow-x: auto;
  border-top: 1px solid #eeeeef;
}

.items-table {
  width: 100%;
  min-width: 800px;
  border-collapse: collapse;
}

.items-table thead {
  background: #fafafa;
}

.items-table th {
  padding: 12px 18px;
  text-align: left;
  color: #71717a;
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  white-space: nowrap;
}

.items-table td {
  padding: 14px 18px;
  border-top: 1px solid #f0f0f1;
  color: #3f3f46;
  font-size: 12px;
  vertical-align: middle;
}

.items-table tbody tr:hover {
  background: #fffafa;
}

.item-number {
  color: #a1a1aa;
  font-size: 11px;
  font-weight: 700;
}

.item-product {
  display: flex;
  align-items: center;
  gap: 9px;
}

.item-avatar {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border-radius: 8px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
}

.item-product strong {
  display: block;
  color: #27272a;
  font-size: 12px;
  font-weight: 700;
}

.table-model {
  display: block;
  margin-top: 3px;
  color: #a1a1aa;
  font-size: 9px;
}

.quantity-badge {
  display: inline-flex;
  min-width: 27px;
  justify-content: center;
  padding: 5px 7px;
  border-radius: 5px;
  background: #f4f4f5;
  color: #52525b;
  font-size: 10px;
  font-weight: 700;
}

.amount-value {
  color: #b5121b;
  white-space: nowrap;
}

/* ========================================
   ADDITIONAL ITEMS
======================================== */

.additional-items-card {
  margin-bottom: 20px;
}

.additional-items-view {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.additional-item-view {
  display: grid;
  grid-template-columns: 34px 1fr auto;
  gap: 13px;
  align-items: center;
  padding: 13px;
  border: 1px solid #eeeeef;
  border-radius: 10px;
  background: #fcfcfc;
}

.additional-item-number {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
}

.additional-item-info {
  min-width: 0;
}

.additional-item-info strong {
  display: block;
  color: #3f3f46;
  font-size: 12px;
}

.additional-item-info span {
  display: block;
  margin-top: 3px;
  color: #71717a;
  font-size: 10px;
  line-height: 1.4;
}

.additional-item-meta {
  display: flex;
  align-items: center;
  gap: 18px;
}

.additional-item-meta > div {
  min-width: 70px;
}

.additional-item-meta span {
  display: block;
  color: #a1a1aa;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: 0.5px;
}

.additional-item-meta strong {
  display: block;
  margin-top: 3px;
  color: #3f3f46;
  font-size: 10px;
}

.additional-item-meta .additional-amount strong {
  color: #b5121b;
}

/* ========================================
   AMOUNT WORDS
======================================== */

.amount-words-card {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #fff7f7;
  border: 1px solid #eadde1;
  border-radius: 12px;
  padding: 15px 18px;
  margin-bottom: 20px;
}

.amount-words-icon {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 8px;
  background: #fff0f1;
  color: #b5121b;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 800;
}

.amount-words-card span {
  display: block;
  color: #a1a1aa;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.8px;
  margin-bottom: 3px;
}

.amount-words-card p {
  margin: 0;
  color: #3f3f46;
  font-size: 12px;
  font-weight: 650;
}

/* ========================================
   TEXT CARDS
======================================== */

.text-card {
  min-height: 170px;
}

.text-content {
  padding: 16px 21px 20px;
}

.text-content p {
  margin: 0 0 8px;
  color: #52525b;
  font-size: 12px;
  line-height: 1.65;
}

.text-content p:last-child {
  margin-bottom: 0;
}

.text-content .muted {
  color: #a1a1aa;
}

.bottom-grid {
  margin-bottom: 25px;
}

/* ========================================
   BOTTOM ACTIONS
======================================== */

.bottom-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding-top: 5px;
}

.bottom-actions > div {
  display: flex;
  align-items: center;
  gap: 9px;
}

/* ========================================
   LOADING
======================================== */

.loading-card,
.error-card {
  min-height: 400px;
  background: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 15px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 30px;
  box-sizing: border-box;
}

.loading-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid #f0dce3;
  border-top-color: #b5121b;
  border-radius: 50%;
  animation: quotation-spin 0.8s linear infinite;
  margin-bottom: 16px;
}

@keyframes quotation-spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-card h2,
.error-card h2 {
  margin: 0;
  color: #27272a;
  font-size: 18px;
}

.loading-card p,
.error-card p {
  color: #71717a;
  font-size: 13px;
  margin: 7px 0 18px;
}

.error-icon {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  background: #fee2e2;
  color: #b91c1c;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 800;
  margin-bottom: 15px;
}

/* ========================================
   EMPTY ITEMS
======================================== */

.empty-items {
  margin: 20px;
  padding: 30px;
  border: 1px dashed #d4d4d8;
  border-radius: 10px;
  text-align: center;
  color: #a1a1aa;
  font-size: 12px;
}

/* ========================================
   RESPONSIVE
======================================== */

@media (max-width: 1100px) {

  .view-page {
    padding: 22px;
  }

  .product-detail-body {
    grid-template-columns: 190px 1fr;
  }

  .additional-item-view {
    grid-template-columns: 34px 1fr;
  }

  .additional-item-meta {
    grid-column: 2;
    flex-wrap: wrap;
  }

}

@media (max-width: 1000px) {

  .view-header {
    align-items: flex-start;
    flex-direction: column;
  }

  .header-actions {
    width: 100%;
  }

  .header-actions .secondary-btn,
  .header-actions .pdf-btn {
    flex: 1;
  }

  .quotation-main-card {
    align-items: flex-start;
    flex-direction: column;
  }

  .quotation-dates {
    width: 100%;
  }

  .two-column-grid {
    grid-template-columns: 1fr;
  }

  .product-detail-body {
    grid-template-columns: 1fr;
  }

  .machine-image-box {
    max-width: 320px;
  }

}

@media (max-width: 700px) {

  .view-page {
    padding: 16px;
  }

  .title-row h1 {
    font-size: 24px;
  }

  .header-actions {
    flex-direction: column;
  }

  .header-actions .secondary-btn,
  .header-actions .pdf-btn {
    width: 100%;
  }

  .quotation-main-card {
    padding: 18px;
  }

  .quotation-dates {
    gap: 14px;
  }

  .date-divider {
    height: 30px;
  }

  .card-heading {
    padding: 16px;
  }

  .details-list {
    padding-left: 16px;
    padding-right: 16px;
  }

  .customer-profile {
    padding-left: 16px;
    padding-right: 16px;
  }

  .summary-list {
    padding-left: 16px;
    padding-right: 16px;
  }

  .product-details-container {
    padding: 12px;
  }

  .product-detail-header {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .model-badge {
    margin-left: 49px;
  }

  .product-detail-body {
    padding: 15px;
  }

  .product-basic-details {
    grid-template-columns: 1fr;
  }

  .specifications-view {
    grid-template-columns: 1fr;
  }

  .additional-item-view {
    grid-template-columns: 34px 1fr;
  }

  .additional-item-meta {
    grid-column: 2;
    display: grid;
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .bottom-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .bottom-actions > a {
    width: 100%;
  }

  .bottom-actions > div {
    flex-direction: column;
    width: 100%;
  }

  .bottom-actions .secondary-btn,
  .bottom-actions .pdf-btn {
    width: 100%;
  }

  .amount-words-card {
    align-items: flex-start;
  }

}

@media (max-width: 430px) {

  .quotation-main-left {
    align-items: flex-start;
  }

  .quotation-dates {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }

  .date-divider {
    width: 100%;
    height: 1px;
  }

  .detail-row {
    flex-direction: column;
    gap: 4px;
  }

  .detail-row strong {
    text-align: left;
  }

  .address-row strong {
    max-width: 100%;
  }

  .product-detail-header {
    gap: 9px;
  }

  .model-badge {
    margin-left: 0;
  }

  .product-section {
    padding: 15px;
  }

  .additional-item-meta {
    grid-template-columns: 1fr 1fr;
  }

}

`;

export default ViewQuotation;