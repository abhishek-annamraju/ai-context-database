"use client";
import { useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { Button } from "./ui";
import { Icon } from "./Icon";

/** Record a question and transcribe it (OpenAI speech-to-text; text is scrubbed server-side). */
export function VoiceButton({ onText, enabled }: { onText: (t: string) => void; enabled: boolean }) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const started = useRef(0);
  if (!enabled || typeof window === "undefined" || !("MediaRecorder" in window)) return null;
  const start = async () => {
    setErr(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setBusy(true);
        const fd = new FormData();
        fd.append("audio", new Blob(chunks, { type: r.mimeType }), "voice.webm");
        fd.append("seconds", String((Date.now() - started.current) / 1000));
        try {
          const { text } = await api<{ text: string }>("/api/transcribe", { method: "POST", body: fd });
          onText(text);
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      };
      started.current = Date.now();
      r.start();
      setRec(r);
    } catch {
      setErr("Microphone not available");
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Button type="button" onClick={() => (rec ? (rec.stop(), setRec(null)) : start())} disabled={busy} aria-pressed={!!rec}>
        <Icon name={rec ? "stop" : "mic"} className="h-4 w-4" />
        {rec ? "Stop" : busy ? "Transcribing…" : "Speak"}
      </Button>
      {err && <span className="text-xs text-bad">{err}</span>}
    </span>
  );
}
