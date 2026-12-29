import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        void: "#0F1417",
        canopySlate: "#161D21",
        bioCanopy: "#7DA88B",
        chlorophyllMint: "#9FC0A9",
        swathCyan: "#8FA3AD",
        calibrationAmber: "#D4A359",
        canopyLoss: "#D46A4C",
        textPrimary: "#E6EAE8",
        telemetryMint: "#A3C4AE",
        telemetryMuted: "#6C7974",
        sw: {
          bg: "var(--sw-bg)",
          panel: "var(--sw-panel)",
          surface: "var(--sw-surface)",
          line: "var(--sw-border)",
          active: "var(--sw-border-active)",
          accent: "var(--sw-accent-primary)",
          alert: "var(--sw-accent-alert)",
          amber: "var(--sw-accent-amber)",
          fg: "var(--sw-text-primary)",
          fg2: "var(--sw-text-secondary)",
          muted: "var(--sw-text-muted)",
        },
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
