import React from "react";
import { notFound } from "next/navigation";
import { findTab } from "@/config/navigationConfig";

export default function TabLayout({ children, params }: { children: React.ReactNode; params: { tab: string } }) {
  if (!findTab(params.tab)) notFound();
  return <>{children}</>;
}
