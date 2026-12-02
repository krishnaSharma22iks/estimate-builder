const getCategoryId = (product) =>
  product?.categoryId ?? product?.category?.id ?? "";

const getCategoryName = (product, categories) => {
  if (typeof product?.category === "string") return product.category;
  if (product?.category?.name) return product.category.name;
  return categories.find(
    (category) => Number(category.id) === Number(product?.categoryId)
  )?.name || "";
};

export const filterProducts = (
  products,
  { productType, categoryId = "", search = "", categories = [] } = {}
) => {
  const query = String(search).trim().toLowerCase();
  return (Array.isArray(products) ? products : []).filter((product) => {
    if (
      productType === "ATTACH" &&
      product.productType !== "ATTACH"
    ) {
      return false;
    }
    if (
      productType === "MAIN" &&
      product.productType === "ATTACH"
    ) {
      return false;
    }
    if (
      categoryId &&
      String(getCategoryId(product)) !== String(categoryId)
    ) {
      return false;
    }
    if (!query) return true;
    return [
      product.name,
      product.model,
      product.description,
      product.id,
      getCategoryName(product, categories),
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query));
  });
};
