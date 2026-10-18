/**
 * Class bundles for the card tints in lib/theme.ts (written out in full so Tailwind sees them).
 * Pick by position (tintAt) so neighbouring cards get different colours.
 */
export interface Tint {
  card: string; // soft surface + border
  selected: string; // chosen state
  tile: string; // solid icon tile
  ink: string; // text on the soft surface
  ring: string; // focus / selected ring
  check: string; // check mark when selected
  badge: string; // small count badge: dark tint + white text (well above 4.5:1)
}

export const TINTS: Tint[] = [
  { card: "bg-tint-indigo-soft border-tint-indigo-line", selected: "bg-tint-indigo-soft border-tint-indigo-solid", tile: "bg-tint-indigo-solid text-white", ink: "text-tint-indigo-ink", ring: "ring-tint-indigo-solid/40", check: "border-tint-indigo-solid bg-tint-indigo-solid text-white", badge: "bg-tint-indigo-ink text-white" },
  { card: "bg-tint-cyan-soft border-tint-cyan-line", selected: "bg-tint-cyan-soft border-tint-cyan-solid", tile: "bg-tint-cyan-solid text-white", ink: "text-tint-cyan-ink", ring: "ring-tint-cyan-solid/40", check: "border-tint-cyan-solid bg-tint-cyan-solid text-white", badge: "bg-tint-cyan-ink text-white" },
  { card: "bg-tint-violet-soft border-tint-violet-line", selected: "bg-tint-violet-soft border-tint-violet-solid", tile: "bg-tint-violet-solid text-white", ink: "text-tint-violet-ink", ring: "ring-tint-violet-solid/40", check: "border-tint-violet-solid bg-tint-violet-solid text-white", badge: "bg-tint-violet-ink text-white" },
  { card: "bg-tint-teal-soft border-tint-teal-line", selected: "bg-tint-teal-soft border-tint-teal-solid", tile: "bg-tint-teal-solid text-white", ink: "text-tint-teal-ink", ring: "ring-tint-teal-solid/40", check: "border-tint-teal-solid bg-tint-teal-solid text-white", badge: "bg-tint-teal-ink text-white" },
  { card: "bg-tint-amber-soft border-tint-amber-line", selected: "bg-tint-amber-soft border-tint-amber-solid", tile: "bg-tint-amber-solid text-white", ink: "text-tint-amber-ink", ring: "ring-tint-amber-solid/40", check: "border-tint-amber-solid bg-tint-amber-solid text-white", badge: "bg-tint-amber-ink text-white" },
  { card: "bg-tint-rose-soft border-tint-rose-line", selected: "bg-tint-rose-soft border-tint-rose-solid", tile: "bg-tint-rose-solid text-white", ink: "text-tint-rose-ink", ring: "ring-tint-rose-solid/40", check: "border-tint-rose-solid bg-tint-rose-solid text-white", badge: "bg-tint-rose-ink text-white" },
];

export const tintAt = (i: number): Tint => TINTS[((i % TINTS.length) + TINTS.length) % TINTS.length];
