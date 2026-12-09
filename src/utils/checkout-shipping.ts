export function shippingMethodLabel(value?: string): string {
  const title = value?.trim() ?? "";
  const [carrier, method, extra] = title.split(/\s+[–-]\s+/);
  return !extra && method === carrier ? carrier : title;
}
