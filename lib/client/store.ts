"use client";
/**
 * App state in zustand, synced to the server (app_state table) so a person picks up
 * where they left off on any device. Server-derived data (fragments, health, ...) is
 * fetched per page; only the user's own working state lives here.
 */
import { create } from "zustand";
import type { DomainPack } from "@/lib/content";
import type { DomainUi } from "@/lib/domains";
import type { Answer } from "@/lib/engine/answer";
import type { IntentState } from "@/lib/engine/intent";
import type { Progress } from "@/lib/journey";
import { api } from "./api";

export interface Me {
  user: { id: string; name: string; role: "admin" | "member" | "guest"; email: string | null } | null;
  usage?: { spent: number; limit: number };
  ai?: { llm: boolean; model: string; stt: boolean };
  loginRequired?: boolean;
}

export interface LastQuery { question: string; answer: (Answer & { queryId: number }) | null }

interface Synced {
  intent: IntentState | null;
  ranking: { domain: string; score: number }[];
  persona: string | null;
  last: LastQuery | null;
  history: string[];
  visited: string[];
  ladderPrediction: "up" | "same" | "down" | "skipped" | null;
  /** Turned tips off: the "Why this step?" tutorial stops opening by itself. tipsSeen is no longer used (kept so saved states load). */
  tipsSeen: string[];
  tipsOff: boolean;
}

/** /api/overview: journey progress plus the industry the workspace runs on. */
export type Overview = Progress & { fragments: number; domain?: string; company?: string; hook?: string; ui?: DomainUi };

interface Store extends Synced {
  progress: Overview | null;
  refreshProgress: () => Promise<void>;
  markVisited: (slug: string) => void;
  me: Me | null;
  packs: Record<string, DomainPack>;
  hydrated: boolean;
  setMe: (m: Me) => void;
  loadPack: (domain: string) => Promise<DomainPack>;
  set: (patch: Partial<Synced>) => void;
  hydrate: () => Promise<void>;
  reset: () => void;
}

const EMPTY: Synced = { intent: null, ranking: [], persona: null, last: null, history: [], visited: [], ladderPrediction: null, tipsSeen: [], tipsOff: false };
let timer: ReturnType<typeof setTimeout> | null = null;

function syncLater(get: () => Store) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    const s = get();
    if (!s.hydrated) return;
    const state: Synced = { intent: s.intent, ranking: s.ranking, persona: s.persona, last: s.last ? { question: s.last.question, answer: s.last.answer ? { ...s.last.answer, rows: s.last.answer.rows.slice(0, 50) } : null } : null, history: s.history.slice(0, 20), visited: s.visited, ladderPrediction: s.ladderPrediction, tipsSeen: s.tipsSeen, tipsOff: s.tipsOff };
    api("/api/state", { method: "PUT", json: { state } }).catch(() => {});
  }, 600);
}

export const useApp = create<Store>((set, get) => ({
  ...EMPTY,
  me: null,
  progress: null,
  refreshProgress: async () => {
    const p = await api<Overview>("/api/overview").catch(() => null);
    if (p) set({ progress: p });
  },
  markVisited: (slug) => {
    if (get().visited.includes(slug)) return;
    set({ visited: [...get().visited, slug] });
    syncLater(get);
  },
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
    set({ ...EMPTY, ...state, visited: [...new Set([...(state.visited ?? []), ...get().visited])], hydrated: true });
    if (state.intent?.domain) await get().loadPack(state.intent.domain).catch(() => {});
  },
  reset: () => set({ ...EMPTY, progress: null }),
}));
