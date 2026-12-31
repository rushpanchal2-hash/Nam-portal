"use client";

import { useEffect } from "react";

/**
 * Small menus (row actions, attachments, Excel, date range) are placed once, next to their button.
 * When the page scrolls they would stay put and float away from it, so close them instead.
 * Scrolling inside the menu itself is ignored, and menus that follow their trigger
 * (data-follows-trigger) or sit in the fixed title bar (.top-pop) are left alone.
 */
export function PopoverScrollGuard() {
  useEffect(() => {
    const onScroll = (e: Event) => {
      for (const el of document.querySelectorAll<HTMLElement>('[popover="auto"]:popover-open')) {
        if (el.hasAttribute("data-follows-trigger") || el.classList.contains("top-pop")) continue;
        if (e.target instanceof Node && el.contains(e.target)) continue;
        el.hidePopover();
      }
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return null;
}
