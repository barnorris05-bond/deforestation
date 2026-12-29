import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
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
