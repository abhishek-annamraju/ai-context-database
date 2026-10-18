import type { Config } from "tailwindcss";
import { color, gradient } from "./lib/theme";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/tints.ts"],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      // Every color comes from lib/theme.ts.
      colors: color,
      backgroundImage: { hero: gradient.hero },
      boxShadow: {
        card: "0 1px 2px rgba(23, 26, 53, 0.04), 0 4px 16px rgba(79, 70, 229, 0.04)",
        lift: "0 8px 28px rgba(79, 70, 229, 0.12)",
      },
    },
  },
  plugins: [],
};
export default config;
