"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { CheckoutLocations } from "@/utils/checkout-address-location";

const CheckoutLocationsContext = createContext<{
  locations: CheckoutLocations;
  locationsLoading: boolean;
  locationsError: boolean;
  retryLocations: () => void;
} | null>(null);

export function CheckoutLocationsProvider({ children }: { children: ReactNode }) {
  const [locations, setLocations] = useState<CheckoutLocations>({ countries: [], states: {} });
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch("/api/checkout/locations", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("locations-unavailable");
        const data = await response.json() as CheckoutLocations;
        if (!Array.isArray(data.countries) || data.countries.length === 0 || !data.states) throw new Error("locations-unavailable");
        if (active) { setLocations(data); setLocationsLoading(false); setLocationsError(false); }
      })
      .catch(() => {
        if (active) { setLocationsError(true); setLocationsLoading(false); }
      });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [locationAttempt]);

  function retryLocations() {
    setLocationsLoading(true);
    setLocationsError(false);
    setLocationAttempt((attempt) => attempt + 1);
  }

  return (
    <CheckoutLocationsContext.Provider value={{ locations, locationsLoading, locationsError, retryLocations }}>
      {children}
    </CheckoutLocationsContext.Provider>
  );
}

export function useCheckoutLocations() {
  const value = useContext(CheckoutLocationsContext);
  if (!value) throw new Error("Missing checkout location provider");
  return value;
}

export function useCheckoutStoreCountry(): string | null | undefined {
  const value = useContext(CheckoutLocationsContext);
  return value ? value.locations.storeCountry ?? null : undefined;
}
