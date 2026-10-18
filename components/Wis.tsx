"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { emotionImage, emotionLabel, isEmotion, type Emotion, type WisMessage, type WisReply } from "@/lib/wis";
import { Icon } from "./Icon";
import { cx } from "./ui";

const KEY = "wis-chat";
const HELLO: WisMessage = { role: "wis", emotion: "happy", text: "Hi, I'm Wis! I can explain any step, tell you what to do next, or ask the data a question for you." };
const START = ["What should I do here?", "What's next?"];

function Face({ emotion, size, className }: { emotion: Emotion; size: number; className?: string }) {
  return <img src={emotionImage(emotion)} alt="" width={size} height={size} className={cx("shrink-0 rounded-full bg-tint-violet-soft object-cover", className)} />;
}

function load(): { messages: WisMessage[]; suggestions: string[] } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return Array.isArray(v?.messages) ? v : null;
  } catch {
    return null;
  }
}

/** Wis: the chat guide. Each reply brings its own face, so the mood follows the conversation. */
export function Wis() {
  const page = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<WisMessage[]>([HELLO]);
  const [suggestions, setSuggestions] = useState<string[]>(START);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = load();
    if (s) (setMessages(s.messages), setSuggestions(s.suggestions ?? []));
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ messages: messages.slice(-40), suggestions }));
    } catch {}
  }, [messages, suggestions]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy, open]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  const close = () => setOpen(false);
  // Back to the launcher once the panel is gone (it only exists while the panel is closed).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) launcher.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const send = async (raw: string) => {
    const msg = raw.trim();
    if (!msg || busy) return;
    const history = [...messages, { role: "user" as const, text: msg }];
    setMessages(history);
    setText("");
    setSuggestions([]);
    setBusy(true);
    try {
      const r = await api<WisReply>("/api/wis", { method: "POST", json: { page, messages: history.slice(-20).map(({ role, text }) => ({ role, text })) } });
      setMessages((m) => [...m, ...r.messages]);
      setSuggestions(r.suggestions);
    } catch (e) {
      setMessages((m) => [...m, { role: "wis", emotion: "oops", text: `Oops, I couldn't reach the server. ${(e as Error).message ?? ""}`.trim() }]);
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };

  const mood: Emotion = busy ? "thinking" : ([...messages].reverse().find((m) => m.role === "wis" && isEmotion(m.emotion))?.emotion ?? "neutral");

  return (
    <>
      {!open && (
        <button ref={launcher} onClick={() => setOpen(true)} aria-haspopup="dialog" className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border border-tint-violet-line bg-white p-1.5 pr-4 text-sm font-semibold text-ink shadow-lift hover:bg-tint-violet-soft">
          <Face emotion="happy" size={44} />
          Ask Wis
        </button>
      )}
      {open && (
        <section role="dialog" aria-label="Chat with Wis" className="fixed inset-x-2 bottom-2 top-2 z-40 flex flex-col overflow-hidden rounded-2xl border border-tint-violet-line bg-white shadow-lift sm:inset-x-auto sm:right-4 sm:top-auto sm:bottom-4 sm:h-[min(640px,calc(100vh-6rem))] sm:w-[400px]">
          <header className="flex items-center gap-3 bg-gradient-to-r from-tint-violet-soft to-tint-indigo-soft px-4 py-3">
            <Face key={mood} emotion={mood} size={56} className="ring-2 ring-white motion-safe:animate-stage-in" />
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-lg font-semibold leading-tight text-ink">Wis</h2>
              <p className="text-xs capitalize text-tint-violet-ink" aria-live="polite">{busy ? "thinking…" : emotionLabel(mood)}</p>
            </div>
            <button onClick={close} aria-label="Close chat" className="grid h-11 w-11 place-items-center rounded-xl text-ink hover:bg-white/70">
              <Icon name="x" className="h-5 w-5" />
            </button>
          </header>

          <div ref={log} role="log" aria-live="polite" aria-label="Conversation" className="flex-1 space-y-3 overflow-y-auto bg-paper px-3 py-4">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand px-3 py-2 text-sm text-white">
                  <span className="sr-only">You: </span>{m.text}
                </p>
              ) : (
                <div key={i} className="flex items-end gap-2">
                  <Face emotion={isEmotion(m.emotion) ? m.emotion : "neutral"} size={40} />
                  <div className="min-w-0 max-w-[85%] rounded-2xl rounded-bl-md border border-tint-violet-line bg-white px-3 py-2 text-sm text-ink">
                    <span className="sr-only">Wis{m.emotion ? `, ${emotionLabel(m.emotion)}` : ""}: </span>
                    <p className="whitespace-pre-line">{m.text}</p>
                    {m.table && (
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead><tr>{m.table.columns.map((c) => <th key={c} scope="col" className="border-b border-paper-line px-1.5 py-1 text-left font-semibold text-ink-soft">{c}</th>)}</tr></thead>
                          <tbody>{m.table.rows.map((r, j) => <tr key={j}>{r.map((v, k) => <td key={k} className="border-b border-paper-line px-1.5 py-1 tabular-nums">{v === null ? "—" : String(v)}</td>)}</tr>)}</tbody>
                        </table>
                        {m.table.more > 0 && <p className="mt-1 text-xs text-ink-soft">and {m.table.more} more {m.table.more === 1 ? "row" : "rows"}</p>}
                      </div>
                    )}
                    {m.link && <Link href={m.link.href} className="mt-2 inline-flex min-h-[32px] items-center text-sm font-medium text-brand-deep underline-offset-2 hover:underline">{m.link.label} →</Link>}
                  </div>
                </div>
              ),
            )}
            {busy && (
              <div className="flex items-end gap-2" aria-label="Wis is thinking">
                <Face emotion="thinking" size={40} />
                <span className="rounded-2xl rounded-bl-md border border-tint-violet-line bg-white px-3 py-2 text-sm text-ink-soft">Thinking<span className="motion-safe:animate-pulse">…</span></span>
              </div>
            )}
          </div>

          {suggestions.length > 0 && !busy && (
            <div className="flex flex-wrap gap-2 border-t border-paper-line bg-white px-3 pt-3">
              {suggestions.map((s) => (
                <button key={s} onClick={() => send(s)} className="min-h-[36px] rounded-full border border-tint-violet-line bg-tint-violet-soft px-3 text-left text-xs font-medium text-tint-violet-ink hover:border-tint-violet-solid">
                  {s}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={(e) => (e.preventDefault(), send(text))} className="flex items-center gap-2 bg-white p-3">
            <label htmlFor="wis-input" className="sr-only">Message Wis</label>
            <input ref={input} id="wis-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask Wis anything…" autoComplete="off" maxLength={2000} className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-paper-edge px-3 text-sm text-ink placeholder:text-ink-faint" />
            <button type="submit" disabled={!text.trim() || busy} aria-label="Send" className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-brand-deep disabled:cursor-not-allowed disabled:opacity-50")}>
              <Icon name="send" className="h-5 w-5" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
