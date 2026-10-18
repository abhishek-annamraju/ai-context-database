import { handle } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { sourceRaw } from "@/lib/services";

export const dynamic = "force-dynamic";

/** The file itself: images show inline, `?download=1` saves it. */
export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const url = new URL(req.url);
  const f = await sourceRaw(u.id, url.searchParams.get("uri") ?? "");
  const disposition = url.searchParams.has("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(f.bytes), {
    headers: {
      "content-type": f.mime,
      "content-disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "cache-control": "private, max-age=300",
    },
  });
});
