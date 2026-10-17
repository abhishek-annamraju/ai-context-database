import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth/token";

/** Pages need a valid session; API routes check for themselves and return JSON errors. */
export async function middleware(req: NextRequest) {
  const session = await verifySession(req.cookies.get(COOKIE)?.value);
  const { pathname } = req.nextUrl;
  if (!session) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(pathname)}`, req.url));
  if (pathname.startsWith("/admin") && session.role !== "admin") return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.next();
}

export const config = { matcher: ["/((?!api|login|_next|favicon.ico|images|.*\\.(?:png|svg|jpg|webp|ico)).*)"] };
