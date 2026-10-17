import fs from "node:fs";
import path from "node:path";
import { pool } from ".";
import { hashPassword } from "../auth/password";

export async function migrate() {
  const sql = fs.readFileSync(path.join(process.cwd(), "lib", "db", "schema.sql"), "utf8");
  await pool().query(sql);
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    await pool().query(
      `INSERT INTO users (email, name, password_hash, role) VALUES ($1, 'Admin', $2, 'admin') ON CONFLICT (email) DO NOTHING`,
      [email.toLowerCase(), hashPassword(password)],
    );
  }
}
