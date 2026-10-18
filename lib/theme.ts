/**
 * Design tokens: the one place the palette lives. Tailwind (tailwind.config.ts), global CSS
 * (via theme()) and the SVG charts all read from here, so the look can be changed globally.
 * Light enterprise palette: soft white and pale blue surfaces, indigo actions, violet highlights,
 * cyan accents. Accents are used sparingly.
 */
export const color = {
  paper: { DEFAULT: "#F8FAFF", card: "#FFFFFF", line: "#E1E7F2", edge: "#C9D2E3", blue: "#EAF2FF", peri: "#E8EEFF" },
  ink: { DEFAULT: "#171A35", soft: "#64708B", faint: "#737D96" },
  brand: { DEFAULT: "#4F46E5", deep: "#4338CA", muted: "#C7C9F7", soft: "#EEF0FF" },
  glow: { DEFAULT: "#6D4AFF", muted: "#CFC4FF", soft: "#F1EDFF" },
  cyan: { DEFAULT: "#22B8E6", deep: "#0E86AD", soft: "#E6F7FD" },
  ok: { DEFAULT: "#10A37F", muted: "#9EDDC9", soft: "#E7F6F1" },
  warn: { DEFAULT: "#A35A06", soft: "#FFF6E5" },
  bad: { DEFAULT: "#C2283D", muted: "#F2A7B2", soft: "#FDEFF1" },
} as const;

/** Atmospheric backgrounds: low-contrast blue → lavender, never on every card. */
export const gradient = {
  hero: "linear-gradient(120deg, #EAF5FF 0%, #F7F8FF 50%, #EDEBFF 100%)",
  edges: "radial-gradient(1200px 600px at 100% -10%, #EDEBFF 0%, transparent 60%), radial-gradient(900px 500px at -10% 110%, #EAF5FF 0%, transparent 60%)",
} as const;

/** Chart and graph series, in order of use. */
export const series = [color.brand.DEFAULT, color.cyan.DEFAULT, color.glow.DEFAULT, color.ok.DEFAULT, color.ink.soft] as const;
