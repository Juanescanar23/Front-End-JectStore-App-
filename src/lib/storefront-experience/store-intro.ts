import type { NextStoreIntroSettings } from "./document";

/** The existing public fallback, now also editable through typed sections. */
export const STORE_INTRO_DEFAULTS: Readonly<NextStoreIntroSettings> = Object.freeze({
  eyebrow: "Tienda online",
  heading: "Bienvenido a nuestra tienda",
  body: "Mira el catálogo y compra en pocos pasos.",
  primary_label: "Ver catálogo",
  primary_url: "/search",
  secondary_label: "Ingresar",
  secondary_url: "/customer/login",
});
