import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth/session";
import { handle } from "@/lib/http";
import { KEY_COOKIE, KEY_MAX_AGE_S, cookieGrants, keyMatches, keyToken, visitorsView, visitsKey } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** The key's cookie, or an admin account. */
async function canView() {
  if (cookieGrants(cookies().get(KEY_COOKIE)?.value)) return true;
  const u = await currentUser().catch(() => null);
  return u?.role === "admin";
}

export const GET = handle(async (req: Request) => {
  if (!(await canView())) return NextResponse.json({ locked: true, keyOn: !!visitsKey() }, { status: 401 });
  const days = Number(new URL(req.url).searchParams.get("days") ?? 7) || 7;
  return visitorsView(days);
});

/** Unlock with the key: a short-lived, httpOnly cookie. */
export const POST = handle(async (req: Request) => {
  const { key } = z.object({ key: z.string().max(200) }).parse(await req.json());
  if (!visitsKey()) return NextResponse.json({ error: "Key access is off: set VISITS_KEY on the server." }, { status: 403 });
  if (!keyMatches(key)) {
    await new Promise((r) => setTimeout(r, 600)); // slows down guessing
    return NextResponse.json({ error: "Wrong key." }, { status: 401 });
  }
  cookies().set(KEY_COOKIE, keyToken(visitsKey()!), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: KEY_MAX_AGE_S });
  return { ok: true };
});

/** Lock: forget the key on this browser. */
export const DELETE = handle(async () => {
  cookies().delete(KEY_COOKIE);
  return { ok: true };
});
