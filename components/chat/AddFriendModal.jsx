"use client";

import React from "react";

export default function AddFriendModal({
  open,
  newFriendName,
  setNewFriendName,
  newFriendInput,
  setNewFriendInput,
  onClose,
  onSubmit,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-[2px] flex justify-center items-center z-50">
      <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl p-6 w-[90%] max-w-sm">
        <h2 className="serif text-[1.15rem] text-[#1C1F1A] mb-2">
          Send friend request
        </h2>
        <p className="text-xs text-[#7A7568] mb-4">
          Your friend can accept or decline your request from their chat or notifications.
        </p>
        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Nickname (optional)
        </label>
        <input
          type="text"
          value={newFriendName}
          onChange={(e) => setNewFriendName(e.target.value)}
          placeholder="Friend's display name"
          className="modal-input mb-4"
        />
        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Email or nickname
        </label>
        <input
          type="text"
          value={newFriendInput}
          onChange={(e) => setNewFriendInput(e.target.value)}
          placeholder="Friend's email"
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
            onClick={onSubmit}
            className="px-4 py-2 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-sm hover:bg-[#1C1F1A] transition cursor-pointer border-none"
          >
            Send request
          </button>
        </div>
      </div>
    </div>
  );
}
