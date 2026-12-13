import { NextResponse, type NextRequest } from "next/server";

// Optimistic gate only: real verification happens in requireUser() on the
// server, so a forged cookie never reaches data.
const PUBLIC = ["/login", "/register", "/offline.html", "/manifest.webmanifest", "/sw.js"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasSession = req.cookies.has("session");
  const isPublic = PUBLIC.some((p) => pathname === p);
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (!hasSession && !isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }
  if (hasSession && isAuthPage) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|icons/|.*\\.(?:png|svg|jpg|ico|webp)$).*)"],
};
