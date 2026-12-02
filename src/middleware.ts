import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/utils/supabase/middleware";
import { detectAppShell, shellRedirect } from "@/lib/app-shell";

export function middleware(request: NextRequest) {
  // APIs verify their own access. Public pages/media never need a session refresh.
  const path = request.nextUrl.pathname;
  // Приложение ученика не показывает учительские страницы, приложение преподавателя — редактор.
  const toShellHome = shellRedirect(detectAppShell(request.headers.get("user-agent")), path);
  if (toShellHome) return NextResponse.redirect(new URL(toShellHome, request.url));
  if (path.startsWith("/api/") || path === "/" || path === "/display-camera" || path === "/auth/callback" || path === "/manifest.webmanifest") {
    return NextResponse.next({ request });
  }
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  ) {
    return NextResponse.next({ request });
  }

  return createClient(request);
}

export const config = {
  runtime: "nodejs",
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|py|js|css|html)$).*)",
  ],
};
