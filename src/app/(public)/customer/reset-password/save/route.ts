import { NextResponse, type NextRequest } from "next/server";
import { experienceRequestAuthority } from "@/lib/storefront-experience/runtime";
import {
  decodePasswordProof, PASSWORD_LINK_PATH, PASSWORD_PROOF_COOKIE, privateLinkHeaders, scopedLinkCookie, storefrontCustomerLinksEnabled,
} from "@/utils/customer-links";
import { customerPasswordRules } from "@/utils/customer-password";
import { passwordLinkBinding, setStorefrontPassword } from "@/utils/server/customer-links";
import { privateLinkFailure } from "@/utils/server/customer-link-response";

export async function POST(request: NextRequest) {
  if (!storefrontCustomerLinksEnabled()) return new NextResponse(null, { status: 404, headers: privateLinkHeaders });
  const authority = experienceRequestAuthority(request.headers.get("host"));
  const origin = new URL(`${request.nextUrl.protocol}//${authority}`).origin;
  if (request.headers.get("origin") !== origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return new NextResponse(null, { status: 403, headers: privateLinkHeaders });
  }
  const proof = decodePasswordProof(request.cookies.get(PASSWORD_PROOF_COOKIE)?.value);
  if (!proof) return NextResponse.json("expired", { headers: privateLinkHeaders });

  const fields = await request.json().catch(() => null);
  if (fields?.binding !== passwordLinkBinding(proof)) return NextResponse.json("expired", { headers: privateLinkHeaders });
  const password = typeof fields?.password === "string" ? fields.password : "";
  const passwordConfirmation = typeof fields?.passwordConfirmation === "string" ? fields.passwordConfirmation : "";
  const rule = customerPasswordRules.validate(password);
  const passwordError = !password ? customerPasswordRules.required
    : password.length < customerPasswordRules.minLength.value ? customerPasswordRules.minLength.message
    : typeof rule === "string" ? rule : null;
  if (passwordError) {
    return NextResponse.json({ field: "password", message: passwordError }, { status: 422, headers: privateLinkHeaders });
  }
  if (password !== passwordConfirmation) {
    return NextResponse.json({
      field: "passwordConfirmation",
      message: passwordConfirmation ? "Las contraseñas no coinciden" : "Confirma tu contraseña",
    }, { status: 422, headers: privateLinkHeaders });
  }
  try {
    const saved = await setStorefrontPassword(proof, { password, passwordConfirmation });
    const response = NextResponse.json(saved ? "saved" : "expired", { headers: privateLinkHeaders });
    const cookie = scopedLinkCookie(PASSWORD_LINK_PATH, request.nextUrl.protocol === "https:");
    response.cookies.set(PASSWORD_PROOF_COOKIE, "", { ...cookie, maxAge: 0 });
    return response;
  } catch (error) {
    return privateLinkFailure(error);
  }
}
