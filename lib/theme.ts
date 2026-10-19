/**
 * Design tokens: the one place the palette lives. Tailwind (tailwind.config.ts), global CSS
 * (via theme()) and the SVG charts all read from here, so the look can be changed globally.
 * Light enterprise palette: soft white and pale blue surfaces, indigo actions, violet highlights,
 * cyan accents; card tints (indigo, violet, cyan, teal, amber, rose) colour choices in the journey.
 */
export const color = {
  paper: { DEFAULT: "#F8FAFF", card: "#FFFFFF", line: "#E1E7F2", edge: "#C9D2E3", blue: "#EAF2FF", peri: "#E8EEFF" },
  ink: { DEFAULT: "#171A35", soft: "#64708B", faint: "#67718B" },
  brand: { DEFAULT: "#4F46E5", deep: "#4338CA", muted: "#C7C9F7", soft: "#EEF0FF" },
  glow: { DEFAULT: "#6D4AFF", muted: "#CFC4FF", soft: "#F1EDFF" },
  cyan: { DEFAULT: "#22B8E6", deep: "#0E86AD", soft: "#E6F7FD" },
  ok: { DEFAULT: "#10A37F", muted: "#9EDDC9", soft: "#E7F6F1" },
  warn: { DEFAULT: "#A35A06", soft: "#FFF6E5" },
  bad: { DEFAULT: "#C2283D", muted: "#F2A7B2", soft: "#FDEFF1" },
  /**
   * Card tints: a solid accent (icon tiles, selected state), a soft pastel surface, a border line and
   * a dark ink for text on the soft surface (at least 4.5:1). Used to tell areas apart at a glance.
   */
  tint: {
    indigo: { solid: "#4F46E5", soft: "#E4E6FF", line: "#C3C8FF", ink: "#3730A3" },
    violet: { solid: "#7C4DFF", soft: "#EEE6FF", line: "#D4C2FF", ink: "#5B21B6" },
    cyan: { solid: "#0E9ACB", soft: "#DDF4FC", line: "#A9E3F5", ink: "#0B5F7C" },
    teal: { solid: "#0F9B78", soft: "#DAF5EC", line: "#A6E5D2", ink: "#0B6450" },
    amber: { solid: "#D97F00", soft: "#FFEFD3", line: "#F8CF8A", ink: "#7A4300" },
    rose: { solid: "#E0457A", soft: "#FFE4EC", line: "#F7B6CA", ink: "#951A45" },
  },
} as const;

/** Atmospheric backgrounds: low-contrast blue → lavender, never on every card. */
export const gradient = {
  hero: "linear-gradient(120deg, #EAF5FF 0%, #F7F8FF 50%, #EDEBFF 100%)",
  edges: "radial-gradient(1200px 600px at 100% -10%, #EDEBFF 0%, transparent 60%), radial-gradient(900px 500px at -10% 110%, #EAF5FF 0%, transparent 60%)",
} as const;

/** Bright gradients for the "Why this step?" tour, one per stop (Overview, then Steps 1–8), from the card tints. */
export const tour = [
  `linear-gradient(135deg, ${color.tint.indigo.solid} 0%, ${color.tint.violet.solid} 55%, ${color.tint.rose.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.rose.solid} 0%, ${color.tint.amber.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.violet.solid} 0%, ${color.tint.indigo.solid} 60%, ${color.tint.cyan.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.cyan.solid} 0%, ${color.tint.teal.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.amber.solid} 0%, ${color.tint.rose.solid} 60%, ${color.tint.violet.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.teal.solid} 0%, ${color.tint.cyan.solid} 55%, ${color.tint.indigo.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.indigo.solid} 0%, ${color.tint.cyan.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.violet.solid} 0%, ${color.tint.rose.solid} 100%)`,
  `linear-gradient(135deg, ${color.tint.rose.solid} 0%, ${color.tint.violet.solid} 50%, ${color.tint.indigo.solid} 100%)`,
] as const;

/** Chart and graph series, in order of use. */
export const series = [color.brand.DEFAULT, color.cyan.DEFAULT, color.glow.DEFAULT, color.ok.DEFAULT, color.ink.soft] as const;
