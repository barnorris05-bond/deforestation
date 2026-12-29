import type { Metadata } from "next";
import { JetBrains_Mono, Syne } from "next/font/google";
import { PortalAuthProvider } from "@/state/portalAuth";
import { TransitionCurtain } from "@/components/transition/TransitionCurtain";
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
    <html lang="en" className={`${syne.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-[#040807] font-mono text-[#F0FDF4] antialiased selection:bg-[#10B981]/30 selection:text-[#34D399]">
        <PortalAuthProvider>{children}</PortalAuthProvider>
        <TransitionCurtain />
      </body>
    </html>
  );
}
