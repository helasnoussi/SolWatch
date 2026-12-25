import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { newNonce, pageCsp } from "@/lib/csp";

const SESSION_PATHS = ["/dashboard", "/login", "/auth"];

/**
 * Sets a per-request nonce Content Security Policy on every response, and on
 * session pages refreshes the Supabase session cookie and guards /dashboard.
 *
 * Next.js reads the nonce from the request's CSP header and adds it to the
 * scripts it renders, so the same header goes on the request and the response.
 */
export async function proxy(request: NextRequest) {
  const csp = pageCsp(newNonce());
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };

  let response = next();
  const { pathname } = request.nextUrl;
  if (!SESSION_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return response;

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = next();
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && pathname.startsWith("/dashboard")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Everything but Next's own static files and optimized images.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
