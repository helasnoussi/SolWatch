import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

/** Email link types the sign-in emails can carry (magic link, signup confirmation). */
const EMAIL_TYPES: EmailOtpType[] = ["email", "magiclink", "signup"];

/**
 * Magic-link landing.
 *
 * `token_hash` (current email templates): verified on the server, so the link
 * works in any browser or device, including a phone that did not ask for it.
 * `code` (older emails, PKCE): only works in the browser that asked for the link.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const code = params.get("code");
  const supabase = await createSupabaseServer();

  if (tokenHash && type && EMAIL_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(new URL("/dashboard", request.url));
    console.error("Magic link (token_hash) failed:", error.message);
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/dashboard", request.url));
    console.error("Magic link (code) failed:", error.message);
  }
  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
