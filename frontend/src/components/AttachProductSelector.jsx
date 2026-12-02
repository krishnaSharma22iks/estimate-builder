import { useMemo, useState } from "react";
import "./AttachProductSelector.css";
import { filterProducts } from "../utils/productFilters.js";

const getCategoryId = (product) =>
  product?.categoryId ?? product?.category?.id ?? "";

const getCategoryName = (product) =>
  typeof product?.category === "string"
    ? product.category
    : product?.category?.name || "";

export default function AttachProductSelector({
  products = [],
  categories = [],
  onAttach,
}) {
  const [categoryId, setCategoryId] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");

  const categoryOptions = useMemo(() => {
    const options = new Map();
    categories.forEach((category) => {
      if (typeof category === "string") {
        const matchingProduct = products.find(
          (product) => getCategoryName(product) === category
        );
        const id = matchingProduct
          ? String(getCategoryId(matchingProduct))
          : category;
        options.set(id, { id, name: category });
      } else if (category?.id !== undefined && category?.name) {
        options.set(String(category.id), {
          id: String(category.id),
          name: category.name,
        });
      }
    });
    products.forEach((product) => {
      const id = getCategoryId(product);
      const name = getCategoryName(product);
      if (id !== "" && name) {
        options.set(String(id), { id: String(id), name });
      }
    });
    return Array.from(options.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [categories, products]);

  const filteredProducts = useMemo(
    () =>
      filterProducts(products, {
        productType: "ATTACH",
        categoryId,
        search,
      }),
    [products, categoryId, search]
  );

  return (
    <div className="attach-product-selector">
      <label>
        Attachment category
        <select
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
            setSelectedId("");
          }}
        >
          <option value="">All categories</option>
          {categoryOptions.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Search attachments
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setSelectedId("");
          }}
          placeholder="Search name, model or ID"
        />
      </label>
      <label>
        Attach product
        <select
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
        >
          <option value="">Select an Attach Product</option>
          {filteredProducts.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
              {product.model ? ` — ${product.model}` : ""}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!selectedId}
        onClick={() => {
          const product = filteredProducts.find(
            (item) => String(item.id) === String(selectedId)
          );
          if (product) {
            onAttach(product);
            setSelectedId("");
          }
        }}
      >
        Attach
      </button>
    </div>
  );
}
