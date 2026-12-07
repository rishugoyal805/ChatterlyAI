"use client";

import React from "react";

export default function AddMemberModal({
  open,
  memberEmail,
  setMemberEmail,
  groupName,
  setGroupName,
  isGroup,
  busy,
  onClose,
  onSubmit,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-[2px] flex justify-center items-center z-50">
      <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl p-6 w-[90%] max-w-sm">
        <h2 className="serif text-[1.15rem] text-[#1C1F1A] mb-2">
          {isGroup ? "Add group member" : "Start a group chat"}
        </h2>
        <p className="text-xs text-[#7A7568] mb-4">
          Invite another ChatterlyAI user by email to collaborate together and mention @ai in the same conversation.
        </p>
        {!isGroup && (
          <>
            <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
              Group name (optional)
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Study Group"
              className="modal-input mb-4"
            />
          </>
        )}
        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Member email
        </label>
        <input
          type="email"
          value={memberEmail}
          onChange={(e) => setMemberEmail(e.target.value)}
          placeholder="member@example.com"
          className="modal-input mb-5"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#D6CFBF] text-sm text-[#7A7568] hover:bg-[#EDE7DA] transition cursor-pointer bg-transparent"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !memberEmail.trim()}
            onClick={onSubmit}
            className="px-4 py-2 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-sm hover:bg-[#1C1F1A] transition cursor-pointer border-none disabled:opacity-50"
          >
            {busy ? "Adding…" : "Add member"}
          </button>
        </div>
      </div>
    </div>
  );
}
