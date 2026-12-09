type StorefrontMarket = {
  locale: string;
  callingCode: string;
  postcodeRequired: boolean;
  /** How buyers in this country call the first-level subdivision (with its article). */
  region: { label: string; article: "el" | "la" };
  /** National significant number lengths accepted for this country (without the calling code). */
  phoneDigits: readonly number[];
};

const markets: Record<string, StorefrontMarket> = {
  CO: { locale: "es-CO", callingCode: "+57", postcodeRequired: false, region: { label: "Departamento", article: "el" }, phoneDigits: [10] },
  MX: { locale: "es-MX", callingCode: "+52", postcodeRequired: true, region: { label: "Estado", article: "el" }, phoneDigits: [10, 11] },
  PE: { locale: "es-PE", callingCode: "+51", postcodeRequired: false, region: { label: "Departamento", article: "el" }, phoneDigits: [8, 9] },
  AR: { locale: "es-AR", callingCode: "+54", postcodeRequired: true, region: { label: "Provincia", article: "la" }, phoneDigits: [10, 11] },
  DO: { locale: "es-DO", callingCode: "+1", postcodeRequired: false, region: { label: "Provincia", article: "la" }, phoneDigits: [10] },
  PA: { locale: "es-PA", callingCode: "+507", postcodeRequired: false, region: { label: "Provincia", article: "la" }, phoneDigits: [7, 8] },
  US: { locale: "en-US", callingCode: "+1", postcodeRequired: true, region: { label: "Estado", article: "el" }, phoneDigits: [10] },
  CA: { locale: "en-CA", callingCode: "+1", postcodeRequired: true, region: { label: "Provincia", article: "la" }, phoneDigits: [10] },
  SV: { locale: "es-SV", callingCode: "+503", postcodeRequired: false, region: { label: "Departamento", article: "el" }, phoneDigits: [8] },
  GT: { locale: "es-GT", callingCode: "+502", postcodeRequired: false, region: { label: "Departamento", article: "el" }, phoneDigits: [8] },
};

export function storefrontMarket(country: unknown): StorefrontMarket | undefined {
  if (typeof country !== "string") return undefined;
  const code = country.trim().toUpperCase();
  return Object.hasOwn(markets, code) ? markets[code] : undefined;
}
