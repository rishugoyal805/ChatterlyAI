/**
 * Computes how many characters to reveal per 60fps animation frame so
 * live SSE chunks flow smoothly while large bursts catch up quickly without feeling slow.
 */
export function computeRevealStep(backlog) {
  if (!Number.isFinite(backlog) || backlog <= 0) return 0;
  if (backlog <= 24) return 2;
  if (backlog <= 90) return 4;
  if (backlog <= 260) return Math.ceil(backlog / 12);
  return Math.ceil(backlog / 8);
}

/**
 * Smoothly drains incoming text chunks at display refresh rate using requestAnimationFrame.
 * Automatically scales speed based on backlog so long responses never drag.
 */
export function createSmoothTextRevealer({ onUpdate, signal = null } = {}) {
  let targetText = "";
  let displayedLen = 0;
  let rafId = null;
  let streamEnded = false;
  let cancelled = Boolean(signal?.aborted);
  let resolveDone = null;

  const donePromise = new Promise((resolve) => {
    resolveDone = resolve;
  });

  const cleanup = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
  };

  const finishIfReady = () => {
    if (cancelled) {
      cleanup();
      resolveDone?.(targetText);
      return true;
    }
    if (streamEnded && displayedLen >= targetText.length) {
      cleanup();
      resolveDone?.(targetText);
      return true;
    }
    return false;
  };

  const tick = () => {
    rafId = null;
    if (cancelled) {
      finishIfReady();
      return;
    }

    const backlog = targetText.length - displayedLen;
    if (backlog > 0) {
      const step = computeRevealStep(backlog);
      let nextLen = Math.min(targetText.length, displayedLen + step);

      // Slightly snap forward across whitespace to avoid mid-word micro-jitters when trailing backlog is small
      if (nextLen < targetText.length && backlog > 6) {
        const nextSpace = targetText.indexOf(" ", nextLen);
        if (nextSpace !== -1 && nextSpace - nextLen <= 4) {
          nextLen = nextSpace + 1;
        }
      }

      displayedLen = nextLen;
      onUpdate?.(targetText.slice(0, displayedLen));
    }

    if (!finishIfReady() && displayedLen < targetText.length) {
      scheduleFrame();
    }
  };

  const scheduleFrame = () => {
    if (rafId !== null || cancelled) return;
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = setTimeout(tick, 16);
    }
  };

  if (signal) {
    signal.addEventListener(
      "abort",
      () => {
        cancelled = true;
        finishIfReady();
      },
      { once: true }
    );
  }

  return {
    pushTarget(nextText) {
      if (cancelled) return;
      const normalized = typeof nextText === "string" ? nextText : "";
      if (normalized.length > targetText.length) {
        targetText = normalized;
        if (displayedLen < targetText.length) {
          scheduleFrame();
        }
      }
    },
    async finish() {
      streamEnded = true;
      if (finishIfReady()) return targetText;
      scheduleFrame();
      return donePromise;
    },
    cancel() {
      cancelled = true;
      finishIfReady();
    },
  };
}
