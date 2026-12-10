"use client";

import React, { useEffect, useState } from "react";
import { Brain, RotateCw, Award, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cachedFetchJson, invalidateClientCache } from "@/lib/client-cache";

/**
 * Displays SM-2 spaced repetition deck stats + inline quick review AND recent
 * Mock Interview evaluation scores on the Dashboard.
 */
export default function StudyMasteryPanel() {
  const [deckStats, setDeckStats] = useState({ total: 0, due: 0, mastered: 0 });
  const [dueCards, setDueCards] = useState([]);
  const [scores, setScores] = useState([]);
  const [flipped, setFlipped] = useState(false);

  const applyDeck = (d) => {
    if (d?.stats) setDeckStats(d.stats);
    setDueCards(Array.isArray(d?.dueCards) ? d.dueCards : []);
  };

  const applyScores = (s) => {
    setScores(Array.isArray(s?.scores) ? s.scores.slice(0, 4) : []);
  };

  const loadData = async (force = false) => {
    try {
      const [deckOut, scoreOut] = await Promise.allSettled([
        cachedFetchJson("study_deck", "/api/study-deck", {
          force,
          onRevalidated: applyDeck,
        }),
        cachedFetchJson("interview_scores", "/api/interview-scores", {
          force,
          onRevalidated: applyScores,
        }),
      ]);
      if (deckOut.status === "fulfilled" && deckOut.value?.data) {
        applyDeck(deckOut.value.data);
      }
      if (scoreOut.status === "fulfilled" && scoreOut.value?.data) {
        applyScores(scoreOut.value.data);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  const currentCard = dueCards[0] || null;

  const handleGrade = async (rating) => {
    if (!currentCard) return;
    try {
      const res = await fetch("/api/study-deck", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: currentCard.id, rating }),
      });
      if (res.ok) {
        setFlipped(false);
        invalidateClientCache("study_deck");
        await loadData(true);
        try {
          sessionStorage.removeItem("chatterly_deck_due_cache");
          window.dispatchEvent(new CustomEvent("chatterly-deck-updated"));
        } catch {}
      }
    } catch {
      toast.error("Could not grade flashcard.");
    }
  };

  const handleDeleteCard = async (id) => {
    try {
      const res = await fetch(`/api/study-deck?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setFlipped(false);
        invalidateClientCache("study_deck");
        await loadData(true);
        try {
          sessionStorage.removeItem("chatterly_deck_due_cache");
          window.dispatchEvent(new CustomEvent("chatterly-deck-updated"));
        } catch {}
      }
    } catch {
      toast.error("Could not remove card.");
    }
  };

  if (deckStats.total === 0 && scores.length === 0) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
      {deckStats.total > 0 && (
        <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain size={16} className="text-[#5C6B5C]" />
              <h3 className="serif text-base text-[#1C1F1A]">
                Spaced-Repetition Mastery
              </h3>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded-full bg-[#EDF2EC] text-[#3A4A3A] border border-[#B8C7B4]">
                {deckStats.mastered}/{deckStats.total} mastered
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFF8E7] text-[#8A6500] border border-[#E8D599]">
                {deckStats.due} due
              </span>
            </div>
          </div>

          {currentCard ? (
            <div className="space-y-3">
              <div
                onClick={() => setFlipped((f) => !f)}
                className="p-4 rounded-xl bg-[#F3EDE1] border border-[#D6CFBF] cursor-pointer min-h-[110px] flex flex-col justify-between hover:border-[#5C6B5C] transition"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-[#5C6B5C] font-semibold">
                    {currentCard.deckName} · {flipped ? "Answer" : "Question"}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCard(currentCard.id);
                    }}
                    className="p-1 text-[#A09B92] hover:text-[#B94040] bg-transparent border-none cursor-pointer"
                    title="Delete card"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-[#1C1F1A] whitespace-pre-wrap">
                  {flipped ? currentCard.back : currentCard.front}
                </p>
                <span className="text-[10px] text-[#7A7568] inline-flex items-center gap-1 mt-2">
                  <RotateCw size={10} /> Click card to flip
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { id: "again", label: "Again", cls: "bg-[#FCEAEA] text-[#B94040] border-[#F5CACA]" },
                  { id: "hard", label: "Hard", cls: "bg-[#FFF8E7] text-[#8A6500] border-[#E8D599]" },
                  { id: "good", label: "Good", cls: "bg-[#EDF2EC] text-[#3A4A3A] border-[#B8C7B4]" },
                  { id: "easy", label: "Easy", cls: "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]" },
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleGrade(b.id)}
                    className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${b.cls}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#5C6B5C] bg-[#F3EDE1] rounded-lg px-3.5 py-4 text-center">
              All flashcards reviewed for today! Keep building your streak in Study Tools.
            </p>
          )}
        </div>
      )}

      {scores.length > 0 && (
        <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award size={16} className="text-[#5C6B5C]" />
            <h3 className="serif text-base text-[#1C1F1A]">
              Mock Interview Scores
            </h3>
          </div>
          <div className="space-y-2.5">
            {scores.map((s) => (
              <div
                key={s.id}
                className="p-3 rounded-lg bg-[#F3EDE1] border border-[#E8E2D6] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1C1F1A] truncate">
                    {s.topic}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#3A4A3A] text-[#FDFAF5]">
                    {s.overall}/10
                  </span>
                </div>
                <p className="text-[11px] text-[#7A7568]">
                  Clarity: {s.clarity}/10 · Depth: {s.technicalDepth}/10
                </p>
                <p className="text-xs text-[#4A4540]">{s.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
