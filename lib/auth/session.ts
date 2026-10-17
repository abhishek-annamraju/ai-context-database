/** Server-side session helpers for route handlers and server components. */
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { one, q } from "../db";
import { hashPassword, verifyPassword } from "./password";
import { COOKIE, MAX_AGE_S, signSession, verifySession } from "./token";

export interface User { id: string; email: string | null; name: string; role: "admin" | "member" | "guest"; limit_usd: number | null; disabled: boolean }

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function currentUser(): Promise<User | null> {
  const p = await verifySession(cookies().get(COOKIE)?.value);
  if (!p) return null;
  const u = await one<User>("SELECT id, email, name, role, limit_usd, disabled FROM users WHERE id = $1", [p.uid]);
  if (!u || u.disabled) return null;
  return u;
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Please sign in.");
  return u;
}

export async function requireAdmin(): Promise<User> {
  const u = await requireUser();
  if (u.role !== "admin") throw new HttpError(403, "Admins only.");
  return u;
}

export async function startSession(u: Pick<User, "id" | "role">) {
  const token = await signSession({ uid: u.id, role: u.role });
  cookies().set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: MAX_AGE_S });
  await q("UPDATE users SET last_seen_at = now() WHERE id = $1", [u.id]);
}

export function endSession() {
  cookies().delete(COOKIE);
}

export async function login(email: string, password: string): Promise<User> {
  const u = await one<User & { password_hash: string }>("SELECT * FROM users WHERE email = $1", [email.trim().toLowerCase()]);
  if (!u || u.disabled || !verifyPassword(password, u.password_hash)) throw new HttpError(401, "Wrong email or password.");
  return u;
}

export async function signup(code: string, email: string, name: string, password: string): Promise<User> {
  if (password.length < 8) throw new HttpError(400, "Use at least 8 characters for the password.");
  const invite = await one<{ code: string; email: string | null; used_by: string | null }>("SELECT code, email, used_by FROM invites WHERE code = $1", [code.trim()]);
  if (!invite || invite.used_by) throw new HttpError(400, "That invite code is not valid.");
  if (invite.email && invite.email.toLowerCase() !== email.trim().toLowerCase()) throw new HttpError(400, "That invite is for a different email address.");
  const exists = await one("SELECT 1 FROM users WHERE email = $1", [email.trim().toLowerCase()]);
  if (exists) throw new HttpError(400, "An account with that email already exists.");
  const u = await one<User>(
    "INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, 'member') RETURNING id, email, name, role, limit_usd, disabled",
    [email.trim().toLowerCase(), name.trim() || email.split("@")[0], hashPassword(password)],
  );
  await q("UPDATE invites SET used_by = $2, used_at = now() WHERE code = $1", [invite.code, u!.id]);
  return u!;
}

export async function createGuest(): Promise<User> {
  const name = `Guest ${crypto.randomBytes(2).toString("hex")}`;
  return (await one<User>("INSERT INTO users (name, role) VALUES ($1, 'guest') RETURNING id, email, name, role, limit_usd, disabled", [name]))!;
}

export async function createInvite(by: string, email?: string | null): Promise<string> {
  const code = crypto.randomBytes(6).toString("base64url");
  await q("INSERT INTO invites (code, email, created_by) VALUES ($1, $2, $3)", [code, email?.trim().toLowerCase() || null, by]);
  return code;
}
