"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Brain,
  LogOut,
  User as UserIcon,
  Coffee,
} from "lucide-react";
import { toast } from "sonner";
import { playNotificationChime } from "@/lib/browser-notify";

const STATUS_OPTIONS = [
  { id: "available", label: "Available", dot: "#4CAF6A" },
  { id: "deep_focus", label: "Deep Focus", dot: "#D97706" },
  { id: "exam_prep", label: "Exam Prep", dot: "#5C6B5C" },
];

const FOCUS_SEC = 25 * 60;
const BREAK_SEC = 5 * 60;

/**
 * Shared modern sidebar footer containing:
 * - Compact Pomodoro Focus Timer (persisted in localStorage across navigation)
 * - Live SM-2 Due Flashcards link pill (cached 60s to avoid redundant API hits)
 * - Compact Profile & Study Status card with Logout action
 */
export default function SidebarProductivityFooter({
  user,
  userEmail,
  collapsed = false,
  onLogout,
}) {
  const [phase, setPhase] = useState("focus"); // "focus" | "break"
  const [secondsLeft, setSecondsLeft] = useState(FOCUS_SEC);
  const [running, setRunning] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const [statusId, setStatusId] = useState("available");
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const footerRef = useRef(null);

  const handleLogoutClick = async () => {
    if (loggingOut || !onLogout) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  useEffect(() => {
    if (!showStatusMenu) return;
    const onOutside = (e) => {
      if (footerRef.current && !footerRef.current.contains(e.target)) {
        setShowStatusMenu(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [showStatusMenu]);

  // Restore timer & status cleanly across page switches
  useEffect(() => {
    try {
      const savedStatus = localStorage.getItem("chatterly_focus_status");
      if (savedStatus && STATUS_OPTIONS.some((s) => s.id === savedStatus)) {
        setStatusId(savedStatus);
      }

      const rawTimer = localStorage.getItem("chatterly_pomodoro_v1");
      if (rawTimer) {
        const parsed = JSON.parse(rawTimer);
        if (parsed.phase === "break" || parsed.phase === "focus") {
          setPhase(parsed.phase);
        }
        if (parsed.running && parsed.targetEndMs) {
          const rem = Math.max(0, Math.round((parsed.targetEndMs - Date.now()) / 1000));
          if (rem > 0) {
            setSecondsLeft(rem);
            setRunning(true);
          } else {
            setSecondsLeft(parsed.phase === "break" ? BREAK_SEC : FOCUS_SEC);
            setRunning(false);
          }
        } else if (Number.isFinite(parsed.secondsLeft)) {
          setSecondsLeft(parsed.secondsLeft);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Tick timer
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          playNotificationChime();
          const nextPhase = phase === "focus" ? "break" : "focus";
          const nextDuration = nextPhase === "focus" ? FOCUS_SEC : BREAK_SEC;
          toast.success(
            phase === "focus"
              ? "Focus block complete! Time for a 5m break."
              : "Break finished! Ready for next focus block."
          );
          setPhase(nextPhase);
          try {
            localStorage.setItem(
              "chatterly_pomodoro_v1",
              JSON.stringify({
                phase: nextPhase,
                running: false,
                secondsLeft: nextDuration,
              })
            );
          } catch {
            // ignore
          }
          return nextDuration;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, phase]);

  // Fetch SM-2 due flashcard count with 60s sessionStorage cache
  useEffect(() => {
    const loadDue = async (force = false) => {
      try {
        if (!force) {
          const cached = sessionStorage.getItem("chatterly_deck_due_cache");
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Date.now() - parsed.ts < 60000) {
              setDueCount(parsed.due || 0);
              return;
            }
          }
        }
        const res = await fetch("/api/study-deck");
        if (!res.ok) return;
        const data = await res.json();
        const due = Number(data?.stats?.due || 0);
        setDueCount(due);
        sessionStorage.setItem(
          "chatterly_deck_due_cache",
          JSON.stringify({ due, ts: Date.now() })
        );
      } catch {
        // ignore
      }
    };
    loadDue();
    const onDeckUpdate = () => loadDue(true);
    window.addEventListener("chatterly-deck-updated", onDeckUpdate);
    return () => window.removeEventListener("chatterly-deck-updated", onDeckUpdate);
  }, []);

  const persistTimer = (nextPhase, nextRunning, nextSec) => {
    try {
      localStorage.setItem(
        "chatterly_pomodoro_v1",
        JSON.stringify({
          phase: nextPhase,
          running: nextRunning,
          secondsLeft: nextSec,
          targetEndMs: nextRunning ? Date.now() + nextSec * 1000 : null,
        })
      );
    } catch {
      // ignore
    }
  };

  const handleToggleRun = () => {
    const nextRun = !running;
    setRunning(nextRun);
    persistTimer(phase, nextRun, secondsLeft);
  };

  const handleResetTimer = () => {
    const base = phase === "focus" ? FOCUS_SEC : BREAK_SEC;
    setRunning(false);
    setSecondsLeft(base);
    persistTimer(phase, false, base);
  };

  const handleSwitchPhase = () => {
    const nextPhase = phase === "focus" ? "break" : "focus";
    const nextSec = nextPhase === "focus" ? FOCUS_SEC : BREAK_SEC;
    setPhase(nextPhase);
    setRunning(false);
    setSecondsLeft(nextSec);
    persistTimer(nextPhase, false, nextSec);
  };

  const handleSelectStatus = (id) => {
    setStatusId(id);
    setShowStatusMenu(false);
    try {
      localStorage.setItem("chatterly_focus_status", id);
      window.dispatchEvent(new CustomEvent("chatterly-status-changed", { detail: id }));
    } catch {
      // ignore
    }
    if (id === "deep_focus") {
      toast.info("Deep Focus mode on — chat alert chimes muted.");
    }
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const currentStatus =
    STATUS_OPTIONS.find((s) => s.id === statusId) || STATUS_OPTIONS[0];
  const displayName = user?.name?.trim() || userEmail?.split("@")[0] || "Account";

  if (collapsed) {
    return (
      <div className="px-2 pb-3 pt-2 border-t border-[#D6CFBF] flex flex-col items-center gap-2 flex-shrink-0">
        <button
          type="button"
          onClick={handleToggleRun}
          title={`Study Timer ${mins}:${secs} (${running ? "Pause" : "Start"})`}
          className={`w-9 h-9 rounded-lg flex items-center justify-center border cursor-pointer transition ${
            running
              ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
              : "bg-[#F3EDE1] text-[#5C6B5C] border-[#D6CFBF] hover:bg-[#EDE7DA]"
          }`}
        >
          <Timer size={15} />
        </button>
        <Link
          href="/dashboard"
          title={`SM-2 Study Deck (${dueCount} due)`}
          className="relative w-9 h-9 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] flex items-center justify-center text-[#5C6B5C] hover:bg-[#EDE7DA] transition"
        >
          <Brain size={15} />
          {dueCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#3A4A3A] text-[#FDFAF5] text-[9px] font-semibold flex items-center justify-center">
              {dueCount}
            </span>
          )}
        </Link>
        <Link
          href="/profile"
          title={`${displayName} · ${currentStatus.label}`}
          className="relative w-9 h-9 rounded-full overflow-hidden border border-[#D6CFBF]"
        >
          {user?.image ? (
            <img src={user.image} alt={displayName} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-[#3A4A3A] flex items-center justify-center">
              <UserIcon size={14} className="text-[#F3EDE1]" />
            </div>
          )}
          <span
            className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#FDFAF5]"
            style={{ backgroundColor: currentStatus.dot }}
          />
        </Link>
        <button
          type="button"
          onClick={handleLogoutClick}
          disabled={loggingOut}
          title={loggingOut ? "Signing out…" : "Logout"}
          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#A09B92] hover:bg-[#FCEAEA] hover:text-[#B94040] bg-transparent border-none cursor-pointer transition disabled:opacity-50"
        >
          <LogOut size={15} />
        </button>
      </div>
    );
  }

  return (
    <div ref={footerRef} className="px-3 pb-3 pt-2.5 border-t border-[#D6CFBF] space-y-2 flex-shrink-0 relative">
      {/* Compact Study Pulse: Timer + Due Cards */}
      <div className="rounded-xl bg-[#F3EDE1] border border-[#E8E2D6] px-2.5 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={handleSwitchPhase}
            title="Switch Focus (25m) / Break (5m)"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5C6B5C] bg-transparent border-none cursor-pointer p-0"
          >
            {phase === "focus" ? <Timer size={12} /> : <Coffee size={12} />}
            <span>{phase === "focus" ? "Focus" : "Break"}</span>
          </button>
          <div className="flex items-center gap-1">
            <span className="font-mono text-xs font-semibold text-[#1C1F1A] tabular-nums">
              {mins}:{secs}
            </span>
            <button
              type="button"
              onClick={handleToggleRun}
              title={running ? "Pause timer" : "Start focus timer"}
              className="p-1 rounded bg-[#FDFAF5] border border-[#D6CFBF] text-[#3A4A3A] hover:bg-[#EDE7DA] cursor-pointer"
            >
              {running ? <Pause size={10} /> : <Play size={10} />}
            </button>
            <button
              type="button"
              onClick={handleResetTimer}
              title="Reset timer"
              className="p-1 rounded bg-transparent border-none text-[#A09B92] hover:text-[#1C1F1A] cursor-pointer"
            >
              <RotateCcw size={10} />
            </button>
          </div>
        </div>

        <Link
          href="/dashboard"
          className="flex items-center justify-between text-[11px] text-[#5C6B5C] hover:text-[#1C1F1A] no-underline pt-1 border-t border-[#E8E2D6]"
        >
          <span className="inline-flex items-center gap-1">
            <Brain size={11} /> Flashcards Deck
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
              dueCount > 0
                ? "bg-[#3A4A3A] text-[#FDFAF5]"
                : "bg-[#FDFAF5] text-[#7A7568] border border-[#D6CFBF]"
            }`}
          >
            {dueCount > 0 ? `${dueCount} due` : "Synced"}
          </span>
        </Link>
      </div>

      {/* Status Popover */}
      <AnimatePresence>
        {showStatusMenu && (
          <motion.div
            key="status-menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="absolute left-3 right-3 bottom-16 z-30 bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-lg p-1.5 space-y-0.5"
          >
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectStatus(opt.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs border-none cursor-pointer text-left transition-colors duration-150 ${
                  statusId === opt.id
                    ? "bg-[#EDF2EC] text-[#3A4A3A] font-medium"
                    : "bg-transparent text-[#4A4540] hover:bg-[#EDE7DA]"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: opt.dot }}
                />
                {opt.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile & Logout Footer Row */}
      <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-xl hover:bg-[#F3EDE1]/80 transition-colors duration-150">
        <button
          type="button"
          onClick={() => setShowStatusMenu((s) => !s)}
          className="flex items-center gap-2 min-w-0 flex-1 bg-transparent border-none p-0 text-left cursor-pointer"
          title="Change study status"
        >
          <div className="relative w-7 h-7 rounded-full overflow-hidden border border-[#D6CFBF] flex-shrink-0">
            {user?.image ? (
              <img src={user.image} alt={displayName} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-[#3A4A3A] flex items-center justify-center">
                <UserIcon size={12} className="text-[#F3EDE1]" />
              </div>
            )}
            <span
              className="absolute bottom-0 right-0 w-2 h-2 rounded-full border border-[#FDFAF5]"
              style={{ backgroundColor: currentStatus.dot }}
            />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#1C1F1A] truncate leading-tight">
              {displayName}
            </p>
            <p className="text-[10px] text-[#7A7568] truncate leading-tight">
              {currentStatus.label}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={handleLogoutClick}
          disabled={loggingOut}
          title={loggingOut ? "Signing out…" : "Logout"}
          className="p-1.5 rounded-lg text-[#A09B92] hover:bg-[#FCEAEA] hover:text-[#B94040] bg-transparent border-none cursor-pointer transition flex-shrink-0 disabled:opacity-50"
        >
          <LogOut size={14} />
        </button>
      </div>
    </div>
  );
}
