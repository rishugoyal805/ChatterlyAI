"use client";

import React from "react";

/**
 * Interactive vertical drag handle placed on the inner edge of a resizable pane.
 * Double-clicking resets the pane back to its default width.
 */
export default function ResizeHandle({
  side = "right", // "right" when handle is on right edge of left sidebar; "left" on right panel
  active = false,
  onMouseDown,
  onTouchStart,
  onDoubleClick,
  title = "Drag to resize (double-click to reset)",
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      title={title}
      onMouseDown={onMouseDown}
      onTouchStart={onTouchStart}
      onDoubleClick={onDoubleClick}
      className={`group hidden md:flex items-center justify-center absolute top-0 bottom-0 ${
        side === "right" ? "right-0" : "left-0"
      } w-1.5 cursor-col-resize z-30 transition-colors duration-150 ${
        active
          ? "bg-[#5C6B5C]"
          : "bg-transparent hover:bg-[#7A8F6F]/60"
      }`}
    >
      <span
        className={`w-0.5 h-8 rounded-full bg-[#FDFAF5]/80 transition-opacity duration-150 ${
          active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
        }`}
      />
    </div>
  );
}
