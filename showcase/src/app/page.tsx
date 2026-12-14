import dynamic from "next/dynamic";
import SmoothScroll from "@/components/dom/SmoothScroll";
import Preloader from "@/components/dom/Preloader";
import HudNavbar from "@/components/dom/HudNavbar";
import HudChrome from "@/components/dom/HudChrome";
import ScrollSections from "@/components/dom/ScrollSections";
import InteractiveGapModal from "@/components/dom/InteractiveGapModal";

const SceneCanvas = dynamic(() => import("@/components/canvas/SceneCanvas"), {
  ssr: false,
});

export default function HomePage() {
  return (
    <main className="relative min-h-screen bg-[#030605] text-[#F5F5F7]">
      <Preloader />
      <SmoothScroll />
      <SceneCanvas />
      <HudNavbar />
      <HudChrome />
      <ScrollSections />
      <InteractiveGapModal />
    </main>
  );
}
