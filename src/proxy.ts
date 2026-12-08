import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, readSessionUserId } from "@/lib/session";
import { randomBytes } from "crypto";
import { publicOrigin, safeLocalPath } from "@/lib/redirects";
import { csrfTokensMatch } from "@/lib/csrf";

const PUBLIC_PATHS = [
  "/user-guidelines",
  // About & Privacy: linked from the login page and required to be public for
  // anyone reading the privacy policy. Static content only.
  "/about",
  "/login",
  // Request an account: saves a PENDING account only (src/lib/account-request.ts).
  "/request-account",
  "/api/account-requests",
  // The 3D bookshelf must be publicly browsable — only the desk (login,
  // /api/*) requires authentication.
  "/shelf",
  // Public catalog search (OPAC): titles, shelf locations, availability only.
  "/catalog",
  "/api/auth/login",
  // Public read-only feed for the 3D bookshelf app (copy counts only).
  "/api/shelf-availability",
  "/api/auth/logout",
  // Scheduled invocations carry no session cookie. These routes authenticate
  // themselves with CRON_SECRET instead.
  "/api/cron",
  // Liveness probe for Render's healthCheckPath (no data, no secrets).
  "/api/health",
];

// Mutating requests must originate from our own site (CSRF defense).
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_COOKIE = "csrf_token";
const CSRF_HEADER = "x-csrf-token";

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser clients (curl, cron) send no Origin
  try {
    const host = request.headers.get("host");
    const originHost = new URL(origin).host;
    // Allow same-origin OR an explicitly configured bookshelf origin.
    // No hardcoded production domains: staging must configure its own.
    const configured = (process.env.NEXT_PUBLIC_SHELF_ORIGIN ?? "").trim();
    let allowedHost = "";
    if (configured) {
      try { allowedHost = new URL(configured).host; } catch { allowedHost = ""; }
    }
    return originHost === host || (allowedHost !== "" && originHost === allowedHost);
  } catch {
    return false;
  }
}


function generateCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

function setCsrfCookie(response: NextResponse, token: string) {
  response.cookies.set(CSRF_COOKIE, token, {
    httpOnly: false,  // Allow JavaScript to read CSRF token for API calls
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // CSRF guard: reject cross-origin browser mutations before anything runs.
  if (
    MUTATING_METHODS.has(request.method) &&
    pathname.startsWith("/api/") &&
    !sameOrigin(request)
  ) {
    return NextResponse.json(
      { error: "This request came from another website, so it was stopped." },
      { status: 403 }
    );
  }

  // CSRF double-submit cookie validation for mutating API requests
  // Exempt login/logout endpoints - they need to work without prior CSRF token
  const csrfExemptPaths = ["/api/auth/login", "/api/auth/logout"];
  const isCsrfExempt = csrfExemptPaths.some((p) => pathname === p || pathname.startsWith(p + "/"));

  if (
    MUTATING_METHODS.has(request.method) &&
    pathname.startsWith("/api/") &&
    !isCsrfExempt
  ) {
    const headerToken = request.headers.get(CSRF_HEADER);
    const cookieToken = request.cookies.get(CSRF_COOKIE)?.value;
    if (!csrfTokensMatch(headerToken, cookieToken)) {
      return NextResponse.json(
        { error: "This page is out of date. Refresh the page and try again." },
        { status: 403 }
      );
    }
  }

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const userId = await readSessionUserId(token);

  // The public home page is the 3D bookshelf. Signed-in people get their
  // dashboard at "/" as before; the address bar keeps showing "/".
  // One public address for the bookshelf: visitors on /shelf go to "/".
  if (!userId && pathname === "/shelf") {
    return NextResponse.redirect(new URL("/", publicOrigin(request.headers, request.url)), 308);
  }

  if (!userId && pathname === "/") {
    const shelf = request.nextUrl.clone();
    shelf.pathname = "/shelf";
    return NextResponse.rewrite(shelf);
  }

  if (!userId && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    // Behind Render's proxy request.url is the internal origin; redirect to
    // the address the visitor used (see src/lib/redirects.ts).
    const loginUrl = new URL("/login", publicOrigin(request.headers, request.url));
    loginUrl.searchParams.set("next", safeLocalPath(pathname + request.nextUrl.search));
    return NextResponse.redirect(loginUrl);
  }

  // Already signed in: go where the link was heading (?next=), else home.
  if (userId && pathname === "/login") {
    const wanted = safeLocalPath(request.nextUrl.searchParams.get("next") ?? "/");
    const next = wanted.startsWith("/login") ? "/" : wanted;
    return NextResponse.redirect(new URL(next, publicOrigin(request.headers, request.url)));
  }

  // Set CSRF token cookie on safe responses for browser clients
  const response = NextResponse.next();
  if (request.method === "GET" && !pathname.startsWith("/api/")) {
    const existingToken = request.cookies.get(CSRF_COOKIE)?.value;
    if (!existingToken) {
      setCsrfCookie(response, generateCsrfToken());
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
