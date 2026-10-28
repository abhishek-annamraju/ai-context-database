import { cookies, headers } from "next/headers";
import { COOKIE, verifySession } from "@/lib/auth/token";
import { isSessionId, isViewId, recordVisit, visitorFrom } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** A page view, sent as a beacon from every page, with its own id and its tab's (see lib/client/track.ts). It never fails the page: always 204. */
export async function POST(req: Request) {
  try {
    const body = JSON.parse((await req.text()) || "{}") as { path?: unknown; referrer?: unknown; view?: unknown; session?: unknown; hidden?: unknown };
    const path = typeof body.path === "string" ? body.path : "";
    // Only real pages; the admin's own visits to the admin pages aren't counted.
    if (path.startsWith("/") && !path.startsWith("/admin") && !path.startsWith("/api")) {
      const session = await verifySession(cookies().get(COOKIE)?.value).catch(() => null);
      await recordVisit({
        ...visitorFrom(headers()), path, referrer: typeof body.referrer === "string" ? body.referrer : null, userId: session?.uid ?? null,
        viewId: isViewId(body.view) ? body.view : null, sessionId: isSessionId(body.session) ? body.session : null, hidden: body.hidden === true,
      });
    }
  } catch (e) {
    console.error("visit not recorded:", (e as Error).message);
  }
  return new Response(null, { status: 204 });
}
