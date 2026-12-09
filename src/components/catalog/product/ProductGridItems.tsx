import { getProductImageUrl } from "@/utils/constants";
import { ProductCard } from "./ProductCard";

export default function ProductGridItems({
  products,
}: {
  products: any;
}) {
  return products.map((product: any, index: number) => {
    const imageUrl = getProductImageUrl(product);
    const currency = product?.priceHtml?.currencyCode || undefined;
    return (
      <ProductCard
        key={index}
        currency={currency}
        imageUrl={imageUrl || ""}
        price={product?.price}
        storefrontPrice={product?.storefrontPrice}
        product={product}
      />
    );
  });
}
