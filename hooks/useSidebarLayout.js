"use client";

import { useEffect, useState } from "react";
import { useResizablePane } from "@/hooks/useResizablePane";
import {
  SIDEBAR_DEFAULT_WIDTH,
  getSidebarWidthBounds,
} from "@/lib/pane-limits";

export const SIDEBAR_RAIL_WIDTH = 68;

/**
 * Shared desktop sidebar layout hook combining drag-to-resize with a collapsible
 * 68px icon rail persisted cleanly in localStorage.
 */
export function useSidebarLayout() {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("chatterly_sidebar_collapsed") === "1");
    } catch {
      // ignore
    }
  }, []);

  const {
    width,
    isDesktop,
    isDragging,
    handleResizeStart,
    handleResetWidth,
  } = useResizablePane({
    storageKey: "chatterly_sidebar_width",
    defaultWidth: SIDEBAR_DEFAULT_WIDTH,
    minBreakpoint: 1024,
    direction: "left",
    getBounds: getSidebarWidthBounds,
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("chatterly_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const effectiveWidth = isDesktop
    ? collapsed
      ? SIDEBAR_RAIL_WIDTH
      : width
    : SIDEBAR_DEFAULT_WIDTH;

  return {
    sidebarWidth: effectiveWidth,
    expandedWidth: width,
    collapsed: isDesktop && collapsed,
    isDesktop,
    isDragging,
    toggleCollapsed,
    handleResizeStart,
    handleResetWidth,
  };
}
