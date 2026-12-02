import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./ProductList.css";
import { apiFetch as fetch } from "../services/api";
import { useAuth } from "../contexts/useAuth";
import { filterProducts } from "../utils/productFilters.js";

const PRODUCT_API = "http://localhost:5000/api/products";
const CATEGORY_API = "http://localhost:5000/api/categories";
const ATTACH_PRODUCT_CATEGORY_API =
  "http://localhost:5000/api/attach-product-categories";

const getCategoryName = (product, categories = []) => {
  if (product.category?.name) {
    return product.category.name;
  }
  if (product.categoryId) {
    const category = categories.find(
      (item) => Number(item.id) === Number(product.categoryId)
    );
    return category?.name || "General";
  }
  return "General";
};

function ProductList({
  productType = "MAIN",
  onEditAttachProduct,
}) {
  const navigate = useNavigate();
  const { isSuperAdmin } = useAuth();
  const isAttachProductList = productType === "ATTACH";

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [productSearch, setProductSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");

  // --------------------------------------------------
  // FETCH PRODUCTS
  // --------------------------------------------------

  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(PRODUCT_API);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || "Failed to fetch products"
        );
      }

      setProducts(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Fetch products error:", error);

      setError(
        error.message || "Failed to fetch products."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // --------------------------------------------------
  // FETCH CATEGORIES
  // --------------------------------------------------

  const fetchCategories = useCallback(async () => {
    try {
      const response = await fetch(
        isAttachProductList ? ATTACH_PRODUCT_CATEGORY_API : CATEGORY_API
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message || "Failed to fetch categories"
        );
      }

      setCategories(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error(
        "Fetch categories error:",
        error
      );
      setError(error.message || "Failed to fetch categories.");
    }
  }, [isAttachProductList]);

  // --------------------------------------------------
  // INITIAL LOAD
  // --------------------------------------------------

  useEffect(() => {
    fetchProducts();
    fetchCategories();
  }, [fetchProducts, fetchCategories]);

  // --------------------------------------------------
  // PRICE FORMAT
  // --------------------------------------------------

  const formatPrice = (price) => {
    return Number(price || 0).toLocaleString(
      "en-IN"
    );
  };

  // --------------------------------------------------
  // FILTER PRODUCTS
  // --------------------------------------------------

  const filteredProducts = useMemo(() => {
    return filterProducts(products, {
      productType: isAttachProductList ? "ATTACH" : "MAIN",
      categoryId: categoryFilter,
      search: productSearch,
      categories,
    });
  }, [
    products,
    categories,
    productSearch,
    categoryFilter,
    isAttachProductList,
  ]);

  // --------------------------------------------------
  // EDIT PRODUCT
  // --------------------------------------------------

  const handleEdit = (product) => {
    if (!product) return;

    navigate("/products", {
      state: {
        editProduct: product,
        productType: "MAIN",
      },
    });
  };

  const handleDuplicate = (product) => {
    if (!product) return;

    if (isAttachProductList) {
      navigate(`/attach-products/${product.id}/duplicate`, {
        state: { duplicateProduct: product },
      });
      return;
    }

    navigate("/products", {
      state: {
        duplicateProduct: product,
        productType: "MAIN",
      },
    });
  };

  // --------------------------------------------------
  // ADD PRODUCT
  // --------------------------------------------------

  const handleAddProduct = () => {
    if (isAttachProductList) {
      navigate("/attach-products/new");
      return;
    }

    navigate("/products", {
      state: {
        productType: "MAIN",
      },
    });
  };

  // --------------------------------------------------
  // DELETE PRODUCT
  // --------------------------------------------------

  const handleDelete = async (id) => {
    const confirmed = window.confirm(
      isAttachProductList
        ? "Delete this Attach Product? Products linked to Main Products must be detached first. Estimate snapshots will be preserved."
        : "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    try {
      setError("");
      setSuccess("");

      const response = await fetch(
        `${PRODUCT_API}/${id}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ||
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

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="product-list-page">

      {/* HEADER */}

      <div className="product-list-header">
        <div>
          <span className="page-eyebrow">
            PRODUCT MASTER
          </span>

          <h1>{isAttachProductList ? "Attach Products Master" : "Products"}</h1>

          <p>
            {isAttachProductList
              ? "Manage reusable machine attachments and power sources."
              : "Manage all saved machines and models."}
          </p>
        </div>

        {isSuperAdmin && <button
          type="button"
          className="add-product-btn"
          onClick={handleAddProduct}
        >
          <span>+</span>
          {isAttachProductList ? "Add Attach Product" : "Add Product"}
        </button>}
      </div>

      {/* ALERTS */}

      {error && (
        <div className="product-list-alert error">
          {error}

          <button
            type="button"
            onClick={() => setError("")}
          >
            ×
          </button>
        </div>
      )}

      {success && (
        <div className="product-list-alert success">
          {success}

          <button
            type="button"
            onClick={() => setSuccess("")}
          >
            ×
          </button>
        </div>
      )}

      {/* TOOLBAR */}

      <div className="product-list-toolbar">

        <div className="product-list-search">
          <span>⌕</span>

          <input
            type="text"
            value={productSearch}
            onChange={(e) =>
              setProductSearch(e.target.value)
            }
            placeholder="Search product, model, category or ID..."
          />

          {productSearch && (
            <button
              type="button"
              onClick={() =>
                setProductSearch("")
              }
              className="clear-search"
            >
              ×
            </button>
          )}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) =>
            setCategoryFilter(e.target.value)
          }
          className="category-filter"
        >
          <option value="">
            All Categories
          </option>

          {categories.map((category) => (
            <option
              key={category.id}
              value={category.id}
            >
              {category.name}
            </option>
          ))}
        </select>

        <div className="product-count">
          <strong>
            {filteredProducts.length}
          </strong>

          <span>
            {productSearch || categoryFilter
              ? ` / ${products.filter((product) =>
                  isAttachProductList
                    ? product.productType === "ATTACH"
                    : product.productType !== "ATTACH"
                ).length}`
              : " Products"}
          </span>
        </div>
      </div>

      {/* CONTENT */}

      <div className="product-list-card">

        {/* LOADING */}

        {loading ? (
          <div className="product-list-empty">
            <div className="product-loader" />

            <h3>
              Loading Products...
            </h3>

            <p>
              Please wait.
            </p>
          </div>

        ) : products.filter((product) =>
          isAttachProductList
            ? product.productType === "ATTACH"
            : product.productType !== "ATTACH"
        ).length === 0 ? (

          /* NO PRODUCTS */

          <div className="product-list-empty">

            <div className="empty-icon">
              P
            </div>

            <h3>
              {isAttachProductList ? "No Attach Products Yet" : "No Products Yet"}
            </h3>

            <p>
              {isAttachProductList
                ? "Add an Attach Product using the complete Product Form."
                : "Add your first machine from the Product Form."}
            </p>

            {isSuperAdmin && <button
              type="button"
              className="empty-add-btn"
              onClick={handleAddProduct}
            >
              {isAttachProductList ? "+ Add Attach Product" : "+ Add Product"}
            </button>}

          </div>

        ) : filteredProducts.length === 0 ? (

          /* NO SEARCH RESULTS */

          <div className="product-list-empty">

            <div className="empty-icon">
              ⌕
            </div>

            <h3>
              No Products Found
            </h3>

            <p>
              No product matches your current
              search or category filter.
            </p>

            <button
              type="button"
              className="empty-add-btn"
              onClick={() => {
                setProductSearch("");
                setCategoryFilter("");
              }}
            >
              Clear Filters
            </button>

          </div>

        ) : (

          /* PRODUCT TABLE */

          <div className="product-table-wrapper">

            <table className="products-table">

              <thead>
                <tr>
                  <th>#</th>
                  <th>Image</th>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Model</th>
                  <th>Included</th>
                  <th>Price</th>
                  {isSuperAdmin && <th>Actions</th>}
                </tr>
              </thead>

              <tbody>

                {filteredProducts.map(
                  (product, index) => (

                    <tr key={product.id}>

                      {/* INDEX */}

                      <td className="index-cell">
                        {String(
                          index + 1
                        ).padStart(2, "0")}
                      </td>

                      {/* IMAGE */}

                      <td>
                        {product.machineImage ? (
                          <div className="table-product-image">
                            <img
                              src={
                                product.machineImage
                              }
                              alt={
                                product.name ||
                                "Product"
                              }
                            />
                          </div>
                        ) : (
                          <div className="table-no-image">
                            —
                          </div>
                        )}
                      </td>

                      {/* PRODUCT */}

                      <td>
                        {isAttachProductList && isSuperAdmin ? (
                          <button
                            type="button"
                            className="table-product-name attach-product-name-button"
                            onClick={() => onEditAttachProduct(product)}
                          >
                            {product.name || "Unnamed Product"}
                          </button>
                        ) : (
                          <div className="table-product-name">
                            {product.name || "Unnamed Product"}
                          </div>
                        )}

                        {product.description && (
                          <div className="table-product-description">
                            {
                              product.description
                            }
                          </div>
                        )}
                      </td>

                      {/* CATEGORY */}

                      <td>
                        <span className="category-badge">
                          {getCategoryName(
                            product,
                            categories
                          )}
                        </span>
                      </td>

                      {/* MODEL */}

                      <td>
                        <span className="model-text">
                          {product.model ||
                            "—"}
                        </span>
                      </td>

                      {/* INCLUDED */}

                      <td>
                        <span className="included-count">
                          {Array.isArray(
                            product.includedItems
                          )
                            ? product
                                .includedItems
                                .length
                            : 0}
                        </span>
                      </td>

                      {/* PRICE */}

                      <td>
                        <strong className="product-price">
                          {product.priceEntered === false
                            ? "Not priced"
                            : `₹ ${formatPrice(product.price)}`}
                        </strong>
                      </td>

                      {/* ACTIONS */}

                      {isSuperAdmin && <td>
                        <div className="product-actions">

                          <button
                            type="button"
                            className="edit-product-btn"
                            onClick={() =>
                              isAttachProductList
                                ? onEditAttachProduct(product)
                                : handleEdit(product)
                            }
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            className="duplicate-product-btn"
                            onClick={() =>
                              handleDuplicate(product)
                            }
                          >
                            Duplicate
                          </button>

                          <button
                            type="button"
                            className="delete-product-btn"
                            onClick={() =>
                              handleDelete(
                                product.id
                              )
                            }
                          >
                            Delete
                          </button>

                        </div>
                      </td>}

                    </tr>

                  )
                )}

              </tbody>

            </table>

          </div>

        )}

      </div>

    </div>
  );
}

export default ProductList;