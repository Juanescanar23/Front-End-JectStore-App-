import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { getStorefrontDefaultChannel } from "./storefront-default-channel";
import { getVerifiedExperienceContext } from "@/lib/storefront-experience/server";
import { canonicalExperienceHost, fetchStorefrontMoneyLocale } from "@/lib/storefront-experience/runtime";
import { storefrontMoneyLocale } from "@/utils/storefront-money";

/** Amounts remain untouched; their unit comes from the channel, never a preset. */
export const getStorefrontCurrencyCode = cache(async (): Promise<string> => {
  const experience = await getVerifiedExperienceContext();
  if (experience) return experience.currency;

  const channel = await getStorefrontDefaultChannel();
  const code = channel?.baseCurrency?.code;
  if (typeof code !== "string" || !/^[A-Z]{3}$/.test(code)) throw new Error("The channel currency is unavailable.");
  return code;
});

export const getStorefrontMoneyLocale = cache(async (): Promise<string | undefined> => {
  const experience = await getVerifiedExperienceContext();
  const verified = storefrontMoneyLocale(experience?.money_locale);
  if (verified) return verified;

  const incoming = await headers();
  const host = canonicalExperienceHost(incoming.get("host"));
  return storefrontMoneyLocale(await fetchStorefrontMoneyLocale(host));
});
