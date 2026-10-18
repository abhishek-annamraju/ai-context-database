import { NextResponse } from "next/server";
import { setupStatus } from "@/lib/setup";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await setupStatus());
  } catch (e) {
    return NextResponse.json({ ok: false, checks: [{ id: "error", ok: false, label: "Setup check failed", detail: String((e as Error).message).slice(0, 200) }] });
  }
}
