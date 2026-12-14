import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        void: "#030605",
        canopyShadow: "#060A08",
        bioCanopy: "#00FF88",
        canopyLoss: "#FF2A3C",
        calibrationAmber: "#FFB020",
        commissionMagenta: "#FF1E56",
        telemetryMuted: "#8A938E",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
