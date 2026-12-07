"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, MessageSquare, Sparkles } from "lucide-react";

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

  if (!open) return null;

  const totalCount = results.aiResults.length + results.friendResults.length;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4 bg-black/35 backdrop-blur-[2px]"
      onClick={() => setOpen(false)}
    >
      <div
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
            placeholder="Search all AI and friend messages… (Esc to close)"
            className="flex-1 bg-transparent border-none outline-none text-sm text-[#1C1F1A] placeholder-[#A09B92]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs px-2 py-0.5 rounded bg-[#EDE7DA] text-[#7A7568] border-none cursor-pointer hover:text-[#1C1F1A]"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
            aria-label="Close search"
          >
            <X size={15} />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[55vh] overflow-y-auto p-3 space-y-4">
          {query.trim().length < 2 && (
            <p className="text-xs text-[#A09B92] text-center py-6">
              Type at least 2 characters to search your AI doubts and friend chats.
            </p>
          )}

          {loading && (
            <p className="text-xs text-[#7A7568] text-center py-6">Searching…</p>
          )}

          {error && (
            <p className="text-xs text-[#B94040] text-center py-4">{error}</p>
          )}

          {!loading && !error && query.trim().length >= 2 && totalCount === 0 && (
            <p className="text-xs text-[#A09B92] text-center py-6">
              No messages matched &ldquo;{query.trim()}&rdquo;.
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
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-transparent hover:border-[#D6CFBF] cursor-pointer transition"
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
                    className="w-full text-left px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-transparent hover:border-[#D6CFBF] cursor-pointer transition"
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
      </div>
    </div>
  );
}
