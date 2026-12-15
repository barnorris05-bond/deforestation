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
        void: "#040807",
        canopySlate: "#0A1411",
        bioCanopy: "#10B981",
        chlorophyllMint: "#34D399",
        swathCyan: "#38BDF8",
        calibrationAmber: "#F59E0B",
        canopyLoss: "#F43F5E",
        textPrimary: "#F0FDF4",
        telemetryMint: "#6EE7B7",
        telemetryMuted: "#64748B",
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
