"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/client/api";
import { Button, ErrorNote } from "@/components/ui";

function LoginInner() {
  const router = useRouter();
  const next = useSearchParams().get("next") || "/";
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [form, setForm] = useState({ email: "", password: "", name: "", code: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const go = async (path: string, json?: unknown) => {
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST", json: json ?? {} });
      router.replace(next.startsWith("/") ? next : "/");
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof typeof form, label: string, type = "text", auto?: string) => (
    <label className="block text-sm">
      <span className="text-ink-soft">{label}</span>
      <input type={type} autoComplete={auto} required value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="mt-1 w-full rounded-lg border border-paper-line bg-white px-3 py-2" />
    </label>
  );
  return (
    <main className="grid min-h-screen place-items-center bg-paper-card px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <img src="/images/logo.svg" alt="" className="mx-auto h-12 w-12" />
          <h1 className="mt-3 font-serif text-3xl font-semibold">AI Context Database</h1>
          <p className="mt-1 text-ink-soft">A memory for what business data means.</p>
        </div>
        <div className="rounded-2xl border border-paper-line bg-white p-6 shadow-sm">
          <div className="mb-4 flex gap-1 rounded-lg bg-paper p-1 text-sm" role="tablist">
            {(["login", "signup"] as const).map((m) => (
              <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`flex-1 rounded-md py-1.5 ${mode === m ? "bg-white shadow-sm" : "text-ink-soft"}`}>
                {m === "login" ? "Sign in" : "Use an invite"}
              </button>
            ))}
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (mode === "login") go("/api/auth/login", { email: form.email, password: form.password });
              else go("/api/auth/signup", form);
            }}
          >
            {mode === "signup" && field("code", "Invite code", "text", "off")}
            {mode === "signup" && field("name", "Your name", "text", "name")}
            {field("email", "Email", "email", "email")}
            {field("password", "Password", "password", mode === "login" ? "current-password" : "new-password")}
            <ErrorNote error={error} />
            <Button type="submit" variant="primary" className="w-full" disabled={busy}>
              {mode === "login" ? "Sign in" : "Create account"}
            </Button>
          </form>
          <div className="my-4 flex items-center gap-3 text-xs text-ink-faint"><span className="h-px flex-1 bg-paper-line" />or<span className="h-px flex-1 bg-paper-line" /></div>
          <Button className="w-full" disabled={busy} onClick={() => go("/api/auth/guest")}>Continue as guest</Button>
          <p className="mt-3 text-center text-xs text-ink-faint">Accounts are invite-only. Guests get a small AI budget and their own workspace.</p>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
