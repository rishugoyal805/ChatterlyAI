"use client";

import { useEffect, useRef, useState } from "react";
import { clampPaneWidth } from "@/lib/pane-limits";

/**
 * Reusable drag-to-resize hook with viewport-proportional min/max limits,
 * responsive breakpoint gating, and localStorage persistence.
 */
export function useResizablePane({
  storageKey,
  defaultWidth,
  minBreakpoint = 1024,
  direction = "left", // "left" panel expands rightward; "right" panel expands leftward
  getBounds,
  deps = [],
}) {
  const [width, setWidth] = useState(defaultWidth);
  const [isDesktop, setIsDesktop] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const widthRef = useRef(defaultWidth);
  const boundsRef = useRef({ min: defaultWidth, max: defaultWidth });

  useEffect(() => {
    widthRef.current = width;
  }, [width]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncFromViewport = () => {
      const vw = window.innerWidth;
      const desktop = vw >= minBreakpoint;
      setIsDesktop(desktop);

      const bounds = getBounds(vw);
      boundsRef.current = bounds;

      let target = widthRef.current;
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved) {
          const parsed = parseInt(saved, 10);
          if (Number.isFinite(parsed)) target = parsed;
        }
      } catch {
        // ignore storage access issues
      }
      setWidth(clampPaneWidth(target, bounds));
    };

    syncFromViewport();
    window.addEventListener("resize", syncFromViewport);
    return () => window.removeEventListener("resize", syncFromViewport);
  }, [minBreakpoint, storageKey, ...deps]);

  const handleResizeStart = (e) => {
    if (!isDesktop) return;
    e.preventDefault();
    const startX = e.touches ? e.touches[0].clientX : e.clientX;
    const startWidth = widthRef.current;
    setIsDragging(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const onMove = (moveEvent) => {
      const clientX = moveEvent.touches
        ? moveEvent.touches[0].clientX
        : moveEvent.clientX;
      const delta = direction === "left" ? clientX - startX : startX - clientX;
      const bounds = getBounds(window.innerWidth);
      boundsRef.current = bounds;
      const next = clampPaneWidth(startWidth + delta, bounds);
      widthRef.current = next;
      setWidth(next);
    };

    const onEnd = () => {
      setIsDragging(false);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
      try {
        localStorage.setItem(storageKey, String(widthRef.current));
      } catch {
        // ignore
      }
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
  };

  const handleResetWidth = () => {
    const bounds =
      typeof window !== "undefined" ? getBounds(window.innerWidth) : boundsRef.current;
    const resetVal = clampPaneWidth(defaultWidth, bounds);
    setWidth(resetVal);
    try {
      localStorage.setItem(storageKey, String(resetVal));
    } catch {
      // ignore
    }
  };

  return {
    width,
    isDesktop,
    isDragging,
    handleResizeStart,
    handleResetWidth,
  };
}
