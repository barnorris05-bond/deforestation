import type { Metadata } from "next";
import { JetBrains_Mono, Syne } from "next/font/google";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-display",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TERRA // GAP-NET — Multi-Temporal Deforestation & GFW Gap Analysis",
  description:
    "Cinematic WebGL research showcase for Sentinel-2 ResNet50 land-cover classification (97.52% accuracy, 0.9743 macro-F1, ECE 0.0961 -> 0.0055) and Q1-Q4 Global Forest Watch spatial gap analysis.",
  keywords: [
    "Sentinel-2",
    "EuroSAT",
    "ResNet50",
    "Deforestation",
    "Global Forest Watch",
    "Hansen GFC",
    "WebGL",
    "Three.js",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${syne.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#030605] text-[#F5F5F7] font-mono antialiased selection:bg-[#00FF88]/30 selection:text-[#00FF88]">
        {children}
      </body>
    </html>
  );
}
