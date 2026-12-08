"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, ChevronUp, ChevronDown, X } from "lucide-react";

/**
 * Lightweight inline Find-in-Chat bar shared by Ask Doubt and Friend Chat.
 */
export default function InChatSearchBar({
  open,
  query,
  onQueryChange,
  matchCount,
  activeMatchIdx,
  onPrev,
  onNext,
  onClose,
  inputRef,
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="in-chat-search"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="px-4 py-2 bg-[#FDFAF5] border-b border-[#D6CFBF] flex items-center gap-2 z-20"
        >
          <Search size={14} className="text-[#7A7568] flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (e.shiftKey) onPrev?.();
                else onNext?.();
              } else if (e.key === "Escape") {
                onClose?.();
              }
            }}
            placeholder="Find in this conversation…"
            className="flex-1 bg-transparent border-none text-xs text-[#1C1F1A] placeholder-[#A09B92] focus:outline-none"
          />
          {query.trim() && (
            <span className="text-[11px] text-[#7A7568] tabular-nums flex-shrink-0">
              {matchCount === 0 ? "0 / 0" : `${activeMatchIdx + 1} / ${matchCount}`}
            </span>
          )}
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={onPrev}
              disabled={matchCount === 0}
              className="p-1 rounded hover:bg-[#EDE7DA] text-[#5C6B5C] bg-transparent border-none cursor-pointer disabled:opacity-35 transition-colors duration-150"
              title="Previous match (Shift+Enter)"
            >
              <ChevronUp size={14} />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={matchCount === 0}
              className="p-1 rounded hover:bg-[#EDE7DA] text-[#5C6B5C] bg-transparent border-none cursor-pointer disabled:opacity-35 transition-colors duration-150"
              title="Next match (Enter)"
            >
              <ChevronDown size={14} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-[#EDE7DA] hover:text-[#1C1F1A] text-[#7A7568] bg-transparent border-none cursor-pointer transition-colors duration-150"
              title="Close search (Esc)"
            >
              <X size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
