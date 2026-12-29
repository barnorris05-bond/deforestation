import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        void: "#11181C",
        canopySlate: "#1A2429",
        bioCanopy: "#85B294",
        chlorophyllMint: "#A3C7AF",
        swathCyan: "#8FA3AD",
        calibrationAmber: "#D4A359",
        canopyLoss: "#D46A4C",
        textPrimary: "#EEF2F0",
        telemetryMint: "#A5B2AC",
        telemetryMuted: "#76857F",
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
          ink: "var(--sw-ink-on-accent)",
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
