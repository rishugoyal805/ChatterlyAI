"use client";

import React, { useState } from "react";
import { X, BarChart2, Plus, Trash2 } from "lucide-react";

export default function CreatePollModal({ open, onClose, onSubmit, busy }) {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);

  if (!open) return null;

  const handleOptionChange = (idx, value) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? value : o)));
  };

  const handleAddOption = () => {
    if (options.length < 6) {
      setOptions((prev) => [...prev, ""]);
    }
  };

  const handleRemoveOption = (idx) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreate = () => {
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || cleanOpts.length < 2) return;
    onSubmit({ question: question.trim(), options: cleanOpts, allowMultiple });
    setQuestion("");
    setOptions(["", ""]);
    setAllowMultiple(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl shadow-xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="serif text-[1.15rem] text-[#1C1F1A] flex items-center gap-2">
            <BarChart2 size={16} className="text-[#5C6B5C]" /> Create Poll
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
          >
            <X size={15} />
          </button>
        </div>

        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Question
        </label>
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask your group a question…"
          className="modal-input mb-4"
        />

        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Options
        </label>
        <div className="space-y-2 mb-3">
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input
                type="text"
                value={opt}
                onChange={(e) => handleOptionChange(idx, e.target.value)}
                placeholder={`Option ${idx + 1}`}
                className="modal-input flex-1"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(idx)}
                  title="Remove option"
                  className="p-2 rounded-lg border border-[#D6CFBF] bg-[#F3EDE1] hover:bg-[#FCEAEA] hover:border-[#F5CACA] text-[#7A7568] hover:text-[#B94040] cursor-pointer transition flex-shrink-0"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          ))}
        </div>

        {options.length < 6 && (
          <button
            type="button"
            onClick={handleAddOption}
            className="inline-flex items-center gap-1 text-xs text-[#5C6B5C] hover:text-[#1C1F1A] bg-transparent border-none cursor-pointer mb-4"
          >
            <Plus size={12} /> Add option
          </button>
        )}

        <div className="mb-4">
          <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
            Selection Type
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAllowMultiple(false)}
              className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition ${
                !allowMultiple
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#F3EDE1] text-[#4A4540] border-[#D6CFBF]"
              }`}
            >
              Single Select
            </button>
            <button
              type="button"
              onClick={() => setAllowMultiple(true)}
              className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition ${
                allowMultiple
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#F3EDE1] text-[#4A4540] border-[#D6CFBF]"
              }`}
            >
              Multiple Select
            </button>
          </div>
        </div>

        <div className="flex justify-end gap-2 mt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#D6CFBF] text-sm text-[#7A7568] hover:bg-[#EDE7DA] bg-transparent cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              busy ||
              !question.trim() ||
              options.filter((o) => o.trim()).length < 2
            }
            onClick={handleCreate}
            className="px-4 py-2 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-sm hover:bg-[#1C1F1A] border-none cursor-pointer disabled:opacity-50"
          >
            {busy ? "Creating…" : "Post Poll"}
          </button>
        </div>
      </div>
    </div>
  );
}
