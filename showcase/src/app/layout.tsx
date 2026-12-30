import type { Metadata } from "next";
import localFont from "next/font/local";
import { PortalAuthProvider } from "@/state/portalAuth";
import { TransitionCurtain } from "@/components/transition/TransitionCurtain";
import "./globals.css";

const syne = localFont({
  src: [
    { path: "./fonts/syne-700.woff2", weight: "700", style: "normal" },
    { path: "./fonts/syne-800.woff2", weight: "800", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: [
    { path: "./fonts/jetbrains-mono-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/jetbrains-mono-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/jetbrains-mono-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CANOPY // GFW — Forest Gap Intelligence Portal",
  description:
    "CANOPY // GFW turns calibrated Sentinel-2 ResNet50 inference, Grad-CAM evidence, Hansen Global Forest Change comparison and Q1–Q4 spatial gap analysis into one operational workspace for command, analysts, field officers and auditors.",
  keywords: [
    "Sentinel-2",
    "EuroSAT",
    "ResNet50",
    "Deforestation",
    "Global Forest Watch",
    "Hansen GFC",
    "Grad-CAM",
    "Forest monitoring",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="editorial" className={`${syne.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-sw-bg font-mono text-sw-fg antialiased selection:bg-sw-accent/25 selection:text-sw-fg">
        <PortalAuthProvider>{children}</PortalAuthProvider>
        <TransitionCurtain />
      </body>
    </html>
  );
}
