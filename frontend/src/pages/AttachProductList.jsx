import { useNavigate } from "react-router-dom";
import ProductList from "./ProductList";

export default function AttachProductList() {
  const navigate = useNavigate();

  const handleEditAttachProduct = (product) => {
    if (!product?.id) return;

    navigate(`/attach-products/${product.id}/edit`, {
      state: { attachProductForEdit: product },
    });
  };

  return (
    <ProductList
      productType="ATTACH"
      onEditAttachProduct={handleEditAttachProduct}
    />
  );
}
