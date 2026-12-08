"use client";

import React, { useEffect, useState } from "react";
import { X, Users, UserPlus, LogOut, Trash2, Check, Shield, Link2, Copy } from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";

export default function GroupMembersDrawer({
  open,
  chatboxId,
  userEmail,
  onlineMap,
  onClose,
  onOpenAddMember,
  onGroupUpdated,
  onLeftChat,
}) {
  const [members, setMembers] = useState([]);
  const [isGroup, setIsGroup] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [inviteCode, setInviteCode] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadMembers = async () => {
    if (!chatboxId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/chatboxes/members?chatboxId=${chatboxId}`);
      const data = await res.json();
      if (res.ok) {
        setMembers(Array.isArray(data.members) ? data.members : []);
        setIsGroup(Boolean(data.isGroup));
        setGroupName(data.groupName || "");
        setInviteCode(data.inviteCode || null);
        setAdmins(Array.isArray(data.admins) ? data.admins : []);
      }
    } catch {
      toast.error("Could not load chat members.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && chatboxId) {
      loadMembers();
    }
  }, [open, chatboxId]);

  const handleCreateOrCopyInvite = async () => {
    if (!chatboxId) return;
    setBusy(true);
    try {
      let code = inviteCode;
      if (!code) {
        const res = await fetch("/api/chatboxes/invite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "create", chatboxId }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          toast.error(data.message || "Could not create invite link.");
          return;
        }
        code = data.inviteCode;
        setInviteCode(code);
      }
      const url = `${window.location.origin}/chat?invite=${code}`;
      const ok = await copyToClipboard(url);
      if (ok) toast.success("Group invite link copied!");
      else toast.info(`Invite link: ${url}`);
    } catch {
      toast.error("Could not create invite link.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAdmin = async (memberEmail) => {
    setBusy(true);
    try {
      const res = await fetch("/api/chatboxes/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_admin",
          chatboxId,
          memberEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not update admin role.");
        return;
      }
      toast.success("Updated admin role.");
      await loadMembers();
      onGroupUpdated?.({ admins: data.admins });
    } catch {
      toast.error("Failed to update role.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const callerIsAdmin =
    admins.length === 0 ||
    admins.some((a) => String(a).toLowerCase() === String(userEmail || "").toLowerCase());

  const handleRenameGroup = async () => {
    if (!groupName.trim()) {
      toast.error("Enter a group name.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/chatboxes/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rename_group",
          chatboxId,
          groupName: groupName.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to rename group.");
        return;
      }
      toast.success("Group name updated.");
      onGroupUpdated?.({ name: data.groupName });
    } catch {
      toast.error("Failed to rename group.");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberEmail) => {
    setBusy(true);
    try {
      const res = await fetch("/api/chatboxes/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "remove_member",
          chatboxId,
          memberEmail,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not remove member.");
        return;
      }
      toast.success(`Removed ${memberEmail}`);
      await loadMembers();
      onGroupUpdated?.({ participants: data.participants });
    } catch {
      toast.error("Failed to remove member.");
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/chatboxes/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "leave",
          chatboxId,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not leave chat.");
        return;
      }
      toast.success("You left the conversation.");
      onClose();
      onLeftChat?.(chatboxId);
    } catch {
      toast.error("Failed to leave chat.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm h-full bg-[#FDFAF5] border-l border-[#D6CFBF] shadow-2xl p-5 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E8E2D6]">
          <h2 className="serif text-[1.15rem] text-[#1C1F1A] flex items-center gap-2">
            <Users size={16} className="text-[#5C6B5C]" />
            Chat Members ({members.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]"
          >
            <X size={15} />
          </button>
        </div>

        {isGroup && (
          <div className="mt-4 pb-4 border-b border-[#E8E2D6] space-y-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A7568] mb-1.5">
                Group Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Enter group name"
                  className="modal-input text-xs py-1.5"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRenameGroup}
                  className="px-3 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer flex items-center gap-1"
                >
                  <Check size={12} /> Save
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCreateOrCopyInvite}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] text-xs font-medium text-[#3A4A3A] hover:bg-[#EDE7DA] cursor-pointer"
            >
              {inviteCode ? <Copy size={12} /> : <Link2 size={12} />}
              {inviteCode ? "Copy Group Invite Link" : "Create Group Invite Link"}
            </button>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7A7568]">
            Participants
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAddMember?.();
            }}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-[#EDE7DA] text-[#3A4A3A] border border-[#D6CFBF] cursor-pointer hover:bg-[#E2DBCC]"
          >
            <UserPlus size={12} /> Add Member
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {loading ? (
            <p className="text-xs text-[#7A7568] py-4 text-center">Loading members…</p>
          ) : (
            members.map((m) => {
              const isSelf = m.email.toLowerCase() === String(userEmail || "").toLowerCase();
              const isOnline = Boolean(onlineMap?.[m.email]);
              return (
                <div
                  key={m.email}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F3EDE1] border border-[#E8E2D6]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative w-8 h-8 rounded-full bg-[#3A4A3A] text-[#FDFAF5] text-xs font-semibold flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {m.image ? (
                        <img src={m.image} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        m.name?.[0]?.toUpperCase() || "U"
                      )}
                      {isOnline && (
                        <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#4CAF6A] border border-[#FDFAF5]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#1C1F1A] truncate flex items-center gap-1">
                        {m.name} {isSelf ? "(You)" : ""}
                        {m.isAdmin && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#EDF2EC] border border-[#B8C7B4] text-[#3A4A3A] font-semibold">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-[#7A7568] truncate">{m.email}</p>
                    </div>
                  </div>

                  {isGroup && !isSelf && callerIsAdmin && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleAdmin(m.email)}
                        title={m.isAdmin ? "Remove admin" : "Make admin"}
                        className="p-1.5 rounded-md text-[#3A4A3A] hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer"
                      >
                        <Shield size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRemoveMember(m.email)}
                        title="Remove from group"
                        className="p-1.5 rounded-md text-[#B94040] hover:bg-[#FCEAEA] bg-transparent border-none cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {isGroup && (
          <div className="pt-3 border-t border-[#E8E2D6]">
            <button
              type="button"
              disabled={busy}
              onClick={handleLeave}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#FCEAEA] text-[#B94040] border border-[#F5CACA] text-xs font-medium cursor-pointer hover:bg-[#F8D8D8]"
            >
              <LogOut size={13} /> Leave Group Chat
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
