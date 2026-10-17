import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
      },
      colors: {
        ink: { DEFAULT: "#1c1917", soft: "#57534e", faint: "#a8a29e" },
        paper: { DEFAULT: "#faf8f4", card: "#ffffff", line: "#e7e2d9" },
        glow: { DEFAULT: "#f59e0b", soft: "#fef3c7" },
        ok: "#15803d",
        bad: "#b91c1c",
        brand: { DEFAULT: "#1e3a5f", soft: "#dbe7f3" },
      },
    },
  },
  plugins: [],
};
export default config;
