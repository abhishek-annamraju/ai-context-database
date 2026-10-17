"use client";
/**
 * App state in zustand, synced to the server (app_state table) so a person picks up
 * where they left off on any device. Server-derived data (fragments, health, ...) is
 * fetched per page; only the user's own working state lives here.
 */
import { create } from "zustand";
import type { DomainPack } from "@/lib/content";
import type { Answer } from "@/lib/engine/answer";
import type { IntentState } from "@/lib/engine/intent";
import { api } from "./api";

export interface Me {
  user: { id: string; name: string; role: "admin" | "member" | "guest"; email: string | null } | null;
  usage?: { spent: number; limit: number };
  ai?: { llm: boolean; model: string; stt: boolean };
}

export interface LastQuery { question: string; answer: (Answer & { queryId: number }) | null }

interface Synced {
  intent: IntentState | null;
  ranking: { domain: string; score: number }[];
  persona: string | null;
  last: LastQuery | null;
  history: string[];
}

interface Store extends Synced {
  me: Me | null;
  packs: Record<string, DomainPack>;
  hydrated: boolean;
  setMe: (m: Me) => void;
  loadPack: (domain: string) => Promise<DomainPack>;
  set: (patch: Partial<Synced>) => void;
  hydrate: () => Promise<void>;
  reset: () => void;
}

const EMPTY: Synced = { intent: null, ranking: [], persona: null, last: null, history: [] };
let timer: ReturnType<typeof setTimeout> | null = null;

function syncLater(get: () => Store) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const s = get();
    if (!s.hydrated) return;
    const state: Synced = { intent: s.intent, ranking: s.ranking, persona: s.persona, last: s.last ? { question: s.last.question, answer: s.last.answer ? { ...s.last.answer, rows: s.last.answer.rows.slice(0, 50) } : null } : null, history: s.history.slice(0, 20) };
    api("/api/state", { method: "PUT", json: { state } }).catch(() => {});
  }, 600);
}

export const useApp = create<Store>((set, get) => ({
  ...EMPTY,
  me: null,
  packs: {},
  hydrated: false,
  setMe: (me) => set({ me }),
  loadPack: async (domain) => {
    const have = get().packs[domain];
    if (have) return have;
    const { pack } = await api<{ pack: DomainPack }>(`/api/packs?domain=${domain}`);
    set({ packs: { ...get().packs, [domain]: pack } });
    return pack;
  },
  set: (patch) => {
    set(patch);
    syncLater(get);
  },
  hydrate: async () => {
    if (get().hydrated) return;
    const { state } = await api<{ state: Partial<Synced> }>("/api/state");
    set({ ...EMPTY, ...state, hydrated: true });
    if (state.intent?.domain) await get().loadPack(state.intent.domain).catch(() => {});
  },
  reset: () => set({ ...EMPTY }),
}));
