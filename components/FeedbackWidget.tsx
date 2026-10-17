"use client";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "./ui";

/** App feedback (not answer feedback): goes to the admin dashboard. */
export function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
  const page = usePathname();
  const send = async () => {
    await api("/api/feedback", { method: "POST", json: { kind: "app", message: msg, page } });
    setSent(true);
    setMsg("");
    setTimeout(() => (setOpen(false), setSent(false)), 1200);
  };
  return (
    <div className="fixed bottom-4 right-4 z-30">
      {open ? (
        <div className="w-72 rounded-xl border border-paper-line bg-white p-3 shadow-lg">
          <label htmlFor="app-feedback" className="text-sm font-medium">Feedback on this page</label>
          <textarea id="app-feedback" value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-paper-line p-2 text-sm" />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
            <Button variant="primary" disabled={!msg.trim()} onClick={send}>{sent ? "Thanks!" : "Send"}</Button>
          </div>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="rounded-full border border-paper-line bg-white px-3 py-1.5 text-xs text-ink-soft shadow-sm hover:text-ink">
          Feedback
        </button>
      )}
    </div>
  );
}
