"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getUserPromptIndices, resolvePromptStep } from "@/lib/prompt-navigation";

/**
 * Shared hook managing "Previous / Next Prompt" sequential jumping,
 * Alt + ArrowUp / ArrowDown shortcuts, highlight flash, and auto-loading older pages.
 */
export function usePromptStepper({
  messages = [],
  isUserMessage,
  dataAttrName,
  containerRef,
  canLoadOlder = false,
  loadingOlder = false,
  onLoadOlder = null,
  disabled = false,
  resetKey = null,
}) {
  const [cursor, setCursor] = useState(null);
  const [highlightedIdx, setHighlightedIdx] = useState(null);
  const programmaticScrollUntilRef = useRef(0);
  const highlightTimerRef = useRef(null);
  const pendingOlderJumpRef = useRef(null);

  const promptIndices = useMemo(
    () => getUserPromptIndices(messages, isUserMessage),
    [messages, isUserMessage]
  );

  // Reset stepper state when switching conversations
  useEffect(() => {
    setCursor(null);
    setHighlightedIdx(null);
    pendingOlderJumpRef.current = null;
  }, [resetKey]);

  const scrollToPromptIndex = useCallback(
    (msgIndex) => {
      if (msgIndex === null || msgIndex === undefined) return;
      programmaticScrollUntilRef.current = Date.now() + 750;
      const el = document.querySelector(`[${dataAttrName}="${msgIndex}"]`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setHighlightedIdx(msgIndex);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = setTimeout(() => {
        setHighlightedIdx(null);
      }, 1400);
    },
    [dataAttrName]
  );

  // Complete jump cleanly once older prepended messages commit to state
  useEffect(() => {
    const pending = pendingOlderJumpRef.current;
    if (!pending) return;
    const added = messages.length - pending.prevLength;
    if (added <= 0) return;

    pendingOlderJumpRef.current = null;
    let targetCursor = -1;
    for (let c = promptIndices.length - 1; c >= 0; c -= 1) {
      if (promptIndices[c] < added) {
        targetCursor = c;
        break;
      }
    }
    if (targetCursor >= 0) {
      setCursor(targetCursor);
      requestAnimationFrame(() => {
        scrollToPromptIndex(promptIndices[targetCursor]);
      });
    }
  }, [messages.length, promptIndices, scrollToPromptIndex]);

  // Clamp cursor if messages change length (e.g., deletion)
  useEffect(() => {
    if (cursor === null) return;
    if (promptIndices.length === 0) {
      setCursor(null);
    } else if (cursor >= promptIndices.length) {
      setCursor(promptIndices.length - 1);
    }
  }, [promptIndices.length, cursor]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

  const findCenterAnchorIndex = useCallback(() => {
    const container = containerRef?.current;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const centerY = rect.top + rect.height / 2;
    const nodes = container.querySelectorAll(`[${dataAttrName}]`);
    let bestIdx = null;
    let bestDist = Infinity;
    nodes.forEach((node) => {
      const r = node.getBoundingClientRect();
      const mid = r.top + r.height / 2;
      const dist = Math.abs(mid - centerY);
      if (dist < bestDist) {
        bestDist = dist;
        const parsed = parseInt(node.getAttribute(dataAttrName), 10);
        if (Number.isFinite(parsed)) bestIdx = parsed;
      }
    });
    return bestIdx;
  }, [containerRef, dataAttrName]);

  const stepPrompt = useCallback(
    async (direction) => {
      if (disabled) return;
      if (promptIndices.length === 0 && !(direction < 0 && canLoadOlder)) return;

      const anchorMsgIdx = cursor === null ? findCenterAnchorIndex() : null;
      const step = resolvePromptStep({
        promptIndices,
        currentCursor: cursor,
        direction,
        anchorMsgIdx,
        canLoadOlder,
      });

      if (step.shouldLoadOlder && typeof onLoadOlder === "function" && !loadingOlder) {
        pendingOlderJumpRef.current = { prevLength: messages.length };
        const addedCount = await onLoadOlder();
        if (!addedCount || addedCount <= 0) {
          pendingOlderJumpRef.current = null;
        }
        return;
      }

      if (step.msgIndex !== null) {
        setCursor(step.cursor);
        scrollToPromptIndex(step.msgIndex);
      }
    },
    [
      disabled,
      promptIndices,
      canLoadOlder,
      messages.length,
      cursor,
      findCenterAnchorIndex,
      onLoadOlder,
      loadingOlder,
      scrollToPromptIndex,
    ]
  );

  // Reset active cursor only on genuine user manual scrolls
  const handleContainerScroll = useCallback(() => {
    if (Date.now() < programmaticScrollUntilRef.current) return;
    setCursor(null);
  }, []);

  // Global Alt + ArrowUp / Alt + ArrowDown keyboard shortcuts
  useEffect(() => {
    if (disabled || promptIndices.length === 0) return undefined;
    const onKeyDown = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === "ArrowUp") {
        e.preventDefault();
        stepPrompt(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        stepPrompt(1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, promptIndices.length, stepPrompt]);

  const atFirst = cursor === 0 && !canLoadOlder;
  const atLast =
    promptIndices.length > 0 && cursor === promptIndices.length - 1;

  return {
    promptCount: promptIndices.length,
    activePosition: cursor !== null ? cursor + 1 : null,
    highlightedIdx,
    atFirst,
    atLast,
    stepPrev: () => stepPrompt(-1),
    stepNext: () => stepPrompt(1),
    handleContainerScroll,
  };
}
