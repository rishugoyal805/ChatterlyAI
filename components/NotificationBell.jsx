"use client";

import { useState, useEffect, useRef } from "react";
import { Bell, Check, X, UserPlus, Share2, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { cachedFetchJson, invalidateClientCache } from "@/lib/client-cache";

export default function NotificationBell({ onFriendAccepted }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const panelRef = useRef(null);
  const lastFetchedAtRef = useRef(0);
  const router = useRouter();

  const applyPayload = (data) => {
    setNotifications(data?.notifications || []);
    setPendingRequests(data?.pendingRequests || []);
    setUnreadCount(
      (data?.unreadCount || 0) + (data?.pendingRequests?.length || 0)
    );
  };

  const fetchNotifications = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFetchedAtRef.current < 15000) {
      return;
    }
    lastFetchedAtRef.current = now;
    try {
      const { data } = await cachedFetchJson(
        "notifications",
        async () => {
          const res = await fetch("/api/notifications", { cache: "no-store" });
          if (!res.ok) throw new Error("Notification fetch failed");
          return res.json();
        },
        {
          force,
          onRevalidated: (freshData) => applyPayload(freshData),
        }
      );
      applyPayload(data);
    } catch {
      // Ignore background fetch errors
    }
  };

  useEffect(() => {
    fetchNotifications(false);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchNotifications();
      }
    }, 45000);
    const onFocus = () => fetchNotifications();
    const onManualRefresh = () => fetchNotifications(true);
    window.addEventListener("focus", onFocus);
    window.addEventListener("chatterly-refresh-notifications", onManualRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("chatterly-refresh-notifications", onManualRefresh);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleRespond = async (requestId, action) => {
    setBusyId(requestId);
    try {
      const res = await fetch("/api/friend-requests/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to respond to request.");
        return;
      }
      toast.success(
        action === "accept" ? "Friend request accepted!" : "Friend request declined."
      );
      invalidateClientCache(["notifications", "friend_requests", "friends"]);
      await fetchNotifications(true);
      if (action === "accept" && onFriendAccepted) {
        onFriendAccepted(data.friend);
      }
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    try {
      await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      invalidateClientCache("notifications");
      await fetchNotifications(true);
    } catch {
      // ignore
    }
  };

  const handleNotificationClick = async (n) => {
    try {
      if (!n.read) {
        await fetch("/api/notifications/read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId: n._id }),
        });
        invalidateClientCache("notifications");
      }
    } catch {
      // ignore
    }
    setOpen(false);
    if (n.type === "chat_shared" && n.refId) {
      router.push(`/ask-doubt?convoId=${n.refId}`);
    } else if ((n.type === "friend_accepted" || n.type === "group_invite") && n.refId) {
      router.push(`/chat?chatboxId=${n.refId}`);
    } else if (n.type === "friend_request") {
      router.push("/chat");
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) fetchNotifications();
        }}
        title="Notifications"
        className="relative w-8 h-8 rounded-full border border-[#D6CFBF] bg-[#FDFAF5] hover:bg-[#EDE7DA] flex items-center justify-center text-[#5C6B5C] transition-colors cursor-pointer"
      >
        <Bell size={15} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B94040] text-white text-[10px] font-semibold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 max-h-[26rem] overflow-y-auto bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl z-50 p-3">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E8E2D6]">
            <span className="text-xs font-semibold uppercase tracking-[0.08em] text-[#7A7568]">
              Notifications
            </span>
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-[11px] text-[#5C6B5C] hover:text-[#3A4A3A] bg-transparent border-none cursor-pointer"
              >
                <CheckCheck size={12} /> Mark read
              </button>
            )}
          </div>

          {pendingRequests.length > 0 && (
            <div className="mb-3 space-y-2">
              <p className="text-[11px] font-medium text-[#7A7568] flex items-center gap-1">
                <UserPlus size={12} /> Friend Requests ({pendingRequests.length})
              </p>
              {pendingRequests.map((reqItem) => (
                <div
                  key={reqItem._id}
                  className="p-2.5 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#1C1F1A] truncate">
                      {reqItem.fromName}
                    </p>
                    <p className="text-[11px] text-[#7A7568] truncate">
                      {reqItem.fromEmail}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      disabled={busyId === reqItem._id}
                      onClick={() => handleRespond(reqItem._id, "accept")}
                      className="w-7 h-7 rounded-md bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#1C1F1A] flex items-center justify-center border-none cursor-pointer"
                      title="Accept"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reqItem._id}
                      onClick={() => handleRespond(reqItem._id, "decline")}
                      className="w-7 h-7 rounded-md bg-[#EDE7DA] text-[#B94040] hover:bg-[#FCEAEA] flex items-center justify-center border border-[#D6CFBF] cursor-pointer"
                      title="Decline"
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {notifications.length === 0 && pendingRequests.length === 0 ? (
            <p className="text-xs text-[#A09B92] py-6 text-center">
              You&apos;re all caught up!
            </p>
          ) : (
            <div className="space-y-1.5">
              {notifications.map((n) => (
                <button
                  key={n._id}
                  type="button"
                  onClick={() => handleNotificationClick(n)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    n.read
                      ? "bg-[#FDFAF5] border-[#EDE7DA] text-[#7A7568]"
                      : "bg-[#F3EDE1] border-[#D6CFBF] text-[#1C1F1A]"
                  } hover:bg-[#EDE7DA]`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-medium mb-0.5">
                    {n.type === "chat_shared" ? (
                      <Share2 size={12} className="text-[#5C6B5C]" />
                    ) : (
                      <Bell size={12} className="text-[#5C6B5C]" />
                    )}
                    <span className="truncate">{n.title}</span>
                  </div>
                  <p className="text-[11px] text-[#7A7568] line-clamp-2">
                    {n.body}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
