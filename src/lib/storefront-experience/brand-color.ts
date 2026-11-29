export const DEFAULT_STOREFRONT_BRAND = "#C6F432";

export function storefrontBrandColor(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) && value.length === 7
    ? value.toUpperCase()
    : null;
}

export function storefrontBrandStyle(value: unknown) {
  const color = storefrontBrandColor(value);
  if (!color) return undefined;

  const luminance = [0.2126, 0.7152, 0.0722].reduce((sum, weight, index) => {
    const component = Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    const linear = component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
    return sum + weight * linear;
  }, 0);

  return {
    "--sf-brand": color,
    "--sf-brand-content": luminance > 0.179 ? "#000000" : "#FFFFFF",
  };
}
