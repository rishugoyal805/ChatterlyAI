"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Search,
  X,
  MessageSquare,
  Sparkles,
  LayoutDashboard,
  Lightbulb,
  MessageCircleMore,
  User,
  Moon,
  Plus,
  ArrowRight,
} from "lucide-react";

const QUICK_COMMANDS = [
  {
    id: "go-dashboard",
    label: "Go to Dashboard",
    hint: "Overview, streak & study flashcards",
    keywords: "dashboard home analytics notes flashcards",
    type: "route",
    href: "/dashboard",
    Icon: LayoutDashboard,
  },
  {
    id: "go-ask-doubt",
    label: "Open AI Chatbot",
    hint: "Doubt solver, PDF Q&A & Mock Interview",
    keywords: "ask doubt ai chatbot tutor code",
    type: "route",
    href: "/ask-doubt",
    Icon: Lightbulb,
  },
  {
    id: "new-ai-chat",
    label: "Start New AI Chat",
    hint: "Create a fresh saved AI study thread",
    keywords: "new chat create ai thread",
    type: "new_chat",
    Icon: Plus,
  },
  {
    id: "go-friends",
    label: "Open Chat with Friends",
    hint: "DMs, group chats, polls & Study Room",
    keywords: "friends group study room whiteboard chat",
    type: "route",
    href: "/chat",
    Icon: MessageCircleMore,
  },
  {
    id: "go-profile",
    label: "Account & Blocked Users",
    hint: "Profile, password, export & blocked contacts",
    keywords: "profile settings password blocked export",
    type: "route",
    href: "/profile",
    Icon: User,
  },
  {
    id: "toggle-theme",
    label: "Toggle Dark / Light Theme",
    hint: "Switch workspace appearance immediately",
    keywords: "theme dark light mode appearance",
    type: "toggle_theme",
    Icon: Moon,
  },
];

export default function GlobalSearchModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState({ aiResults: [], friendResults: [] });
  const inputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("open-global-search", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("open-global-search", onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 30);
    } else {
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults({ aiResults: [], friendResults: [] });
      setLoading(false);
      setError("");
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.message || "Search failed.");
          return;
        }
        setResults({
          aiResults: data.aiResults || [],
          friendResults: data.friendResults || [],
        });
      } catch (err) {
        if (err.name !== "AbortError") {
          setError("Could not search messages.");
        }
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const runQuickCommand = async (cmd) => {
    setOpen(false);
    setQuery("");
    if (cmd.type === "route" && cmd.href) {
      router.push(cmd.href);
    } else if (cmd.type === "toggle_theme") {
      try {
        const root = document.documentElement;
        const nextDark = !root.classList.contains("dark");
        root.classList.toggle("dark", nextDark);
        localStorage.setItem("chatterly_theme", nextDark ? "dark" : "light");
        window.dispatchEvent(new CustomEvent("chatterly-theme-changed"));
      } catch {
        // ignore
      }
    } else if (cmd.type === "new_chat") {
      try {
        const res = await fetch("/api/create-new-chat", { method: "POST" });
        const data = await res.json();
        if (res.ok && data?.convoId) {
          router.push(`/ask-doubt?convoId=${data.convoId}`);
          return;
        }
      } catch {
        // ignore fallback
      }
      router.push("/ask-doubt");
    }
  };

  const trimmedQuery = query.trim().toLowerCase();
  const matchingCommands = trimmedQuery
    ? QUICK_COMMANDS.filter(
        (c) =>
          c.label.toLowerCase().includes(trimmedQuery) ||
          c.hint.toLowerCase().includes(trimmedQuery) ||
          c.keywords.includes(trimmedQuery)
      )
    : QUICK_COMMANDS;

  const totalMessageResults = results.aiResults.length + results.friendResults.length;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="global-command-palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[100] flex items-start justify-center pt-[10vh] px-4 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-xl bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E8E2D6]">
              <Search size={16} className="text-[#5C6B5C] flex-shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to page, run action, or search messages… (Esc to close)"
                className="flex-1 bg-transparent border-none outline-none text-sm text-[#1C1F1A] placeholder-[#A09B92]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="text-xs px-2 py-0.5 rounded bg-[#EDE7DA] text-[#7A7568] border-none cursor-pointer hover:text-[#1C1F1A] transition-colors"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568] transition-colors"
                aria-label="Close command palette"
              >
                <X size={15} />
              </button>
            </div>

            {/* Results & Quick Actions */}
            <div className="max-h-[58vh] overflow-y-auto p-3 space-y-4 thin-scroll">
              {matchingCommands.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6B5C] px-2 mb-1.5">
                    Quick Navigation &amp; Actions
                  </p>
                  <div className="space-y-1">
                    {matchingCommands.map((cmd) => {
                      const Icon = cmd.Icon;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onClick={() => runQuickCommand(cmd)}
                          className="w-full flex items-center justify-between gap-3 text-left px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-transparent hover:border-[#D6CFBF] cursor-pointer transition-all duration-150"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-7 h-7 rounded-md bg-[#FDFAF5] border border-[#D6CFBF] flex items-center justify-center text-[#5C6B5C] flex-shrink-0">
                              <Icon size={14} />
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#1C1F1A] truncate">
                                {cmd.label}
                              </p>
                              <p className="text-[11px] text-[#7A7568] truncate">
                                {cmd.hint}
                              </p>
                            </div>
                          </div>
                          <ArrowRight size={13} className="text-[#A09B92] flex-shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {loading && (
                <p className="text-xs text-[#7A7568] text-center py-4">Searching messages…</p>
              )}

              {error && (
                <p className="text-xs text-[#B94040] text-center py-3">{error}</p>
              )}

              {!loading &&
                !error &&
                trimmedQuery.length >= 2 &&
                totalMessageResults === 0 &&
                matchingCommands.length === 0 && (
                  <p className="text-xs text-[#A09B92] text-center py-6">
                    No commands or messages matched &ldquo;{query.trim()}&rdquo;.
                  </p>
                )}

              {results.aiResults.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6B5C] px-2 mb-1.5 flex items-center gap-1.5">
                    <Sparkles size={12} /> AI Doubt Chats ({results.aiResults.length})
                  </p>
                  <div className="space-y-1">
                    {results.aiResults.map((item) => (
                      <button
                        key={`ai-${item.messageId}`}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(`/ask-doubt?convoId=${item.convoId}`);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-transparent hover:border-[#D6CFBF] cursor-pointer transition-all duration-150"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-[#1C1F1A] truncate">
                            {item.chatName || "AI Chat"}
                          </span>
                          <span className="text-[10px] text-[#7A7568] uppercase">
                            {item.role}
                          </span>
                        </div>
                        <p className="text-xs text-[#4A4540] line-clamp-2">
                          {item.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.friendResults.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6B5C] px-2 mb-1.5 flex items-center gap-1.5">
                    <MessageSquare size={12} /> Friend &amp; Group Chats ({results.friendResults.length})
                  </p>
                  <div className="space-y-1">
                    {results.friendResults.map((item) => (
                      <button
                        key={`fr-${item.messageId}`}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          router.push(`/chat?chatboxId=${item.chatboxId}`);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-transparent hover:border-[#D6CFBF] cursor-pointer transition-all duration-150"
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-[#1C1F1A] truncate">
                            {item.friendName || "Friend Chat"}
                          </span>
                          <span className="text-[10px] text-[#7A7568] truncate max-w-[160px]">
                            {item.senderEmail}
                          </span>
                        </div>
                        <p className="text-xs text-[#4A4540] line-clamp-2">
                          {item.snippet}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
