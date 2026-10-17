import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./auth/session";
import { SpendLimitError } from "./usage";

/** Wrap a route handler: JSON errors with the right status codes. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<unknown>) {
  return async (...args: A) => {
    try {
      const out = await fn(...args);
      return out instanceof Response ? out : NextResponse.json(out);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof SpendLimitError) return NextResponse.json({ error: e.message, spent: e.spent, limit: e.limit }, { status: 402 });
      if (e instanceof ZodError) return NextResponse.json({ error: "Invalid request", issues: e.issues }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: (e as Error).message ?? "Server error" }, { status: 500 });
    }
  };
}
