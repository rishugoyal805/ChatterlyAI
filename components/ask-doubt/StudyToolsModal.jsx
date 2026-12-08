"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  GraduationCap,
  RotateCw,
  CheckCircle2,
  XCircle,
  Layers,
  BookmarkPlus,
  Brain,
} from "lucide-react";
import { toast } from "sonner";

export default function StudyToolsModal({
  open,
  convoId,
  deckName = "AI Study Deck",
  onClose,
}) {
  const [mode, setMode] = useState("quiz");
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState([]);
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [savingDeck, setSavingDeck] = useState(false);
  const [dueCards, setDueCards] = useState([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewFlipped, setReviewFlipped] = useState(false);

  const loadDueCards = async () => {
    try {
      const res = await fetch("/api/study-deck");
      if (res.ok) {
        const data = await res.json();
        setDueCards(Array.isArray(data?.dueCards) ? data.dueCards : []);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (open) loadDueCards();
  }, [open]);

  if (!open) return null;

  const generate = async (targetMode) => {
    setMode(targetMode);
    setLoading(true);
    setItems([]);
    setSelectedAnswers({});
    setCardIndex(0);
    setFlipped(false);

    try {
      const res = await fetch("/api/study-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, mode: targetMode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not generate study material.");
        return;
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      setUsedFallback(Boolean(data.usedFallback));
    } catch {
      toast.error("Failed to generate study tools.");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveCardsToDeck = async (cardsToSave, label) => {
    if (!cardsToSave.length || savingDeck) return;
    setSavingDeck(true);
    try {
      const res = await fetch("/api/study-deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convoId,
          deckName: label || deckName,
          cards: cardsToSave,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(
          data.added > 0
            ? `Saved ${data.added} new card(s) to your Spaced Repetition Deck!`
            : "These cards are already in your Study Deck."
        );
        await loadDueCards();
        try {
          sessionStorage.removeItem("chatterly_deck_due_cache");
          window.dispatchEvent(new CustomEvent("chatterly-deck-updated"));
        } catch {}
      } else {
        toast.error(data.message || "Could not save deck.");
      }
    } catch {
      toast.error("Failed to save study deck.");
    } finally {
      setSavingDeck(false);
    }
  };

  const handleGradeDueCard = async (rating) => {
    const current = dueCards[reviewIdx];
    if (!current) return;
    try {
      const res = await fetch("/api/study-deck", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId: current.id, rating }),
      });
      if (res.ok) {
        const remaining = dueCards.filter((_, i) => i !== reviewIdx);
        setDueCards(remaining);
        setReviewIdx(0);
        setReviewFlipped(false);
        try {
          sessionStorage.removeItem("chatterly_deck_due_cache");
          window.dispatchEvent(new CustomEvent("chatterly-deck-updated"));
        } catch {}
      }
    } catch {
      toast.error("Could not save review grade.");
    }
  };

  const correctCount =
    mode === "quiz"
      ? items.reduce(
          (acc, q, idx) =>
            selectedAnswers[idx] === q.answerIndex ? acc + 1 : acc,
          0
        )
      : 0;

  const missedQuizCards =
    mode === "quiz"
      ? items
          .filter(
            (q, idx) =>
              selectedAnswers[idx] !== undefined &&
              selectedAnswers[idx] !== q.answerIndex
          )
          .map((q) => ({
            front: q.question,
            back: `${q.options?.[q.answerIndex] || ""}${
              q.explanation ? `\n\n${q.explanation}` : ""
            }`,
          }))
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E2D6]">
          <div className="flex items-center gap-2">
            <GraduationCap size={18} className="text-[#5C6B5C]" />
            <h2 className="serif text-[1.2rem] text-[#1C1F1A]">Study Tools</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
          >
            <X size={15} />
          </button>
        </div>

        {/* Mode Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 bg-[#F3EDE1] border-b border-[#E8E2D6]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => generate("quiz")}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition ${
                mode === "quiz" && items.length > 0
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#FDFAF5] text-[#4A4540] border-[#D6CFBF] hover:bg-[#EDE7DA]"
              }`}
            >
              Generate Quiz
            </button>
            <button
              type="button"
              onClick={() => generate("flashcards")}
              disabled={loading}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition flex items-center gap-1.5 ${
                mode === "flashcards" && items.length > 0
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#FDFAF5] text-[#4A4540] border-[#D6CFBF] hover:bg-[#EDE7DA]"
              }`}
            >
              <Layers size={12} /> Generate Flashcards
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("review");
                setReviewIdx(0);
                setReviewFlipped(false);
                loadDueCards();
              }}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition flex items-center gap-1.5 ${
                mode === "review"
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#FDFAF5] text-[#4A4540] border-[#D6CFBF] hover:bg-[#EDE7DA]"
              }`}
            >
              <Brain size={12} /> Review Due ({dueCards.length})
            </button>
          </div>
          {mode === "quiz" && items.length > 0 && (
            <span className="text-xs font-medium text-[#3A4A3A]">
              Score: {correctCount} / {items.length}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode !== "review" && !loading && items.length === 0 && (
            <div className="text-center py-10 space-y-2">
              <p className="text-sm text-[#4A4540]">
                Turn this doubt-solving chat into an interactive quiz or spaced-repetition flashcard deck.
              </p>
              <p className="text-xs text-[#A09B92]">
                Choose <strong>Generate Quiz</strong>, <strong>Generate Flashcards</strong>, or <strong>Review Due</strong> above.
              </p>
            </div>
          )}

          {loading && (
            <div className="py-12 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-[#D6CFBF] border-t-[#3A4A3A] rounded-full animate-spin mx-auto" />
              <p className="text-xs text-[#7A7568]">Preparing study material…</p>
            </div>
          )}

          {mode !== "review" && !loading && usedFallback && items.length > 0 && (
            <p className="text-[11px] text-[#7A7568] bg-[#F3EDE1] border border-[#E8E2D6] rounded-lg px-3 py-1.5">
              Generated quick study review directly from your chat Q&amp;A history.
            </p>
          )}

          {/* Quiz View */}
          {!loading && mode === "quiz" && items.length > 0 && (
            <div className="space-y-4">
              {missedQuizCards.length > 0 && (
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#EDF2EC] border border-[#B8C7B4]">
                  <span className="text-xs text-[#3A4A3A]">
                    {missedQuizCards.length} missed question(s) ready to review later
                  </span>
                  <button
                    type="button"
                    disabled={savingDeck}
                    onClick={() => handleSaveCardsToDeck(missedQuizCards, deckName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer disabled:opacity-50"
                  >
                    <BookmarkPlus size={12} /> Save Missed to Deck
                  </button>
                </div>
              )}
              {items.map((q, qIdx) => {
                const chosen = selectedAnswers[qIdx];
                const answered = chosen !== undefined;
                return (
                  <div
                    key={qIdx}
                    className="p-4 rounded-xl bg-[#F3EDE1]/60 border border-[#D6CFBF] space-y-2.5"
                  >
                    <p className="text-sm font-medium text-[#1C1F1A]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="space-y-1.5">
                      {(q.options || []).map((opt, optIdx) => {
                        const isCorrect = optIdx === q.answerIndex;
                        const isPicked = chosen === optIdx;
                        let cls =
                          "bg-[#FDFAF5] border-[#D6CFBF] text-[#1C1F1A] hover:bg-[#EDE7DA]";
                        if (answered) {
                          if (isCorrect) {
                            cls =
                              "bg-[#EDF2EC] border-[#5C6B5C] text-[#1C1F1A] font-medium";
                          } else if (isPicked) {
                            cls = "bg-[#FCEAEA] border-[#B94040] text-[#B94040]";
                          }
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() =>
                              setSelectedAnswers((prev) => ({
                                ...prev,
                                [qIdx]: optIdx,
                              }))
                            }
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 cursor-pointer transition ${cls}`}
                          >
                            <span>{opt}</span>
                            {answered && isCorrect && (
                              <CheckCircle2 size={14} className="text-[#3A4A3A] flex-shrink-0" />
                            )}
                            {answered && isPicked && !isCorrect && (
                              <XCircle size={14} className="text-[#B94040] flex-shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {answered && q.explanation && (
                      <p className="text-xs text-[#5C6B5C] pt-1">
                        {q.explanation}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Flashcards View */}
          {!loading && mode === "flashcards" && items.length > 0 && (
            <div className="space-y-4 py-2">
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingDeck}
                  onClick={() => handleSaveCardsToDeck(items, deckName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer hover:bg-[#1C1F1A] disabled:opacity-50"
                >
                  <BookmarkPlus size={12} />
                  {savingDeck ? "Saving…" : "Save Deck for SM-2 Review"}
                </button>
              </div>
              <div
                onClick={() => setFlipped((f) => !f)}
                className="min-h-[210px] p-6 rounded-2xl bg-[#F3EDE1] border-2 border-[#D6CFBF] flex flex-col items-center justify-center text-center cursor-pointer select-none transition hover:border-[#5C6B5C]"
              >
                <span className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#5C6B5C] mb-3">
                  {flipped ? "Answer" : "Question"} · Card {cardIndex + 1} of {items.length}
                </span>
                <p className="text-sm md:text-base text-[#1C1F1A] leading-relaxed max-w-lg whitespace-pre-wrap">
                  {flipped ? items[cardIndex]?.back : items[cardIndex]?.front}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-[11px] text-[#7A7568]">
                  <RotateCw size={11} /> Click card to flip
                </span>
              </div>

              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={cardIndex === 0}
                  onClick={() => {
                    setCardIndex((i) => Math.max(0, i - 1));
                    setFlipped(false);
                  }}
                  className="px-4 py-1.5 rounded-lg border border-[#D6CFBF] bg-[#FDFAF5] text-xs text-[#4A4540] cursor-pointer disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={cardIndex >= items.length - 1}
                  onClick={() => {
                    setCardIndex((i) => Math.min(items.length - 1, i + 1));
                    setFlipped(false);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {/* SM-2 Due Cards Review */}
          {mode === "review" && (
            <div className="space-y-4 py-2">
              {dueCards.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <p className="text-sm font-medium text-[#3A4A3A]">
                    All caught up! No cards due right now.
                  </p>
                  <p className="text-xs text-[#7A7568]">
                    Generate flashcards or save wrong quiz questions to build your SM-2 deck.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    onClick={() => setReviewFlipped((f) => !f)}
                    className="min-h-[210px] p-6 rounded-2xl bg-[#F3EDE1] border-2 border-[#D6CFBF] flex flex-col items-center justify-center text-center cursor-pointer select-none transition hover:border-[#5C6B5C]"
                  >
                    <span className="text-[10px] uppercase tracking-[0.12em] font-semibold text-[#5C6B5C] mb-2">
                      {dueCards[reviewIdx]?.deckName} · {reviewFlipped ? "Answer" : "Prompt"} ({dueCards.length} due)
                    </span>
                    <p className="text-sm md:text-base text-[#1C1F1A] leading-relaxed max-w-lg whitespace-pre-wrap">
                      {reviewFlipped
                        ? dueCards[reviewIdx]?.back
                        : dueCards[reviewIdx]?.front}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-[11px] text-[#7A7568]">
                      <RotateCw size={11} /> Click to reveal answer
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { id: "again", label: "Again", sub: "1d", cls: "bg-[#FCEAEA] text-[#B94040] border-[#F5CACA]" },
                      { id: "hard", label: "Hard", sub: "Short", cls: "bg-[#FFF8E7] text-[#8A6500] border-[#E8D599]" },
                      { id: "good", label: "Good", sub: "Standard", cls: "bg-[#EDF2EC] text-[#3A4A3A] border-[#B8C7B4]" },
                      { id: "easy", label: "Easy", sub: "Boost", cls: "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]" },
                    ].map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleGradeDueCard(btn.id)}
                        className={`py-2 px-2 rounded-xl border text-center cursor-pointer transition ${btn.cls}`}
                      >
                        <div className="text-xs font-semibold">{btn.label}</div>
                        <div className="text-[10px] opacity-75">{btn.sub}</div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
