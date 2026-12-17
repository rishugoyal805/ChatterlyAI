"use client";

import React from "react";
import { ArrowUp, ArrowDown } from "lucide-react";

/**
 * Compact floating Previous / Next user-prompt stepper buttons paired with
 * Alt + Up / Alt + Down shortcuts.
 */
export default function PromptStepper({
  promptCount = 0,
  activePosition = null,
  atFirst = false,
  atLast = false,
  loadingOlder = false,
  onPrev,
  onNext,
}) {
  if (promptCount === 0) return null;

  return (
    <div
      role="group"
      aria-label="Prompt navigation"
      className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full bg-[#FDFAF5]/95 dark:bg-[#1E251D]/95 backdrop-blur-md border border-[#D6CFBF] dark:border-[#343D32] shadow-lg"
    >
      <button
        type="button"
        onClick={onPrev}
        disabled={atFirst || loadingOlder}
        title="Previous prompt (Alt + ↑)"
        aria-label="Previous prompt (Alt + Up)"
        className="w-7 h-7 rounded-full flex items-center justify-center bg-transparent hover:bg-[#EDE7DA] dark:hover:bg-[#2B3329] text-[#3A4A3A] dark:text-[#C5E0BE] border-none cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
      >
        <ArrowUp size={14} />
      </button>

      <span
        title="Your prompts in this conversation (Alt + ↑ / Alt + ↓)"
        className="px-1.5 text-[11px] font-medium tabular-nums text-[#5C6B5C] dark:text-[#9EC894] select-none"
      >
        {loadingOlder
          ? "…"
          : activePosition !== null
          ? `${activePosition}/${promptCount}`
          : `${promptCount}`}
      </span>

      <button
        type="button"
        onClick={onNext}
        disabled={atLast || loadingOlder}
        title="Next prompt (Alt + ↓)"
        aria-label="Next prompt (Alt + Down)"
        className="w-7 h-7 rounded-full flex items-center justify-center bg-transparent hover:bg-[#EDE7DA] dark:hover:bg-[#2B3329] text-[#3A4A3A] dark:text-[#C5E0BE] border-none cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
      >
        <ArrowDown size={14} />
      </button>
    </div>
  );
}
