const markets = {
  CO: { locale: "es-CO", callingCode: "+57", postcodeRequired: false },
  MX: { locale: "es-MX", callingCode: "+52", postcodeRequired: true },
  PE: { locale: "es-PE", callingCode: "+51", postcodeRequired: false },
  AR: { locale: "es-AR", callingCode: "+54", postcodeRequired: true },
  DO: { locale: "es-DO", callingCode: "+1", postcodeRequired: false },
  PA: { locale: "es-PA", callingCode: "+507", postcodeRequired: false },
  US: { locale: "en-US", callingCode: "+1", postcodeRequired: true },
  CA: { locale: "en-CA", callingCode: "+1", postcodeRequired: true },
  SV: { locale: "es-SV", callingCode: "+503", postcodeRequired: false },
  GT: { locale: "es-GT", callingCode: "+502", postcodeRequired: false },
};

export function storefrontMarket(country: unknown) {
  if (typeof country !== "string") return undefined;
  const code = country.trim().toUpperCase();
  return Object.hasOwn(markets, code) ? markets[code as keyof typeof markets] : undefined;
}
