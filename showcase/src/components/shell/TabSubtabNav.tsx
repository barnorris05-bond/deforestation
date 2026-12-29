"use client";
import React, { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { allowedSubtabs, allowedTabs, defaultHref, findTab, hrefFor } from "@/config/navigationConfig";
import { useRoleGate } from "@/hooks/useRoleGate";

interface NavItem { id: string; label: string; href: string }

function Strip({ label, items, activeId, className }: { label: string; items: NavItem[]; activeId: string; className: string }) {
  const listRef = useRef<HTMLUListElement>(null);
  const [bar, setBar] = useState({ x: 0, width: 0 });

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      const el = list.querySelector<HTMLElement>("[aria-current='page']");
      setBar(el ? { x: el.offsetLeft, width: el.offsetWidth } : { x: 0, width: 0 });
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeId, items.length]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const links = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const index = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (index < 0) return;
    const target =
      e.key === "ArrowRight" ? (index + 1) % links.length
      : e.key === "ArrowLeft" ? (index - 1 + links.length) % links.length
      : e.key === "Home" ? 0
      : e.key === "End" ? links.length - 1
      : -1;
    if (target < 0) return;
    e.preventDefault();
    links[target]?.focus();
  };

  return (
    <nav aria-label={label} className={`overflow-x-auto px-3 lg:px-6 ${className}`}>
      <ul ref={listRef} onKeyDown={onKeyDown} className="relative flex w-max min-w-full gap-1">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={item.id === activeId ? "page" : undefined}
              className={`block whitespace-nowrap px-3 py-2 text-sm ${item.id === activeId ? "text-sw-fg" : "text-sw-muted hover:text-sw-fg2"}`}
            >
              {item.label}
            </Link>
          </li>
        ))}
        <li aria-hidden role="presentation" className="absolute bottom-0 left-0 h-0.5 bg-sw-accent transition-all duration-200" style={{ width: bar.width, transform: `translateX(${bar.x}px)` }} />
      </ul>
    </nav>
  );
}

export function TabSubtabNav() {
  const pathname = usePathname();
  const { role } = useRoleGate();
  const [, , tabId = "", subId = ""] = pathname.split("/");
  const tab = findTab(tabId);

  return (
    <div>
      <Strip
        label="Primary tabs"
        activeId={tabId}
        className="border-t border-sw-line"
        items={allowedTabs(role).map((t) => ({ id: t.id, label: t.label, href: defaultHref(t, role) }))}
      />
      {tab && (
        <Strip
          label={`${tab.label} subtabs`}
          activeId={subId}
          className="border-t border-sw-line bg-sw-surface"
          items={allowedSubtabs(tab, role).map((s) => ({ id: s.id, label: s.label, href: hrefFor(tab.id, s.id) }))}
        />
      )}
    </div>
  );
}
