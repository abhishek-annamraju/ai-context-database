import crypto from "node:crypto";

const N = 16384;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32, { N });
  return `scrypt$${N}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [algo, n, salt, key] = stored.split("$");
  if (algo !== "scrypt") return false;
  const expected = Buffer.from(key, "base64");
  const got = crypto.scryptSync(password, Buffer.from(salt, "base64"), expected.length, { N: Number(n) });
  return crypto.timingSafeEqual(expected, got);
}
