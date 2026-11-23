import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth/token";
import { entryUrl, loginRequired } from "@/lib/auth/mode";

/**
 * Pages need a session. Without one, visitors go straight in as a guest (or to /login when
 * REQUIRE_LOGIN=1). API routes check for themselves and return JSON errors.
 */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Login is hidden, but still reachable for admins and invites at /login?admin=1.
  if (pathname === "/login" && !loginRequired() && !req.nextUrl.searchParams.has("admin")) return NextResponse.redirect(new URL("/", req.url));
  if (pathname === "/login") return NextResponse.next();
  const session = await verifySession(req.cookies.get(COOKIE)?.value);
  // Admin pages: anyone without an admin account goes to the visitors page, which opens with the
  // visits key (and needs no session, so no guest is created on the way).
  if (pathname.startsWith("/admin") && session?.role !== "admin") return NextResponse.redirect(new URL("/admin/visitors", req.url));
  // Keep the query too, so deep links to a tab (?tab=health) land on that tab.
  if (!session) return NextResponse.redirect(new URL(entryUrl(pathname + req.nextUrl.search), req.url));
  return NextResponse.next();
}

// /demo is public: a walkthrough made of screenshots and text, with no workspace data.
// /procurement-demo is public too: a fictional company's synthetic documents, nothing from a workspace.
// /revenue-gtm-demo likewise: a fictional sales team's synthetic records, answered in the browser.
// /arintra-demo is public: a made-up hospital's synthetic records, worked out at build time.
// /hevo-demo is public: a made-up company's synthetic records, worked out at build time.
// /show-ui-flaws is public: a design review made of screenshots and notes.
// /dummy is public: a one-page poster about AI context, made to be saved as an image.
// /admin/visitors checks for itself (the visits key, or an admin account), so it needs no session.
export const config = { matcher: ["/((?!api|setup|demo|dummy|show-ui-flaws|arintra-demo|hevo-demo|procurement-demo|revenue-gtm-demo|admin/visitors|_next|favicon.ico|images|.*\\.(?:png|svg|jpg|webp|ico)).*)"] };
