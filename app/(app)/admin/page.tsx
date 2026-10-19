"use client";
import { useState } from "react";
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/client/api";
import { useApi } from "@/lib/client/useApi";

interface UserRow { id: string; email: string | null; name: string; role: string; limit_usd: number | null; disabled: boolean; spent_usd: number; calls: number; input_tokens: number; output_tokens: number; cache_read_tokens: number; last_seen_at: string | null }
interface Overview {
  users: UserRow[]; totals: { cost_usd: number; calls: number; cache_read_tokens: number; input_tokens: number };
  byPurpose: { purpose: string; model: string; calls: number; cost_usd: number }[];
  feedback: { id: number; kind: string; question: string; rating: number | null; hint: string | null; created_at: string; name: string }[];
  invites: { code: string; email: string | null; used_at: string | null; created_at: string }[];
  evalCandidates: { question: string; source: string; created_at: string }[];
}

export default function AdminPage() {
  const { data, error, reload } = useApi<Overview>("/api/admin");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const invite = async () => {
    const r = await api<{ code: string }>("/api/admin", { method: "POST", json: { action: "invite", email } });
    setCode(r.code);
    setEmail("");
    reload();
  };
  const setLimit = async (u: UserRow, limit: number | null, disabled?: boolean) => {
    await api("/api/admin", { method: "POST", json: { action: "limit", userId: u.id, limit, disabled } });
    reload();
  };
  return (
    <>
      <PageHeader title="Admin" intro="Accounts, invites, AI usage with cost estimates, spending limits, and feedback.">
        <a href="/admin/visitors" className="inline-flex min-h-[40px] items-center rounded-xl border border-paper-line bg-white px-3 text-sm font-medium text-brand-deep hover:bg-brand-soft">Visitors →</a>
      </PageHeader>
      <ErrorNote error={error} />
      {!data ? <Spinner /> : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="AI spend (est.)" value={`$${Number(data.totals.cost_usd).toFixed(2)}`} />
            <Stat label="AI calls" value={data.totals.calls} />
            <Stat label="Cache hit tokens" value={data.totals.cache_read_tokens.toLocaleString()} hint={data.totals.input_tokens ? `${Math.round((data.totals.cache_read_tokens / (data.totals.cache_read_tokens + data.totals.input_tokens)) * 100)}% of input` : undefined} />
            <Stat label="People" value={data.users.length} hint={`${data.users.filter((u) => u.role === "guest").length} guests`} />
          </div>
          <Card className="mt-5" title="Invite someone">
            <form className="flex flex-wrap gap-2" onSubmit={(e) => (e.preventDefault(), invite())}>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email (optional — locks the invite to it)" className="flex-1 rounded-lg border border-paper-line px-3 py-2 text-sm" />
              <Button type="submit" variant="primary">Create invite</Button>
            </form>
            {code && <p className="mt-2 text-sm">Invite code: <code className="rounded bg-paper px-2 py-0.5 font-semibold">{code}</code></p>}
          </Card>
          <Card className="mt-5" title="People & spending limits">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-ink-faint"><tr><th className="py-1">Person</th><th>Role</th><th>Spent</th><th>Calls</th><th>Limit (USD)</th><th /></tr></thead>
                <tbody>
                  {data.users.map((u) => (
                    <tr key={u.id} className="border-t border-paper-line">
                      <td className="py-1.5">{u.name}<div className="text-xs text-ink-faint">{u.email ?? "guest"}</div></td>
                      <td><Badge tone={u.role === "admin" ? "brand" : "neutral"}>{u.role}</Badge>{u.disabled && <Badge tone="bad" className="ml-1">disabled</Badge>}</td>
                      <td className="tabular-nums">${Number(u.spent_usd).toFixed(3)}</td>
                      <td>{u.calls}</td>
                      <td>
                        <input aria-label={`Limit for ${u.name}`} defaultValue={u.limit_usd ?? ""} placeholder="default" className="w-24 rounded border border-paper-line px-2 py-1"
                          onBlur={(e) => setLimit(u, e.target.value === "" ? null : Number(e.target.value))} />
                      </td>
                      <td>{u.role !== "admin" && <Button variant="ghost" onClick={() => setLimit(u, u.limit_usd, !u.disabled)}>{u.disabled ? "Enable" : "Disable"}</Button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card title="Spend by purpose">
              {data.byPurpose.length ? data.byPurpose.map((p) => <div key={p.purpose + p.model} className="flex justify-between border-t border-paper-line py-1 text-sm"><span>{p.purpose} <span className="text-ink-faint">({p.model})</span></span><span>{p.calls} · ${Number(p.cost_usd).toFixed(3)}</span></div>) : <p className="text-sm text-ink-soft">No AI calls yet.</p>}
            </Card>
            <Card title="Invites">
              {data.invites.map((i) => <div key={i.code} className="flex justify-between border-t border-paper-line py-1 text-sm"><code>{i.code}</code><span className="text-ink-soft">{i.email ?? "any email"} · {i.used_at ? "used" : "open"}</span></div>)}
            </Card>
          </div>
          <Card className="mt-5" title="Feedback">
            {data.feedback.map((f) => (
              <div key={f.id} className="border-t border-paper-line py-2 text-sm">
                <Badge tone={f.kind === "app" ? "brand" : f.rating && f.rating > 0 ? "ok" : "bad"}>{f.kind === "app" ? "app" : f.rating && f.rating > 0 ? "right" : "wrong"}</Badge> <span className="font-medium">{f.name}</span> <span className="text-ink-faint">{new Date(f.created_at).toLocaleString()}</span>
                <div>{f.question}</div>{f.hint && <div className="text-ink-soft">hint: {f.hint}</div>}
              </div>
            ))}
          </Card>
          <Card className="mt-5" title="Eval set candidates (from Step 1)">
            {data.evalCandidates.map((c, i) => <div key={i} className="border-t border-paper-line py-1 text-sm">{c.question} <span className="text-ink-faint">· {c.source}</span></div>)}
          </Card>
        </>
      )}
    </>
  );
}
