import { NextRequest, NextResponse } from "next/server";
import { buildContentSecurityPolicy, createNonce, isAndroidWebView } from "@/lib/csp";
import { createClient } from "@/utils/supabase/middleware";

export async function middleware(incoming: NextRequest) {
  const path = incoming.nextUrl.pathname;
  // APIs verify their own access and return data, not pages: no session refresh and no page CSP.
  if (path.startsWith("/api/") || path === "/auth/callback" || path === "/manifest.webmanifest") {
    return NextResponse.next({ request: incoming });
  }

  // Next.js reads the CSP from the request and puts its nonce on its own scripts; the layout
  // reads x-nonce for the scripts it writes itself.
  const nonce = createNonce();
  const csp = buildContentSecurityPolicy({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV === "development",
    allowInlineScripts: isAndroidWebView(incoming.headers.get("user-agent")),
  });
  const headers = new Headers(incoming.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const request = new NextRequest(incoming, { headers });

  // Public pages never need a session refresh.
  const response =
    path === "/" || path === "/display-camera" ||
    !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ? NextResponse.next({ request })
      : await createClient(request);
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|py|js|css|html)$).*)",
  ],
};
