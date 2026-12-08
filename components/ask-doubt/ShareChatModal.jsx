"use client";

import React, { useEffect, useState } from "react";
import { X, Lock, Globe, Users, Trash2 } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";

export default function ShareChatModal({
  open,
  onClose,
  searchQuery,
  setSearchQuery,
  setSelectedUser,
  shareMessage,
  setShareMessage,
  convoId,
  userAiChats,
  isTogglingPublic,
  handleTogglePublicShare,
  handleSendShare,
}) {
  const [collaborators, setCollaborators] = useState([]);
  const [loadingCollabs, setLoadingCollabs] = useState(false);

  const loadCollaborators = async () => {
    if (!convoId || convoId === "Temporary Chat") return;
    setLoadingCollabs(true);
    try {
      const res = await fetch(`/api/share-chat/collaborators?convoId=${convoId}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.collaborators)) {
        setCollaborators(data.collaborators);
      }
    } catch {
      // ignore
    } finally {
      setLoadingCollabs(false);
    }
  };

  useEffect(() => {
    if (open && convoId && convoId !== "Temporary Chat") {
      loadCollaborators();
    }
  }, [open, convoId]);

  const handleRemoveCollaborator = async (targetUserId) => {
    try {
      const res = await fetch("/api/share-chat/collaborators", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, targetUserId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not remove collaborator.");
        return;
      }
      toast.success("Collaborator removed.");
      setCollaborators((prev) => prev.filter((c) => c.userId !== targetUserId));
    } catch {
      toast.error("Failed to remove collaborator.");
    }
  };

  if (!open) return null;

  const activeChat = userAiChats.find((c) => c.convoId === convoId);
  const isPub = Boolean(activeChat?.isPublic);
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/share/${convoId}`
      : `/share/${convoId}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
      <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl p-6 w-[90%] max-w-md relative">
        <h2 className="serif text-[1.15rem] text-[#1C1F1A] mb-5">
          Share this Chat
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-4 w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
        >
          <X size={15} />
        </button>

        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Add people
        </label>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setSelectedUser({ email: e.target.value });
          }}
          placeholder="Enter email"
          className="modal-input mb-4"
        />

        <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
          Message
        </label>
        <textarea
          value={shareMessage}
          onChange={(e) => setShareMessage(e.target.value)}
          placeholder="Add a message…"
          className="modal-input mb-4"
          rows={3}
          style={{ resize: "vertical" }}
        />

        <div className="flex items-center gap-2 text-xs text-[#A09B92] mb-4 bg-[#F3EDE1] border border-[#D6CFBF] rounded-lg px-3 py-2">
          <Lock size={12} />
          Private collaborators can edit; or enable a public read-only link below
        </div>

        <div className="mb-5 p-3 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#1C1F1A]">
              <Globe size={13} className="text-[#5C6B5C]" /> Public Read-Only Link
            </span>
            <button
              type="button"
              disabled={isTogglingPublic}
              onClick={handleTogglePublicShare}
              className={`text-xs px-2.5 py-1 rounded-md border cursor-pointer transition ${
                isPub
                  ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                  : "bg-[#FDFAF5] text-[#4A4540] border-[#D6CFBF]"
              }`}
            >
              {isPub ? "Enabled" : "Enable"}
            </button>
          </div>
          {isPub && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={publicUrl}
                className="modal-input text-xs py-1.5"
              />
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(publicUrl);
                  if (ok) {
                    toast.success("Public link copied!");
                  } else {
                    toast.error("Could not copy link. Please copy it from the box.");
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer flex-shrink-0"
              >
                Copy
              </button>
            </div>
          )}
        </div>

        <div className="mb-4 p-3 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium text-[#1C1F1A]">
            <Users size={13} className="text-[#5C6B5C]" /> Collaborators ({collaborators.length})
          </p>
          {loadingCollabs ? (
            <p className="text-[11px] text-[#7A7568]">Loading collaborators…</p>
          ) : collaborators.length <= 1 ? (
            <p className="text-[11px] text-[#7A7568]">Only you have edit access right now.</p>
          ) : (
            <div className="space-y-1.5 max-h-28 overflow-y-auto">
              {collaborators.map((c) => (
                <div
                  key={c.userId}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#FDFAF5] border border-[#E8E2D6] text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#1C1F1A] truncate block">
                      {c.email} {c.isSelf ? "(You)" : ""}
                    </span>
                    <span className="text-[10px] text-[#7A7568]">
                      {c.isPrimary ? "Primary Owner" : "Editor"}
                    </span>
                  </div>
                  {!c.isPrimary && !c.isSelf && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCollaborator(c.userId)}
                      className="p-1 rounded text-[#B94040] hover:bg-[#FCEAEA] bg-transparent border-none cursor-pointer"
                      title="Remove access"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSendShare("gmail")}
            className="flex items-center gap-1.5 text-sm bg-[#3A4A3A] text-[#FDFAF5] px-3 py-2 rounded-lg hover:bg-[#1C1F1A] transition cursor-pointer border-none"
          >
            <img src="/gmail.png" alt="Gmail" className="w-4 h-4" /> Gmail
          </button>
          <button
            type="button"
            onClick={() => handleSendShare("whatsapp")}
            className="flex items-center gap-1.5 text-sm bg-[#2A6B3A] text-white px-3 py-2 rounded-lg hover:bg-[#1E5229] transition cursor-pointer border-none"
          >
            <FaWhatsapp size={14} /> WhatsApp
          </button>
          <button
            type="button"
            onClick={() => handleSendShare("ChatterlyAI")}
            className="flex items-center gap-1.5 text-sm bg-[#FDFAF5] border border-[#D6CFBF] text-[#1C1F1A] px-3 py-2 rounded-lg hover:bg-[#EDE7DA] transition cursor-pointer"
          >
            <img src="/chatterly_logo.png" alt="ChatterlyAI" className="w-4 h-4 rounded" /> Send
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto text-sm text-[#7A7568] px-3 py-2 rounded-lg hover:bg-[#EDE7DA] transition cursor-pointer bg-transparent border-none"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
