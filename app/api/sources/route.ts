import { handle } from "@/lib/http";
import { HttpError, requireUser } from "@/lib/auth/session";
import { deleteUpload, sourcePreview, sourcesView, uploadFile } from "@/lib/services";

export const dynamic = "force-dynamic";
// The first visit on a fresh database loads the demo data.
export const maxDuration = 300;

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const uri = new URL(req.url).searchParams.get("uri");
  return uri ? sourcePreview(u.id, uri) : sourcesView(u.id);
});

/** "Files": upload one file from the browser (multipart form, field "file"). */
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose a file to upload.");
  return uploadFile(u.id, file.name, file.type, new Uint8Array(await file.arrayBuffer()));
});

export const DELETE = handle(async (req: Request) => {
  const u = await requireUser();
  return deleteUpload(u.id, Number(new URL(req.url).searchParams.get("id")) || 0);
});
