import { NextResponse } from "next/server";
import { createGuest, currentUser, startSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** Starts a guest session (if there isn't one) and goes straight to the app. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = url.searchParams.get("next") || "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/api/") ? raw : "/";
  try {
    if (!(await currentUser())) await startSession(await createGuest());
  } catch (e) {
    // Usually configuration (database or SESSION_SECRET): show what's missing instead of a bare 500.
    console.error("auto sign-in failed:", e);
    return NextResponse.redirect(new URL("/setup", url));
  }
  return NextResponse.redirect(new URL(next, url));
}
