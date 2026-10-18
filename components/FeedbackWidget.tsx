"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { Icon } from "./Icon";
import { Button, cx } from "./ui";

/** App feedback (not answer feedback): goes to the admin dashboard. Sits in the sticky top bar, so it's always in reach. */
export function FeedbackWidget({ inline = false }: { inline?: boolean }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
  const page = usePathname();
  const toggle = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const id = inline ? "app-feedback-m" : "app-feedback";

  useEffect(() => {
    if (!open) return;
    box.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const close = () => {
    setOpen(false);
    toggle.current?.focus();
  };
  const send = async () => {
    await api("/api/feedback", { method: "POST", json: { kind: "app", message: msg, page } });
    setSent(true);
    setMsg("");
    setTimeout(() => (setOpen(false), setSent(false)), 1200);
  };
  return (
    <div className={inline ? "mt-3 border-t border-paper-line pt-3" : "relative"}>
      <button
        ref={toggle}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => (open ? close() : setOpen(true))}
        className={inline ? "min-h-[40px] text-sm text-ink-soft hover:text-ink" : cx("inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-sm font-medium shadow-sm", open ? "border-brand bg-brand-soft text-brand-deep" : "border-paper-line bg-white text-ink hover:border-brand/40 hover:bg-brand-soft")}
      >
        {!inline && <Icon name="chat" className="h-4 w-4" />}Feedback
      </button>
      {open && (
        <div id={`${id}-panel`} role="dialog" aria-label="Feedback on this page" className={inline ? "mt-2 rounded-xl border border-paper-line bg-white p-3" : "absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-paper-line bg-white p-3 shadow-lift"}>
          <label htmlFor={id} className="text-sm font-medium">Feedback on this page</label>
          <textarea ref={box} id={id} value={msg} onChange={(e) => setMsg(e.target.value)} rows={3} className="mt-2 w-full rounded-lg border border-paper-line p-2 text-sm" />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={close}>Close</Button>
            <Button variant="primary" disabled={!msg.trim()} onClick={send}>{sent ? "Thanks!" : "Send"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
