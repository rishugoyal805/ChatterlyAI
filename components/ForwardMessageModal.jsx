"use client";

import React, { useEffect, useState } from "react";
import { X, Forward, Users } from "lucide-react";
import { toast } from "sonner";
import { cachedFetchJson } from "@/lib/client-cache";

export default function ForwardMessageModal({
  open,
  messageText,
  senderLabel,
  onClose,
  onForwarded,
}) {
  const [friends, setFriends] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sendingId, setSendingId] = useState(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    cachedFetchJson("friends", "/api/get-friends", {
      onRevalidated: (freshData) => {
        if (active && Array.isArray(freshData?.friends)) {
          setFriends(freshData.friends);
        }
      },
    })
      .then(({ data }) => {
        if (active && Array.isArray(data?.friends)) {
          setFriends(data.friends);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleForward = async (friend) => {
    setSendingId(friend.chatbox_id);
    try {
      const res = await fetch("/api/forward-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: messageText,
          targetChatboxId: friend.chatbox_id,
          forwardedFrom: senderLabel || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Could not forward message.");
        return;
      }
      toast.success(`Forwarded to ${friend.name || friend.email}`);
      if (typeof onForwarded === "function") {
        onForwarded(data.message, friend);
      }
      onClose();
    } catch {
      toast.error("Failed to forward message.");
    } finally {
      setSendingId(null);
    }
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
        <div className="flex items-center justify-between mb-3">
          <h2 className="serif text-[1.15rem] text-[#1C1F1A] flex items-center gap-2">
            <Forward size={16} className="text-[#5C6B5C]" /> Forward Message
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
          >
            <X size={15} />
          </button>
        </div>

        <div className="mb-4 p-2.5 rounded-lg bg-[#F3EDE1] border border-[#E8E2D6] text-xs text-[#4A4540] line-clamp-3">
          {messageText}
        </div>

        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A7568] mb-2">
          Select friend or group chat
        </p>

        <div className="max-h-60 overflow-y-auto space-y-1.5">
          {loading && (
            <p className="text-xs text-[#7A7568] py-4 text-center">Loading chats…</p>
          )}
          {!loading && friends.length === 0 && (
            <p className="text-xs text-[#A09B92] py-4 text-center">
              No friend or group chats available yet.
            </p>
          )}
          {friends.map((f) => (
            <button
              key={f.chatbox_id}
              type="button"
              disabled={sendingId === f.chatbox_id}
              onClick={() => handleForward(f)}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F3EDE1]/60 hover:bg-[#EDE7DA] border border-[#E8E2D6] text-left cursor-pointer transition disabled:opacity-50"
            >
              <span className="flex items-center gap-2 min-w-0">
                {f.isGroup && <Users size={13} className="text-[#5C6B5C] flex-shrink-0" />}
                <span className="text-xs font-medium text-[#1C1F1A] truncate">
                  {f.name || f.email}
                </span>
              </span>
              <span className="text-[11px] text-[#3A4A3A] font-medium flex-shrink-0">
                {sendingId === f.chatbox_id ? "Sending…" : "Send"}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
