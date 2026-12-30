import type { Config } from "tailwindcss";

/** Shade of a brand variable mixed towards black/white; supports opacity modifiers. */
const shade = (cssVar: string, percent: number, towards: "black" | "white") =>
  `color-mix(in srgb, color-mix(in srgb, rgb(var(${cssVar})) ${percent}%, ${towards}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  content: [
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand/accent/ink are driven by CSS variables so each organization
        // can recolour the site (see web/src/lib/org.ts + theme presets).
        // Vars hold "R G B" channels; opacity modifiers use <alpha-value>.
        brand: {
          DEFAULT: "rgb(var(--brand) / <alpha-value>)",
          50: shade("--brand", 7, "white"),
          100: "#f4d2dd",
          200: "#e6a3b9",
          300: "#d27493",
          400: "#b9486e",
          500: shade("--brand", 90, "white"),
          600: "rgb(var(--brand) / <alpha-value>)",
          700: "rgb(var(--brand-700) / <alpha-value>)",
          800: shade("--brand-700", 76.7, "black"),
          900: shade("--brand-700", 55.5, "black"),
        },
        gold: {
          DEFAULT: "rgb(var(--accent) / <alpha-value>)",
          50: "#faf6ef",
          100: "#f1e7d4",
          200: "#e4d0aa",
          300: "#d4b582",
          400: "rgb(var(--accent) / <alpha-value>)",
          500: "#b08f57",
          600: "#917544",
          700: "#6f5934",
          800: "#4e3f25",
          900: "#2f2616",
        },
        ink: "rgb(var(--text) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
      },
      container: {
        center: true,
        padding: "1.25rem",
        screens: {
          "2xl": "1240px",
        },
      },
    },
  },
  plugins: [],
};

export default config;
