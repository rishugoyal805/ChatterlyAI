//Chat page
"use client";
import FallbackLayout from "./FallbackLayout";
import React, { Suspense, useCallback, useState, useEffect, useRef } from "react";
import {
  Lightbulb,
  Menu,
  X,
  User,
  LogOut,
  Send,
  LayoutDashboard,
  MessageCircleMore,
  EllipsisVertical,
  Edit,
  Trash2,
  Pin,
  UserPlus,
  Check,
  CheckCheck,
  Reply,
  Sparkles,
  Search,
  Users,
  Bookmark,
  Forward,
  Volume2,
  VolumeX,
  BellRing,
  BellOff,
  Ban,
  UserMinus,
  ChevronDown,
  Square,
  BarChart2,
  Archive,
  ArchiveRestore,
  LayoutPanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Code2,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import InChatSearchBar from "@/components/InChatSearchBar";
import StudyRoomPanel from "@/components/chat/StudyRoomPanel";
import AddFriendModal from "@/components/chat/AddFriendModal";
import AddMemberModal from "@/components/chat/AddMemberModal";
import DeleteChatModal from "@/components/chat/DeleteChatModal";
import GroupMembersDrawer from "@/components/chat/GroupMembersDrawer";
import CreatePollModal from "@/components/chat/CreatePollModal";
import ForwardMessageModal from "@/components/ForwardMessageModal";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import ProgramPreviewPanel from "@/components/ProgramPreviewPanel";
import PromptStepper from "@/components/PromptStepper";
import ThemeToggle from "@/components/ThemeToggle";
import {
  playNotificationChime,
  requestDesktopPermission,
  showDesktopNotification,
  speakText,
  stopSpeaking,
} from "@/lib/browser-notify";
import { Mic, MicOff } from "lucide-react";
import { TiPinOutline } from "react-icons/ti";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createAuthenticatedSocket } from "@/lib/socket-client";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useResizablePane } from "@/hooks/useResizablePane";
import { useSidebarLayout } from "@/hooks/useSidebarLayout";
import { usePromptStepper } from "@/hooks/usePromptStepper";
import {
  STUDY_ROOM_DEFAULT_WIDTH,
  getStudyRoomWidthBounds,
} from "@/lib/pane-limits";
import ResizeHandle from "@/components/ResizeHandle";
import SidebarProductivityFooter from "@/components/SidebarProductivityFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { performLogout } from "@/lib/client-logout";
import {
  cachedFetchJson,
  getCachedUserIdentity,
  invalidateClientCache,
  setCachedUserIdentity,
  setUiHintCookie,
} from "@/lib/client-cache";
import { createSmoothTextRevealer } from "@/lib/smooth-stream";
import { FaCopy } from "react-icons/fa";
import { MdDelete } from "react-icons/md";
import { RiEditLine } from "react-icons/ri";
import { getSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";

export default function AskDoubtPage({ isSidebarOpen, setIsSidebarOpen }) {
  return (
    <Suspense
      fallback={
        <FallbackLayout
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
        />
      }
    >
      <ChatPageInner />
    </Suspense>
  );
}

function ChatPageInner() {
  const menuRef = useRef(null);
  const menuRefs = useRef({});
  const deleteModalRef = useRef(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [chatToDelete, setChatToDelete] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const sidebarRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedFriend, setSelectedFriend] = useState(null); // info of the chatting friend
  const [chatboxId, setChatboxId] = useState(null); // current chatbox ID
  const [friends, setFriends] = useState([]);
  const [userEmail, setUserEmail] = useState("");
  const [user, setUser] = useState({ name: "", image: "" });
  //text message by speaking user
  const { listening, liveTranscript, toggleListening } = useVoiceInput(
    (finalText) => setInput((prev) => prev + " " + finalText)
  );
  const [earlierMessageIds, setEarlierMessageIds] = useState([]);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [activeMatchPos, setActiveMatchPos] = useState(0);
  const inChatSearchInputRef = useRef(null);
  const [catchupSummary, setCatchupSummary] = useState(null);
  const [loadingCatchup, setLoadingCatchup] = useState(false);
  const [showStudyRoom, setShowStudyRoom] = useState(false);
  const [studyRoomPrefill, setStudyRoomPrefill] = useState(null);
  const [activePreview, setActivePreview] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const lastBgSyncRef = useRef(0);
  const suppressAutoScrollRef = useRef(false);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sidebarFilter, setSidebarFilter] = useState("all"); // "all" | "unread" | "groups" | "pinned"
  const {
    sidebarWidth,
    collapsed: sidebarCollapsed,
    isDesktop: isSidebarDesktop,
    isDragging: isResizingSidebar,
    toggleCollapsed: toggleSidebarCollapsed,
    handleResizeStart: handleSidebarResizeStart,
    handleResetWidth: handleResetSidebarWidth,
  } = useSidebarLayout();
  const {
    width: studyRoomWidth,
    isDesktop: isStudyRoomDesktop,
    isDragging: isResizingStudyRoom,
    handleResizeStart: handleStudyRoomResizeStart,
    handleResetWidth: handleResetStudyRoomWidth,
  } = useResizablePane({
    storageKey: "chatterly_study_room_width",
    defaultWidth: STUDY_ROOM_DEFAULT_WIDTH,
    minBreakpoint: 768,
    direction: "right",
    getBounds: (vw) => getStudyRoomWidthBounds(vw, sidebarWidth),
    deps: [sidebarWidth],
  });

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const socket = useRef(null);
  const pendingSentMessagesRef = useRef([]);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [updatedChatboxId, setUpdatedChatboxId] = useState(null);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [onlineMap, setOnlineMap] = useState({});
  const handleCopy = async (text) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      toast.success("Copied to clipboard!");
    } else {
      toast.error("Could not copy to clipboard.");
    }
  };
  const sendToWhatsApp = (text) =>
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`);
  const sendToGmail = (text) => {
    const subject = encodeURIComponent("ChatterlyAI");
    const body = encodeURIComponent(text);
    const gmailUrl = `https://mail.google.com/mail/u/0/?fs=1&to=&su=${subject}&body=${body}&tf=cm`;
    window.open(gmailUrl, "_blank");
  };

  // ✅ For editing friend name inline
  const [editingFriendId, setEditingFriendId] = useState(null);
  const [editedFriendName, setEditedFriendName] = useState("");

  const [isAddFriendModalOpen, setIsAddFriendModalOpen] = useState(false);
  const [newFriendName, setNewFriendName] = useState("");
  const [newFriendInput, setNewFriendInput] = useState("");
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [friendRequests, setFriendRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [replyingTo, setReplyingTo] = useState(null);
  const [reactPickerId, setReactPickerId] = useState(null);
  const [typingUsers, setTypingUsers] = useState([]);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [streamingAiMsgId, setStreamingAiMsgId] = useState(null);
  const [showGroupDrawer, setShowGroupDrawer] = useState(false);
  const [forwardTarget, setForwardTarget] = useState(null);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [firstUnreadIdx, setFirstUnreadIdx] = useState(null);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState(null);
  const [pinnedMessage, setPinnedMessage] = useState(null);
  const [showPollModal, setShowPollModal] = useState(false);
  const [isCreatingPoll, setIsCreatingPoll] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const lastTypingSentRef = useRef(0);
  const editingIndexRef = useRef(null);
  const activeChatboxIdRef = useRef(chatboxId);
  const messagesMutationEpochRef = useRef(0);
  const inFlightMutationsRef = useRef(0);
  const messagesContainerRef = useRef(null);
  const aiAbortRef = useRef(null);
  const friendsRef = useRef([]);
  const alertsEnabledRef = useRef(false);
  const prevScrollMetaRef = useRef({ chatboxId: null, count: 0 });
  const seenRequestIdsRef = useRef(null);
  const REACTION_EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉"];

  // ✅ Get email from localStorage / cached identity
  useEffect(() => {
    setUiHintCookie({ lastRoute: "/chat" });
    const cachedUser = getCachedUserIdentity();
    if (cachedUser?.email) {
      setUser({
        name: cachedUser.name || "",
        image: cachedUser.image || "",
      });
      setUserEmail(cachedUser.email);
    }

    const fetchSessionAndAuth = async () => {
      const session = await getSession();
      if (!session || !session.user) {
        router.push("/login");
        return;
      }
      const nextUser = {
        name: session.user.name || "",
        image: session.user.image || "",
      };
      setUser(nextUser);
      if (session.user.email) {
        setUserEmail(session.user.email);
        localStorage.setItem("email", session.user.email);
        setCachedUserIdentity({ email: session.user.email, ...nextUser });
      } else {
        setMessages([
          {
            role: "bot",
            text: "⚠️ Please log in again. User session is missing.",
          },
        ]);
      }
    };
    fetchSessionAndAuth();
  }, []);

  useEffect(() => {
    friendsRef.current = friends;
  }, [friends]);

  useEffect(() => {
    alertsEnabledRef.current = alertsEnabled;
  }, [alertsEnabled]);

  useEffect(() => {
    try {
      setAlertsEnabled(localStorage.getItem("chatterly_chat_alerts") === "true");
    } catch {
      // ignore
    }
    const applyFriendBookmarks = (data) => {
      if (Array.isArray(data?.bookmarks)) {
        setBookmarkedIds(
          new Set(
            data.bookmarks
              .filter((b) => b.source === "friend")
              .map((b) => String(b.messageId))
          )
        );
      }
    };
    cachedFetchJson("bookmarks", "/api/bookmarks", {
      onRevalidated: applyFriendBookmarks,
    })
      .then(({ data }) => applyFriendBookmarks(data))
      .catch(() => {});
  }, []);

  const toggleAlerts = async () => {
    const next = !alertsEnabled;
    if (next) {
      await requestDesktopPermission();
      playNotificationChime();
      toast.success("Chat sound & desktop alerts enabled.");
    } else {
      toast.info("Chat alerts muted.");
    }
    setAlertsEnabled(next);
    try {
      localStorage.setItem("chatterly_chat_alerts", next ? "true" : "false");
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    // Initial load done in fetchSessionAndAuth above
  }, []);

  const applyFriendRequestsData = (data) => {
    const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
    const outgoing = Array.isArray(data?.outgoing) ? data.outgoing : [];

    if (seenRequestIdsRef.current === null) {
      seenRequestIdsRef.current = new Set(incoming.map((r) => String(r._id)));
    } else {
      for (const r of incoming) {
        const idStr = String(r._id);
        if (!seenRequestIdsRef.current.has(idStr)) {
          seenRequestIdsRef.current.add(idStr);
          toast.info(`New friend request from ${r.fromName || r.fromEmail}`);
        }
      }
    }

    setFriendRequests(incoming);
    setOutgoingRequests(outgoing);
  };

  const fetchFriendRequests = async (force = false) => {
    try {
      const { data } = await cachedFetchJson(
        "friend_requests",
        async () => {
          const res = await fetch("/api/friend-requests", { cache: "no-store" });
          if (!res.ok) throw new Error("Failed to load friend requests");
          return res.json();
        },
        {
          owner: userEmail,
          force,
          onRevalidated: applyFriendRequestsData,
        }
      );
      applyFriendRequestsData(data);
    } catch {
      // ignore
    }
  };

  const applyFriendsListData = (data) => {
    if (!Array.isArray(data?.friends)) return;
    const sorted = [...data.friends].sort((a, b) => {
      if (a.pinned === b.pinned) {
        return new Date(b.lastModified) - new Date(a.lastModified);
      }
      return a.pinned ? -1 : 1;
    });
    setFriends((prev) => {
      if (
        prev.length === sorted.length &&
        prev.every(
          (f, i) =>
            f.chatbox_id === sorted[i]?.chatbox_id &&
            f.name === sorted[i]?.name &&
            Boolean(f.pinned) === Boolean(sorted[i]?.pinned) &&
            Boolean(f.blockedByMe) === Boolean(sorted[i]?.blockedByMe) &&
            Boolean(f.blockedByOther) === Boolean(sorted[i]?.blockedByOther) &&
            Boolean(f.isBlocked) === Boolean(sorted[i]?.isBlocked) &&
            (f.unreadCount || 0) === (sorted[i]?.unreadCount || 0)
        )
      ) {
        return prev;
      }
      return sorted;
    });
    setSelectedFriend((prev) => {
      if (!prev?.chatbox_id) return prev;
      const fresh = sorted.find(
        (f) => String(f.chatbox_id) === String(prev.chatbox_id)
      );
      return fresh ? { ...prev, ...fresh } : prev;
    });
  };

  const refreshFriendsList = async (emailToUse, force = true) => {
    const email = emailToUse || userEmail;
    if (!email) return;
    try {
      const { data } = await cachedFetchJson(
        "friends",
        async () => {
          const res = await fetch(
            `/api/get-friends?email=${encodeURIComponent(email)}`,
            { cache: "no-store" }
          );
          const json = await res.json();
          if (!res.ok) throw new Error("Failed to load friends");
          return json;
        },
        {
          owner: email,
          force,
          onRevalidated: applyFriendsListData,
        }
      );
      applyFriendsListData(data);
      try {
        sessionStorage.removeItem("chatterly_friends_dirty");
      } catch {
        // ignore
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!userEmail) return;
    fetchFriendRequests(false);
    const pollMs = socketConnected ? 45000 : 12000;
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        lastBgSyncRef.current = Date.now();
        fetchFriendRequests(true);
        refreshFriendsList(userEmail, true);
      }
    }, pollMs);
    const onFocus = () => {
      let dirty = false;
      try {
        dirty = sessionStorage.getItem("chatterly_friends_dirty") === "1";
        if (dirty) sessionStorage.removeItem("chatterly_friends_dirty");
      } catch {
        // ignore
      }
      const now = Date.now();
      if (!dirty && now - lastBgSyncRef.current < 15000) return;
      lastBgSyncRef.current = now;
      fetchFriendRequests(true);
      refreshFriendsList(userEmail, true);
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [userEmail, socketConnected]);

  useEffect(() => {
    if (!chatboxId || !userEmail) {
      setTypingUsers([]);
      return;
    }

    // When Socket.IO is connected, typing, messages, read receipts, polls & pins arrive push-based.
    // Only poll as a lightweight fallback while Socket.IO is disconnected.
    if (socketConnected) {
      return;
    }

    const pollTypingAndReceipts = async () => {
      if (document.visibilityState !== "visible") return;
      if (inFlightMutationsRef.current > 0 || editingIndexRef.current !== null) {
        return;
      }
      const polledChatboxId = chatboxId;
      const pollEpoch = messagesMutationEpochRef.current;

      try {
        const [tRes, cbRes] = await Promise.all([
          fetch(`/api/typing?chatboxId=${polledChatboxId}`),
          fetch(`/api/get-chatbox?chatbox_id=${polledChatboxId}`),
        ]);
        if (tRes.ok && activeChatboxIdRef.current === polledChatboxId) {
          const tData = await tRes.json();
          setTypingUsers(tData.typingUsers || []);
        }
        if (
          cbRes.ok &&
          editingIndexRef.current === null &&
          inFlightMutationsRef.current === 0 &&
          pollEpoch === messagesMutationEpochRef.current &&
          activeChatboxIdRef.current === polledChatboxId
        ) {
          const cbData = await cbRes.json();
          setPinnedMessage(cbData?.chatbox?.pinnedMessage || null);
          const ids = (cbData?.chatbox?.messages || []).slice(-40);
          if (ids.length > 0) {
            const mRes = await fetch("/api/get-messages", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ messageIds: ids }),
            });
            if (
              mRes.ok &&
              editingIndexRef.current === null &&
              inFlightMutationsRef.current === 0 &&
              pollEpoch === messagesMutationEpochRef.current &&
              activeChatboxIdRef.current === polledChatboxId
            ) {
              const mData = await mRes.json();
              if (Array.isArray(mData?.messages)) {
                setMessages((prev) => {
                  const next = mData.messages;
                  const pendingOptimistic = prev.filter((m) =>
                    String(m?._id || "").startsWith("temp-")
                  );
                  const merged =
                    pendingOptimistic.length > 0
                      ? [...next, ...pendingOptimistic]
                      : next;
                  if (
                    prev.length === merged.length &&
                    prev.every(
                      (m, i) =>
                        String(m._id) === String(merged[i]?._id) &&
                        m.text === merged[i]?.text &&
                        JSON.stringify(m.readBy || []) ===
                          JSON.stringify(merged[i]?.readBy || []) &&
                        JSON.stringify(m.reactions || []) ===
                          JSON.stringify(merged[i]?.reactions || []) &&
                        JSON.stringify(m.poll || null) ===
                          JSON.stringify(merged[i]?.poll || null)
                    )
                  ) {
                    return prev;
                  }
                  return merged;
                });

                const hasUnreadFromOther = mData.messages.some(
                  (m) =>
                    m.senderEmail?.toLowerCase() !== userEmail.toLowerCase() &&
                    Array.isArray(m.readBy) &&
                    !m.readBy.some(
                      (e) => e?.toLowerCase() === userEmail.toLowerCase()
                    )
                );
                if (hasUnreadFromOther) {
                  fetch("/api/mark-read", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ chatboxId: polledChatboxId }),
                  })
                    .then(() => {
                      socket.current?.emit("messages-read", {
                        roomId: polledChatboxId,
                        readerEmail: userEmail,
                      });
                    })
                    .catch(() => {});
                }
              }
            }
          } else if (
            inFlightMutationsRef.current === 0 &&
            pollEpoch === messagesMutationEpochRef.current &&
            activeChatboxIdRef.current === polledChatboxId
          ) {
            setMessages((prev) =>
              prev.some((m) => String(m?._id || "").startsWith("temp-"))
                ? prev
                : prev.length === 0
                  ? prev
                  : []
            );
          }
        }
      } catch {
        // ignore background poll errors
      }
    };

    const interval = setInterval(pollTypingAndReceipts, 5000);
    return () => clearInterval(interval);
  }, [chatboxId, userEmail, socketConnected]);

  const notifyTyping = (isTyping) => {
    if (!chatboxId || !userEmail || selectedFriend?.isBlocked) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 2000) return;
    lastTypingSentRef.current = now;
    socket.current?.emit("typing", {
      roomId: chatboxId,
      senderEmail: userEmail,
      isTyping,
    });
    fetch("/api/typing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatboxId, isTyping }),
    }).catch(() => {});
  };

  useEffect(() => {
    if (!userEmail) return;
    const fetchFriends = async () => {
      let forceFriends = false;
      try {
        forceFriends = sessionStorage.getItem("chatterly_friends_dirty") === "1";
        if (forceFriends) sessionStorage.removeItem("chatterly_friends_dirty");
      } catch {
        // ignore
      }

      let data = null;
      try {
        const res = await cachedFetchJson(
          "friends",
          async () => {
            const r = await fetch(`/api/get-friends?email=${encodeURIComponent(userEmail)}`, {
              cache: "no-store",
            });
            const json = await r.json();
            if (!r.ok) throw new Error("Failed to load friends");
            return json;
          },
          {
            owner: userEmail,
            force: forceFriends,
            onRevalidated: applyFriendsListData,
          }
        );
        data = res.data;
      } catch {
        return;
      }
      if (!Array.isArray(data?.friends)) return;
      applyFriendsListData(data);

      // socket.current?.emit("request-online-users");

      const inviteCodeFromUrl = searchParams.get("invite");
      if (inviteCodeFromUrl) {
        try {
          const invRes = await fetch("/api/chatboxes/invite", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "join", code: inviteCodeFromUrl }),
          });
          const invData = await invRes.json();
          if (invRes.ok && invData.success && invData.friend) {
            toast.success(`Joined ${invData.friend.name || "group chat"}!`);
            await refreshFriendsList(userEmail);
            handleFriendSelect(invData.friend);
            return;
          } else if (invData?.message) {
            toast.error(invData.message);
          }
        } catch {
          // ignore invite join error
        }
      }

      // ✅ Prefer chatboxId from URL, else fallback to last stored
      const chatboxIdFromUrl = searchParams.get("chatboxId");
      if (chatboxIdFromUrl) {
        const fromUrl = data.friends.find(
          (f) => f.chatbox_id === chatboxIdFromUrl
        );
        if (fromUrl) {
          handleFriendSelect(fromUrl);
          return;
        }
      }

      // const lastId = localStorage.getItem("lastChatboxId");
      // if (lastId) {
      //   const last = data.friends.find((f) => f.chatbox_id === lastId);
      //   if (last) {
      //     handleFriendSelect(last);
      //   }
      // }
    };
    fetchFriends();
  }, [userEmail]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      // Current open chat's button ref (if exists)
      const currentButtonRef = menuRefs.current[menuOpenId];

      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        (!currentButtonRef || !currentButtonRef.contains(event.target))
      ) {
        setMenuOpenId(null);
      }
    };

    if (menuOpenId !== null) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [menuOpenId]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        showDeleteConfirm &&
        deleteModalRef.current &&
        !deleteModalRef.current.contains(event.target)
      ) {
        setShowDeleteConfirm(false);
        setChatToDelete(null);
      }
    };

    if (showDeleteConfirm) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showDeleteConfirm]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key !== "Escape") return;
      if (editingIndexRef.current !== null) {
        setEditingIndex(null);
        setEditingText("");
      }
      setReplyingTo(null);
      setIsAddFriendModalOpen(false);
      setIsAddMemberModalOpen(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    if (!userEmail) return;
    if (!socket.current) {
      socket.current = createAuthenticatedSocket("chat");

      const handleConnect = () => {
        setSocketConnected(true);
        socket.current?.emit("online-room", userEmail);
        socket.current?.emit("request-online-users");
        if (activeChatboxIdRef.current) {
          socket.current?.emit("join-chat-room", activeChatboxIdRef.current);
        }
      };
      const handleDisconnect = () => {
        setSocketConnected(false);
      };

      socket.current.on("connect", handleConnect);
      socket.current.on("disconnect", handleDisconnect);
      if (socket.current.connected) {
        handleConnect();
      }

      socket.current.on("user-online-status", ({ email, isOnline }) => {
        setOnlineMap((prev) => ({
          ...prev,
          [email]: isOnline,
        }));
      });

      socket.current.on("online-users-list", (list) => {
        setOnlineMap((prev) => {
          const newMap = { ...prev };
          list.forEach((email) => {
            newMap[email] = true;
          });
          return newMap;
        });
      });

      if (activeChatboxIdRef.current) {
        socket.current.emit("join-chat-room", activeChatboxIdRef.current);
      }
      socket.current.on("chat-created", async (payload) => {
        if (payload?.chatbox?.type === "friend-request") {
          await fetchFriendRequests(true);
        invalidateClientCache("notifications", { owner: userEmail });
          return;
        }
        await refreshFriendsList(userEmail);
        await fetchFriendRequests(true);
        invalidateClientCache("notifications", { owner: userEmail });
      });

      socket.current.on("chat-deleted", ({ chatboxId: deletedId }) => {
        invalidateClientCache(["friends", `chatbox:${deletedId}`], { owner: userEmail });
        setFriends((prev) => prev.filter((f) => f.chatbox_id !== deletedId));
        if (String(activeChatboxIdRef.current) === String(deletedId)) {
          setSelectedFriend(null);
          setMessages([]);
        }
      });
    }

    // Real-time typing indicator
    socket.current.on("typing", ({ chatboxId: typingRoomId, senderEmail, isTyping: active }) => {
      const currentRoomId = activeChatboxIdRef.current;
      if (!senderEmail || senderEmail === userEmail) return;
      if (typingRoomId && String(typingRoomId) !== String(currentRoomId)) return;
      setTypingUsers((prev) => {
        if (active) {
          return prev.includes(senderEmail) ? prev : [...prev, senderEmail];
        }
        return prev.filter((e) => e !== senderEmail);
      });
    });

    // Real-time reaction updates
    socket.current.on("message-reacted", ({ messageId, reactions }) => {
      if (!messageId) return;
      if (activeChatboxIdRef.current) {
        invalidateClientCache(`chatbox:${activeChatboxIdRef.current}`, { owner: userEmail });
      }
      messagesMutationEpochRef.current += 1;
      setMessages((prev) =>
        prev.map((m) =>
          String(m._id) === String(messageId)
            ? { ...m, reactions: Array.isArray(reactions) ? reactions : m.reactions }
            : m
        )
      );
    });

    // Real-time read receipts
    socket.current.on("messages-read", ({ chatboxId: readRoomId, readerEmail }) => {
      const currentRoomId = activeChatboxIdRef.current;
      if (!readerEmail || readerEmail === userEmail) return;
      if (readRoomId && String(readRoomId) !== String(currentRoomId)) return;
      messagesMutationEpochRef.current += 1;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.senderEmail !== userEmail) return m;
          const existing = Array.isArray(m.readBy) ? m.readBy : [];
          if (existing.some((e) => e?.toLowerCase() === readerEmail.toLowerCase())) {
            return m;
          }
          return { ...m, readBy: [...existing, readerEmail] };
        })
      );
    });

    // 🟢 Message edited
    socket.current.on("message-edited", ({ messageId, newText }) => {
      if (activeChatboxIdRef.current) {
        invalidateClientCache(`chatbox:${activeChatboxIdRef.current}`, { owner: userEmail });
      }
      messagesMutationEpochRef.current += 1;
      setMessages((prev) =>
        prev.map((msg) =>
          String(msg._id) === String(messageId) ? { ...msg, text: newText } : msg
        )
      );
    });

    // 🔴 Message deleted
    socket.current.on("message-deleted", ({ messageId }) => {
      if (activeChatboxIdRef.current) {
        invalidateClientCache(`chatbox:${activeChatboxIdRef.current}`, { owner: userEmail });
      }
      messagesMutationEpochRef.current += 1;
      setMessages((prev) =>
        prev.filter((msg) => String(msg._id) !== String(messageId))
      );
    });

    socket.current.on("chat-message-pinned", ({ chatboxId: pinRoomId, pinnedMessage: nextPinned }) => {
      if (String(pinRoomId) === String(activeChatboxIdRef.current)) {
        setPinnedMessage(nextPinned || null);
      }
    });

    socket.current.on("poll-updated", ({ messageId, poll }) => {
      if (!messageId || !poll) return;
      messagesMutationEpochRef.current += 1;
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === String(messageId) ? { ...m, poll } : m))
      );
    });

    socket.current.on("receive-message", (message) => {
      const currentRoomId = activeChatboxIdRef.current;
      const incomingRoomId = message?.chatboxId || message?.roomId;
      const targetChatMeta = friendsRef.current.find(
        (f) => String(f.chatbox_id) === String(incomingRoomId)
      );

      if (targetChatMeta?.isBlocked) {
        return;
      }

      if (
        (message?.senderEmail === userEmail || message?.senderEmail === "AI") &&
        pendingSentMessagesRef.current.length > 0
      ) {
        const pendingIdx = pendingSentMessagesRef.current.findIndex(
          (p) =>
            (message._id && String(p._id) === String(message._id)) ||
            p.text === message.text
        );
        if (pendingIdx !== -1) {
          pendingSentMessagesRef.current.splice(pendingIdx, 1);
          return;
        }
      }

      if (!incomingRoomId || String(incomingRoomId) === String(currentRoomId)) {
        if (currentRoomId) {
          invalidateClientCache(`chatbox:${currentRoomId}`, { owner: userEmail });
        }
        messagesMutationEpochRef.current += 1;
        setMessages((prev) => {
          if (
            message?._id &&
            prev.some((m) => String(m._id) === String(message._id))
          ) {
            return prev;
          }
          return [...prev, message];
        });
      }

      if (currentRoomId && String(incomingRoomId) === String(currentRoomId)) {
        fetch("/api/mark-read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatboxId: currentRoomId }),
        })
          .then(() => {
            socket.current?.emit("messages-read", {
              roomId: currentRoomId,
              readerEmail: userEmail,
            });
          })
          .catch(() => {});
      }

      let isDeepFocus = false;
      try {
        isDeepFocus = localStorage.getItem("chatterly_focus_status") === "deep_focus";
      } catch {
        // ignore storage errors
      }
      if (
        message?.senderEmail &&
        message.senderEmail !== userEmail &&
        alertsEnabledRef.current &&
        !targetChatMeta?.muted &&
        !isDeepFocus
      ) {
        playNotificationChime();
        if (
          document.visibilityState !== "visible" ||
          String(incomingRoomId) !== String(currentRoomId)
        ) {
          showDesktopNotification(
            targetChatMeta?.name || message.senderEmail,
            message.text,
            () => {
              if (targetChatMeta) handleFriendSelect(targetChatMeta);
            }
          );
        }
      }

      // Dynamically reorder the friends list
      setFriends((prevFriends) => {
        const updated = prevFriends.map((f) => {
          if (f.chatbox_id === incomingRoomId) {
            const isOpen = String(f.chatbox_id) === String(currentRoomId);
            return {
              ...f,
              lastModified: new Date().toISOString(),
              unreadCount: isOpen ? 0 : (f.unreadCount || 0) + 1,
            };
          }
          return f;
        });
        const sorted = updated.sort((a, b) => {
          if (a.pinned === b.pinned) {
            return new Date(b.lastModified) - new Date(a.lastModified);
          }
          return a.pinned ? -1 : 1; // keep pinned on top
        });

        setUpdatedChatboxId(incomingRoomId);
        setTimeout(() => setUpdatedChatboxId(null), 800); // reset after animation

        return sorted;
      });
    });

    return () => {
      socket.current?.off("connect");
      socket.current?.off("disconnect");
      socket.current?.off("receive-message");
      socket.current?.off("message-deleted");
      socket.current?.off("message-edited");
      socket.current?.off("typing");
      socket.current?.off("message-reacted");
      socket.current?.off("messages-read");
      socket.current?.off("chat-created");
      socket.current?.off("chat-deleted");
      socket.current?.off("chat-message-pinned");
      socket.current?.off("poll-updated");
      socket.current?.off("user-online-status");
      socket.current?.off("online-users-list");
      socket.current?.disconnect();
      socket.current = null;
    };
  }, [userEmail]);

  useEffect(() => {
    activeChatboxIdRef.current = chatboxId;
    if (chatboxId) {
      socket.current?.emit("join-chat-room", chatboxId);
    }
  }, [chatboxId]);

  // ✅ Function to handle save after editing friend name inline
  const handleEditChatName = async (friendId) => {
    if (!editedFriendName.trim()) {
      toast.error("Please enter a valid name.");
      return;
    }

    try {
      const effectiveEmail = userEmail || localStorage.getItem("email");

      const res = await fetch("/api/edit-frnd-chat-name", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: effectiveEmail,
          chatboxId: friendId,
          newName: editedFriendName.trim(),
        }),
      });

      const data = await res.json();

      if (data.success) {
        setFriends((prev) =>
          prev.map((frnd) =>
            frnd.chatbox_id === friendId
              ? { ...frnd, name: editedFriendName.trim() }
              : frnd
          )
        );
        invalidateClientCache("friends", { owner: userEmail });

        if (selectedFriend?.chatbox_id === friendId) {
          setSelectedFriend((prev) => ({
            ...prev,
            name: editedFriendName.trim(),
          }));
        }

        // ✅ Reset editing mode
        setEditingFriendId(null);
        setEditedFriendName("");
      } else {
        toast.error(data.message || "Failed to update name.");
      }
    } catch (error) {
      console.error("Error updating chat name:", error);
      toast.error("Something went wrong while updating name.");
    }
  };

  // ✅ Delete a chat and remove it from friend list safely
  const handleDeleteChatName = async (friend) => {
    try {
      const effectiveEmail = userEmail || localStorage.getItem("email");
      if (!effectiveEmail || !friend.chatbox_id) {
        toast.error("Invalid user or chatbox data.");
        return;
      }

      const res = await fetch("/api/delete-chatbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: effectiveEmail,
          chatboxId: friend.chatbox_id,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to delete chat.");
      }

      // Removed from this user's view; kept intact for other participants unless all deleted
      if (data.permanentlyDeleted) {
        socket.current?.emit("chat-deleted", {
          chatboxId: friend.chatbox_id,
          users: [effectiveEmail, friend.email],
        });
      }

      // ✅ Remove from UI immediately
      setFriends((prev) =>
        prev.filter((f) => f.chatbox_id !== friend.chatbox_id)
      );
      invalidateClientCache(["friends", `chatbox:${friend.chatbox_id}`], { owner: userEmail });

      // If user is viewing this chat, clear it
      if (selectedFriend?.chatbox_id === friend.chatbox_id) {
        setSelectedFriend(null);
        setMessages([]);
      }

      setMenuOpenId(null);
    } catch (error) {
      console.error("Error deleting chat:", error);
      toast.error(error.message || "Something went wrong while deleting chat.");
    }
  };

  const handlePinChatName = async (friend) => {
    try {
      const effectiveEmail = userEmail || localStorage.getItem("email");
      if (!effectiveEmail || !friend.chatbox_id) {
        toast.error("Invalid user or chatbox data.");
        return;
      }

      const res = await fetch("/api/pin-chatbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: effectiveEmail,
          chatboxId: friend.chatbox_id,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to pin chat.");
      }

      // ✅ Update the pinned state locally (no reload needed)
      invalidateClientCache("friends", { owner: userEmail });
      setFriends((prev) =>
        prev
          .map((f) =>
            f.chatbox_id === friend.chatbox_id
              ? { ...f, pinned: !f.pinned } // toggle pinned field
              : f
          )
          .sort((a, b) => {
            if (a.pinned === b.pinned) {
              return new Date(b.lastModified) - new Date(a.lastModified);
            }
            return a.pinned ? -1 : 1; // pinned on top
          })
      );

      // ✅ Highlight for quick feedback
      setUpdatedChatboxId(friend.chatbox_id);
      setTimeout(() => setUpdatedChatboxId(null), 800);

      setMenuOpenId(null);
    } catch (error) {
      console.error("Error pinning chat:", error);
      toast.error(error.message || "Something went wrong while pinning chat.");
    }
  };

  const handleAddMemberSubmit = async () => {
    if (!chatboxId || !newMemberEmail.trim()) return;
    setIsAddingMember(true);
    try {
      const res = await fetch("/api/chatboxes/add-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatboxId,
          memberEmail: newMemberEmail.trim(),
          groupName: newGroupName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not add member.");
        return;
      }

      toast.success(`${data.addedMember?.name || data.addedMember?.email} added to chat!`);
      socket.current?.emit("chat-created", {
        chatbox: data.chatbox,
        users: [data.addedMember.email],
      });

      const updatedParticipants = data.chatbox?.participants || [];
      const fallbackGroupLabel =
        data.chatbox?.groupName ||
        updatedParticipants
          .filter((p) => p.toLowerCase() !== userEmail.toLowerCase())
          .map((p) => p.split("@")[0])
          .join(", ");

      setSelectedFriend((prev) =>
        prev
          ? {
              ...prev,
              isGroup: true,
              participants: updatedParticipants,
              name: prev.name || fallbackGroupLabel,
            }
          : prev
      );
      await refreshFriendsList(userEmail);
      setIsAddMemberModalOpen(false);
      setNewMemberEmail("");
      setNewGroupName("");
    } catch {
      toast.error("Failed to add member.");
    } finally {
      setIsAddingMember(false);
    }
  };

  // Open the modal
  const openAddFriendModal = () => {
    setIsAddFriendModalOpen(true);
  };

  // Handle form submission
  const handleAddFriendSubmit = async () => {
    const friendEmail = newFriendInput.trim();
    const friendName = newFriendName.trim();
    const effectiveEmail = userEmail || localStorage.getItem("email");
    if (!friendEmail || !effectiveEmail) {
      toast.error("Please enter your friend's email or nickname.");
      return;
    }

    const existingChat = friends.find(
      (frnd) => frnd.email?.toLowerCase() === friendEmail.toLowerCase()
    );
    if (existingChat) {
      handleFriendSelect(existingChat);
      setIsAddFriendModalOpen(false);
      return;
    }

    try {
      const res = await fetch("/api/friend-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendEmail, friendName }),
      });

      const data = await res.json();

      if (data.alreadyConnected && data.chatboxId) {
        const matched = friends.find((f) => f.chatbox_id === data.chatboxId);
        if (matched) handleFriendSelect(matched);
        setIsAddFriendModalOpen(false);
        return;
      }

      if (res.ok && data.success) {
        toast.success(data.message || "Friend request sent!");
        if (data.request?.toEmail) {
          socket.current?.emit("chat-created", {
            chatbox: { type: "friend-request", request: data.request },
            users: Array.from(
              new Set([
                data.request.toEmail,
                data.request.toEmail.toLowerCase(),
              ])
            ),
          });
        }
        await fetchFriendRequests(true);
        invalidateClientCache("notifications", { owner: userEmail });
        setIsAddFriendModalOpen(false);
        setNewFriendInput("");
        setNewFriendName("");
      } else {
        toast.error(data.message || "Failed to send friend request.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleRespondFriendRequest = async (requestId, action) => {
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

      setFriendRequests((prev) => prev.filter((r) => r._id !== requestId));
      setOutgoingRequests((prev) => prev.filter((r) => r._id !== requestId));
      invalidateClientCache(["friend_requests", "friends", "notifications"], { owner: userEmail });

      if (action === "cancel") {
        toast.success("Friend request cancelled.");
      } else if (action === "accept" && data.friend) {
        toast.success("Friend request accepted!");
        socket.current?.emit("chat-created", {
          chatbox: data.friend,
          users: Array.from(
            new Set([
              userEmail,
              data.friend.email,
              data.friend.email.toLowerCase(),
            ])
          ),
        });
        await refreshFriendsList(userEmail);
        await fetchFriendRequests(true);
        invalidateClientCache("notifications", { owner: userEmail });
        handleFriendSelect(data.friend);
      } else {
        toast.success("Friend request declined.");
      }
    } catch {
      toast.error("Something went wrong.");
    }
  };

  const handleFriendSelect = async (friend) => {
    setSelectedFriend(friend);
    activeChatboxIdRef.current = friend.chatbox_id;
    messagesMutationEpochRef.current += 1;
    socket.current?.emit("join-chat-room", friend.chatbox_id);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/chat?chatboxId=${friend.chatbox_id}`);
    }

    // Step 1 & 2: Hydrate chatbox & latest messages from session cache cleanly
    const applySelectedChatbox = ({ chatbox, fullMessages, olderIds }) => {
      if (String(activeChatboxIdRef.current) !== String(friend.chatbox_id)) {
        return;
      }
      setEarlierMessageIds(olderIds || []);
      const unreadIdx = fullMessages.findIndex(
        (m) =>
          m.senderEmail?.toLowerCase() !== userEmail?.toLowerCase() &&
          (!Array.isArray(m.readBy) ||
            !m.readBy.some((e) => e?.toLowerCase() === userEmail?.toLowerCase()))
      );
      setFirstUnreadIdx(unreadIdx !== -1 ? unreadIdx : null);
      setPinnedMessage(chatbox.pinnedMessage || null);
      messagesMutationEpochRef.current += 1;
      setChatboxId(chatbox._id);
      setMessages(fullMessages);
      setReplyingTo(null);
    };

    let selectedPayload;
    try {
      const { data: cachedPayload } = await cachedFetchJson(
        `chatbox:${friend.chatbox_id}`,
        async () => {
          const res = await fetch(`/api/get-chatbox?chatbox_id=${friend.chatbox_id}`);
          const data = await res.json();
          if (!res.ok || !data?.chatbox) {
            throw new Error(data?.error || "Failed to load chat.");
          }
          const messageIds = data.chatbox.messages || [];
          const FRIEND_PAGE_SIZE = 40;
          const latestIds = messageIds.slice(-FRIEND_PAGE_SIZE);
          const olderIds = messageIds.slice(
            0,
            Math.max(0, messageIds.length - FRIEND_PAGE_SIZE)
          );
          const msgRes = await fetch("/api/get-messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messageIds: latestIds }),
          });
          const msgData = await msgRes.json();
          const fullMessages = Array.isArray(msgData?.messages)
            ? msgData.messages
            : [];
          return { chatbox: data.chatbox, fullMessages, olderIds };
        },
        {
          owner: userEmail,
          force: (friend.unreadCount || 0) > 0,
          onRevalidated: applySelectedChatbox,
        }
      );
      selectedPayload = cachedPayload;
    } catch (err) {
      toast.error(err?.message || "Failed to load chat.");
      return;
    }

    if (String(activeChatboxIdRef.current) !== String(friend.chatbox_id)) {
      return;
    }

    const { chatbox, fullMessages, olderIds } = selectedPayload;
    applySelectedChatbox({ chatbox, fullMessages, olderIds });

    setFriends((prev) =>
      prev.map((f) =>
        f.chatbox_id === friend.chatbox_id ? { ...f, unreadCount: 0 } : f
      )
    );
    setCatchupSummary(null);
    if ((friend.unreadCount || 0) >= 3) {
      fetchChatCatchup(friend.chatbox_id, Math.min(30, friend.unreadCount + 5));
    }
    fetch("/api/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatboxId: chatbox._id }),
    })
      .then(() => {
        socket.current?.emit("messages-read", {
          roomId: chatbox._id,
          readerEmail: userEmail,
        });
      })
      .catch(() => {});
  };
  // Voice input is handled via useVoiceInput hook

  const fetchChatCatchup = async (roomIdArg = chatboxId, count = 20) => {
    const target = roomIdArg || chatboxId;
    if (!target || loadingCatchup) return;
    setLoadingCatchup(true);
    try {
      const res = await fetch("/api/chat-catchup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: target, count }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.summary) {
        const bullets = Array.isArray(data.summary.bullets) && data.summary.bullets.length > 0
          ? data.summary.bullets
          : ["No recent text messages to summarize."];
        setCatchupSummary({
          bullets,
          decisions: Array.isArray(data.summary.decisions) ? data.summary.decisions : [],
          openQuestions: Array.isArray(data.summary.openQuestions)
            ? data.summary.openQuestions
            : [],
        });
      } else {
        toast.error(data?.error || "Could not summarize messages.");
      }
    } catch {
      toast.error("Could not generate catch-up summary.");
    } finally {
      setLoadingCatchup(false);
    }
  };

  const inChatMatches = inChatQuery.trim()
    ? messages.reduce((acc, m, i) => {
        if (
          !m.deleted &&
          String(m.text || "")
            .toLowerCase()
            .includes(inChatQuery.trim().toLowerCase())
        ) {
          acc.push(i);
        }
        return acc;
      }, [])
    : [];

  useEffect(() => {
    if (inChatMatches.length === 0) return;
    const clampedIdx = Math.min(activeMatchPos, inChatMatches.length - 1);
    const targetIdx = inChatMatches[clampedIdx];
    const el = document.querySelector(`[data-chat-msg-idx="${targetIdx}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [inChatQuery, activeMatchPos, inChatMatches.length]);

  const handleLoadOlderMessages = async () => {
    if (!chatboxId || earlierMessageIds.length === 0 || loadingOlderMessages) {
      return 0;
    }
    const FRIEND_PAGE_SIZE = 40;
    const batchIds = earlierMessageIds.slice(-FRIEND_PAGE_SIZE);
    const remainingIds = earlierMessageIds.slice(
      0,
      Math.max(0, earlierMessageIds.length - FRIEND_PAGE_SIZE)
    );
    const container = messagesContainerRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;

    setLoadingOlderMessages(true);
    try {
      const msgRes = await fetch("/api/get-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIds: batchIds }),
      });
      const msgData = await msgRes.json();
      const olderMsgs = Array.isArray(msgData?.messages) ? msgData.messages : [];
      if (olderMsgs.length > 0) {
        suppressAutoScrollRef.current = true;
        messagesMutationEpochRef.current += 1;
        setMessages((prev) => [...olderMsgs, ...prev]);
        requestAnimationFrame(() => {
          if (container) {
            container.scrollTop = container.scrollHeight - prevScrollHeight;
          }
        });
      }
      setEarlierMessageIds(remainingIds);
      return olderMsgs.length;
    } catch {
      toast.error("Could not load earlier messages.");
      return 0;
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  const isMyChatMsg = useCallback(
    (m) =>
      Boolean(
        userEmail &&
          m?.senderEmail?.toLowerCase() === userEmail.toLowerCase() &&
          !m?.isAI &&
          m?.senderEmail !== "AI"
      ),
    [userEmail]
  );

  const promptStepper = usePromptStepper({
    messages,
    isUserMessage: isMyChatMsg,
    dataAttrName: "data-chat-msg-idx",
    containerRef: messagesContainerRef,
    canLoadOlder: earlierMessageIds.length > 0,
    loadingOlder: loadingOlderMessages,
    onLoadOlder: handleLoadOlderMessages,
    disabled:
      !chatboxId ||
      editingIndex !== null ||
      isAddFriendModalOpen ||
      isAddMemberModalOpen ||
      showPollModal,
    resetKey: chatboxId,
  });

  const requestAiMention = async ({
    prompt,
    replyTo,
    replaceMessageId = null,
    insertAfterId = null,
  }) => {
    setIsAiThinking(true);
    inFlightMutationsRef.current += 1;
    messagesMutationEpochRef.current += 1;
    const controller = new AbortController();
    aiAbortRef.current = controller;

    try {
      const aiRes = await fetch("/api/chat-ai-mention", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          roomId: chatboxId,
          prompt,
          replaceMessageId,
          replyTo,
        }),
      });
      const aiData = await aiRes.json();
      if (aiRes.ok && aiData.success && aiData.message) {
        const aiMsg = {
          ...aiData.message,
          roomId: chatboxId,
          chatboxId,
        };
        messagesMutationEpochRef.current += 1;
        if (aiData.replaced && replaceMessageId) {
          setMessages((prev) => {
            const existingIdx = prev.findIndex(
              (m) => String(m._id) === String(replaceMessageId)
            );
            if (existingIdx !== -1) {
              return prev.map((m, i) => (i === existingIdx ? aiMsg : m));
            }
            if (insertAfterId) {
              const afterIdx = prev.findIndex(
                (m) => String(m._id) === String(insertAfterId)
              );
              if (afterIdx !== -1) {
                return [
                  ...prev.slice(0, afterIdx + 1),
                  aiMsg,
                  ...prev.slice(afterIdx + 1),
                ];
              }
            }
            return [...prev, aiMsg];
          });
          socket.current?.emit("edit-message", {
            messageId: aiMsg._id,
            newText: aiMsg.text,
            roomId: chatboxId,
          });
        } else {
          pendingSentMessagesRef.current.push({
            _id: String(aiMsg._id),
            text: aiMsg.text,
          });
          socket.current?.emit("send-message", aiMsg);
          const aiMsgIdStr = String(aiMsg._id);
          setStreamingAiMsgId(aiMsgIdStr);
          setIsAiThinking(false);
          setMessages((prev) => [...prev, { ...aiMsg, text: "" }]);
          const revealer = createSmoothTextRevealer({
            signal: controller.signal,
            onUpdate: (partial) => {
              setMessages((prev) =>
                prev.map((m) =>
                  String(m._id) === aiMsgIdStr ? { ...m, text: partial } : m
                )
              );
            },
          });
          revealer.pushTarget(aiMsg.text);
          await revealer.finish();
          setStreamingAiMsgId((prev) => (prev === aiMsgIdStr ? null : prev));
        }
      } else {
        toast.error(aiData.error || "AI could not respond.");
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        toast.error("AI mention failed.");
      }
    } finally {
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
      setStreamingAiMsgId(null);
      setIsAiThinking(false);
    }
  };

  const stopAiGeneration = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setStreamingAiMsgId(null);
    setIsAiThinking(false);
    toast.info("Stopped AI response.");
  };

  const handleToggleMute = async (frnd) => {
    const nextMuted = !frnd.muted;
    try {
      const res = await fetch("/api/chatboxes/mute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatboxId: frnd.chatbox_id, mute: nextMuted }),
      });
      if (res.ok) {
        invalidateClientCache("friends", { owner: userEmail });
        setFriends((prev) =>
          prev.map((f) =>
            f.chatbox_id === frnd.chatbox_id ? { ...f, muted: nextMuted } : f
          )
        );
        toast.success(nextMuted ? "Chat muted." : "Chat unmuted.");
      }
    } catch {
      toast.error("Could not update mute setting.");
    } finally {
      setMenuOpenId(null);
    }
  };

  const handleUnfriendOrBlock = async (frnd, action) => {
    try {
      const res = await fetch("/api/friends/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetEmail: frnd.email,
          chatboxId: frnd.chatbox_id,
          action,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Action failed.");
        return;
      }
      invalidateClientCache(["friends", "blocked_users", `chatbox:${frnd.chatbox_id}`], {
        owner: userEmail,
      });

      if (action === "unfriend") {
        setFriends((prev) => prev.filter((f) => f.chatbox_id !== frnd.chatbox_id));
        if (String(chatboxId) === String(frnd.chatbox_id)) {
          setSelectedFriend(null);
          setChatboxId(null);
          setMessages([]);
        }
        toast.success(`Unfriended ${frnd.name || frnd.email}.`);
      } else if (action === "block") {
        const patch = { blockedByMe: true, isBlocked: true };
        setFriends((prev) =>
          prev.map((f) =>
            String(f.chatbox_id) === String(frnd.chatbox_id) ? { ...f, ...patch } : f
          )
        );
        setSelectedFriend((prev) =>
          prev && String(prev.chatbox_id) === String(frnd.chatbox_id)
            ? { ...prev, ...patch }
            : prev
        );
        if (String(chatboxId) === String(frnd.chatbox_id)) {
          setShowStudyRoom(false);
        }
        toast.success(`Blocked ${frnd.name || frnd.email}.`);
      } else if (action === "unblock") {
        const blockedByOther = Boolean(data.blockedByOther);
        const patch = {
          blockedByMe: false,
          blockedByOther,
          isBlocked: blockedByOther,
        };
        setFriends((prev) =>
          prev.map((f) =>
            String(f.chatbox_id) === String(frnd.chatbox_id) ? { ...f, ...patch } : f
          )
        );
        setSelectedFriend((prev) =>
          prev && String(prev.chatbox_id) === String(frnd.chatbox_id)
            ? { ...prev, ...patch }
            : prev
        );
        toast.success(`Unblocked ${frnd.name || frnd.email}.`);
      }
    } catch {
      toast.error("Something went wrong.");
    } finally {
      setMenuOpenId(null);
    }
  };

  const handleToggleBookmark = async (msg) => {
    if (!msg?._id || String(msg._id).startsWith("temp-")) return;
    const msgIdStr = String(msg._id);
    try {
      const res = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "friend",
          messageId: msgIdStr,
          contextId: chatboxId,
          title: selectedFriend?.name || selectedFriend?.email || "Friend Chat",
          senderLabel:
            msg.senderEmail === "AI" || msg.isAI
              ? "ChatterlyAI"
              : msg.senderEmail,
          text: msg.text,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        invalidateClientCache("bookmarks", { owner: userEmail });
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          if (data.bookmarked) next.add(msgIdStr);
          else next.delete(msgIdStr);
          return next;
        });
        toast.success(data.bookmarked ? "Saved to Notes!" : "Removed from Saved Notes.");
      }
    } catch {
      toast.error("Failed to save note.");
    }
  };

  const handleToggleSpeak = (msg) => {
    const idStr = String(msg._id || msg.text);
    if (speakingMsgId === idStr) {
      stopSpeaking();
      setSpeakingMsgId(null);
      return;
    }
    const ok = speakText(msg.text, () => setSpeakingMsgId(null));
    if (ok) setSpeakingMsgId(idStr);
    else toast.error("Read aloud is not supported in this browser.");
  };

  const handlePinMessage = async (messageId) => {
    if (!chatboxId) return;
    try {
      const res = await fetch("/api/chatboxes/pin-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatboxId, messageId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not pin message.");
        return;
      }
      setPinnedMessage(data.pinnedMessage || null);
      invalidateClientCache(`chatbox:${chatboxId}`, { owner: userEmail });
      socket.current?.emit("chat-message-pinned", {
        roomId: chatboxId,
        pinnedMessage: data.pinnedMessage || null,
      });
      toast.success(data.pinnedMessage ? "Message pinned." : "Message unpinned.");
    } catch {
      toast.error("Failed to update pinned message.");
    }
  };

  const handleCreatePoll = async ({ question, options, allowMultiple = false }) => {
    if (!chatboxId) return;
    setIsCreatingPoll(true);
    inFlightMutationsRef.current += 1;
    messagesMutationEpochRef.current += 1;
    try {
      const res = await fetch("/api/polls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatboxId, question, options, allowMultiple }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Failed to create poll.");
        return;
      }
      pendingSentMessagesRef.current.push({
        _id: String(data.message._id),
        text: data.message.text,
      });
      setMessages((prev) => [...prev, data.message]);
      socket.current?.emit("send-message", data.message);
      setShowPollModal(false);
    } catch {
      toast.error("Failed to create poll.");
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
      setIsCreatingPoll(false);
    }
  };

  const handleVotePoll = async (msg, optionId) => {
    if (!chatboxId || !msg?._id) return;
    messagesMutationEpochRef.current += 1;
    try {
      const res = await fetch("/api/polls/vote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chatboxId,
          messageId: String(msg._id),
          optionId,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        invalidateClientCache(`chatbox:${chatboxId}`, { owner: userEmail });
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(msg._id) ? { ...m, poll: data.poll } : m
          )
        );
        socket.current?.emit("poll-updated", {
          roomId: chatboxId,
          messageId: String(msg._id),
          poll: data.poll,
        });
      }
    } catch {
      toast.error("Could not submit vote.");
    }
  };

  const handleToggleArchiveChat = async (frnd) => {
    const nextArchived = !frnd.archived;
    try {
      const res = await fetch("/api/chats/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "friend",
          id: String(frnd.chatbox_id),
          archive: nextArchived,
        }),
      });
      if (res.ok) {
        invalidateClientCache("friends", { owner: userEmail });
        setFriends((prev) =>
          prev.map((f) =>
            f.chatbox_id === frnd.chatbox_id ? { ...f, archived: nextArchived } : f
          )
        );
        setMenuOpenId(null);
        toast.success(nextArchived ? "Chat archived." : "Chat unarchived.");
      }
    } catch {
      toast.error("Could not update archive status.");
    }
  };

  const mentionMatch = input.match(/(?:^|\s)@([^\s]*)$/);
  const mentionSuggestions =
    mentionMatch && selectedFriend
      ? [
          { label: "ChatterlyAI", insert: "@ai ", sub: "Ask AI assistant" },
          ...(selectedFriend.participants || [])
            .filter((p) => p.toLowerCase() !== userEmail?.toLowerCase())
            .map((p) => ({
              label: p.split("@")[0],
              insert: `@${p.split("@")[0]} `,
              sub: p,
            })),
        ].filter(
          (item) =>
            !mentionMatch[1] ||
            item.label.toLowerCase().includes(mentionMatch[1].toLowerCase()) ||
            item.sub.toLowerCase().includes(mentionMatch[1].toLowerCase())
        )
      : [];

  const deliverFriendMessage = async ({
    tempId,
    sentText,
    targetRoomId,
    currentReply,
    baseMessage,
  }) => {
    inFlightMutationsRef.current += 1;
    try {
      const res = await fetch("/api/send-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderEmail: userEmail,
          roomId: targetRoomId,
          text: sentText,
          replyTo: currentReply,
        }),
      });

      const result = await res.json();
      if (res.ok && result.success) {
        const savedMessage = {
          ...baseMessage,
          failed: false,
          _id: result.messageId,
        };

        messagesMutationEpochRef.current += 1;
        pendingSentMessagesRef.current.push({
          _id: String(result.messageId),
          text: sentText,
        });
        setMessages((prev) =>
          prev.map((m) => (String(m._id) === tempId ? savedMessage : m))
        );
        invalidateClientCache([`chatbox:${targetRoomId}`, "friends", "analytics"], {
          owner: userEmail,
        });
        socket.current?.emit("send-message", savedMessage);

        // Handle @ai mention inside friend chat
        const aiMentionMatch = sentText.trim().match(/^@ai[\s:,-]+([\s\S]+)/i);
        if (aiMentionMatch && aiMentionMatch[1]?.trim()) {
          await requestAiMention({
            prompt: aiMentionMatch[1].trim(),
            replyTo: {
              messageId: result.messageId,
              senderName: user?.name || userEmail,
              text: sentText,
            },
          });
        }
      } else if (res.status === 403 && result.blocked) {
        setMessages((prev) => prev.filter((m) => String(m._id) !== tempId));
        const patch = {
          isBlocked: true,
          blockedByMe: Boolean(result.blockedByMe),
          blockedByOther: Boolean(result.blockedByOther),
        };
        setFriends((prev) =>
          prev.map((f) =>
            String(f.chatbox_id) === String(targetRoomId) ? { ...f, ...patch } : f
          )
        );
        setSelectedFriend((prev) =>
          prev && String(prev.chatbox_id) === String(targetRoomId)
            ? { ...prev, ...patch }
            : prev
        );
        toast.error(result.error || "Cannot send messages to this user.");
      } else {
        setMessages((prev) =>
          prev.map((m) => (String(m._id) === tempId ? { ...m, failed: true } : m))
        );
        toast.error(result.error || "Failed to send message.");
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) => (String(m._id) === tempId ? { ...m, failed: true } : m))
      );
      toast.error("Failed to send message.");
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  };

  const handleRetryMessage = async (msg) => {
    if (!msg?._id || !msg?.text) return;
    const tempId = String(msg._id);
    setMessages((prev) =>
      prev.map((m) => (String(m._id) === tempId ? { ...m, failed: false } : m))
    );
    await deliverFriendMessage({
      tempId,
      sentText: msg.text,
      targetRoomId: msg.roomId || msg.chatboxId || chatboxId,
      currentReply: msg.replyTo || null,
      baseMessage: msg,
    });
  };

  const sendMessage = async () => {
    const sentText = input;
    const targetRoomId = chatboxId;
    if (!sentText.trim() || !targetRoomId || !userEmail) return;
    const currentReply = replyingTo;

    notifyTyping(false);

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const optimisticMessage = {
      _id: tempId,
      senderEmail: userEmail,
      roomId: targetRoomId,
      chatboxId: targetRoomId,
      text: sentText,
      timestamp: nowIso,
      readBy: [userEmail],
      replyTo: currentReply,
      reactions: [],
    };

    messagesMutationEpochRef.current += 1;

    setMessages((prev) => [...prev, optimisticMessage]);
    setInput("");
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
    setReplyingTo(null);
    setFriends((prevFriends) => {
      const updated = prevFriends.map((f) =>
        f.chatbox_id === targetRoomId ? { ...f, lastModified: nowIso } : f
      );
      return [...updated].sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return new Date(b.lastModified) - new Date(a.lastModified);
      });
    });

    await deliverFriendMessage({
      tempId,
      sentText,
      targetRoomId,
      currentReply,
      baseMessage: optimisticMessage,
    });
  };

  const handleReactMessage = async (msg, emoji) => {
    if (!msg?._id || !chatboxId) return;
    setReactPickerId(null);
    try {
      const res = await fetch("/api/messages/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "friend",
          messageId: String(msg._id),
          contextId: chatboxId,
          emoji,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessages((prev) =>
          prev.map((m) =>
            String(m._id) === String(msg._id)
              ? { ...m, reactions: data.reactions }
              : m
          )
        );
        socket.current?.emit("message-reacted", {
          roomId: chatboxId,
          messageId: String(msg._id),
          reactions: data.reactions,
        });
      }
    } catch {
      toast.error("Failed to update reaction.");
    }
  };

  const resolveMessageId = async (index, currentMsg) => {
    if (currentMsg?._id && !String(currentMsg._id).startsWith("temp-")) {
      return currentMsg._id;
    }
    if (!chatboxId) return null;

    const cbRes = await fetch(`/api/get-chatbox?chatbox_id=${chatboxId}`);
    if (!cbRes.ok) return null;
    const cbData = await cbRes.json();
    const messageIds = cbData?.chatbox?.messages || [];
    if (messageIds.length === 0) return null;

    const msgRes = await fetch("/api/get-messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageIds }),
    });
    if (!msgRes.ok) return null;
    const { messages: fullMessages } = await msgRes.json();
    if (Array.isArray(fullMessages)) {
      setMessages(fullMessages);
      return fullMessages[index]?._id || null;
    }
    return null;
  };

  const handleEditMessage = (index) => {
    setEditingIndex(index);
    setEditingText(messages[index]?.text || "");
  };

  const confirmEditMessage = async () => {
    const trimmedText = editingText.trim();
    if (editingIndex === null || !trimmedText) return;

    const targetIndex = editingIndex;
    const updatedMsg = messages[targetIndex];
    const previousText = updatedMsg?.text;

    messagesMutationEpochRef.current += 1;
    inFlightMutationsRef.current += 1;

    setMessages((prev) =>
      prev.map((m, i) => (i === targetIndex ? { ...m, text: trimmedText } : m))
    );
    setEditingIndex(null);
    setEditingText("");

    try {
      const targetId = await resolveMessageId(targetIndex, updatedMsg);
      if (!targetId) {
        setMessages((prev) =>
          prev.map((m, i) => (i === targetIndex ? { ...m, text: previousText } : m))
        );
        toast.error("Could not find message ID. Please refresh and try again.");
        return;
      }

      const res = await fetch("/api/edit-chat-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: targetId,
          newText: trimmedText,
        }),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        invalidateClientCache(`chatbox:${chatboxId}`, { owner: userEmail });
        messagesMutationEpochRef.current += 1;
        setMessages((prev) =>
          prev.map((m, i) =>
            i === targetIndex ? { ...m, _id: targetId, text: trimmedText } : m
          )
        );

        socket.current?.emit("edit-message", {
          messageId: targetId,
          newText: trimmedText,
          roomId: chatboxId,
        });

        // If edited message is an @ai prompt, generate/update the AI response
        const aiMentionMatch = trimmedText.match(/^@ai[\s:,-]+([\s\S]+)/i);
        if (aiMentionMatch && aiMentionMatch[1]?.trim()) {
          const linkedAiMsg =
            messages.find(
              (m) =>
                (m.senderEmail === "AI" || m.isAI) &&
                String(m.replyTo?.messageId) === String(targetId)
            ) ||
            (messages[targetIndex + 1] &&
            (messages[targetIndex + 1].senderEmail === "AI" ||
              messages[targetIndex + 1].isAI)
              ? messages[targetIndex + 1]
              : null);

          if (linkedAiMsg?._id) {
            setMessages((prev) =>
              prev.filter((m) => String(m._id) !== String(linkedAiMsg._id))
            );
          }

          await requestAiMention({
            prompt: aiMentionMatch[1].trim(),
            replaceMessageId: linkedAiMsg?._id
              ? String(linkedAiMsg._id)
              : null,
            insertAfterId: targetId,
            replyTo: {
              messageId: targetId,
              senderName: user?.name || userEmail,
              text: trimmedText,
            },
          });
        }
      } else {
        setMessages((prev) =>
          prev.map((m, i) => (i === targetIndex ? { ...m, text: previousText } : m))
        );
        toast.error(result.error || "Failed to edit message.");
      }
    } catch {
      setMessages((prev) =>
        prev.map((m, i) => (i === targetIndex ? { ...m, text: previousText } : m))
      );
      toast.error("Failed to edit message.");
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  };

  const handleDeleteMessage = async (index) => {
    const msg = messages[index];
    if (!msg) return;
    const previousMessages = messages;

    messagesMutationEpochRef.current += 1;
    inFlightMutationsRef.current += 1;
    setMessages((prev) => prev.filter((_, i) => i !== index));

    try {
      const targetId = await resolveMessageId(index, msg);
      if (!targetId) {
        setMessages(previousMessages);
        toast.error("Could not find message ID. Please refresh and try again.");
        return;
      }

      const res = await fetch("/api/delete-chat-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: targetId,
          chatboxId: chatboxId,
        }),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        invalidateClientCache(`chatbox:${chatboxId}`, { owner: userEmail });
        messagesMutationEpochRef.current += 1;
        socket.current?.emit("delete-message", {
          messageId: targetId,
          roomId: chatboxId,
        });
      } else {
        setMessages(previousMessages);
        toast.error(result.error || "Failed to delete message.");
      }
    } catch {
      setMessages(previousMessages);
      toast.error("Failed to delete message.");
    } finally {
      inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
    }
  };

  // handling the logout of a user
  const handleLogout = async () => {
    await performLogout({ socketRef: socket });
  };

  useEffect(() => {
    editingIndexRef.current = editingIndex;
  }, [editingIndex]);

  useEffect(() => {
    const prev = prevScrollMetaRef.current;
    const chatChanged = prev.chatboxId !== chatboxId;
    const newMessageAdded = messages.length > prev.count;
    prevScrollMetaRef.current = { chatboxId, count: messages.length };
    if (suppressAutoScrollRef.current) {
      suppressAutoScrollRef.current = false;
      return;
    }
    const container = messagesContainerRef.current;
    if (chatChanged || newMessageAdded) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    } else if (streamingAiMsgId && container) {
      const distFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      if (distFromBottom < 140) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages, chatboxId, streamingAiMsgId]);
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        sidebarRef.current &&
        !sidebarRef.current.contains(event.target) &&
        !event.target.closest("button") // ignore clicks on the toggle button
      ) {
        setIsSidebarOpen(false);
      }
    };

    if (isSidebarOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isSidebarOpen]);

return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#F3EDE1] relative">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
        * { box-sizing: border-box; }
        body { font-family: 'DM Sans', sans-serif; background: #F3EDE1; margin: 0; }
        .serif { font-family: 'Fraunces', serif; }

        .nav-item { display:flex; align-items:center; gap:10px; padding:9px 12px; border-radius:8px; font-size:0.875rem; color:#7A7568; text-decoration:none; transition:background .15s,color .15s; }
        .nav-item:hover { background:#EDE7DA; color:#1C1F1A; }
        .nav-item.active { background:#EDE7DA; color:#1C1F1A; font-weight:500; }

        .friend-item { display:flex; align-items:center; justify-content:space-between; width:100%; text-align:left; padding:8px 10px; border-radius:7px; border:none; background:transparent; cursor:pointer; font-size:0.8rem; color:#7A7568; font-family:'DM Sans',sans-serif; transition:background .15s,color .15s; }
        .friend-item:hover { background:#EDE7DA; color:#1C1F1A; }
        .friend-item.selected { background:#EDE7DA; color:#1C1F1A; font-weight:500; }
        .friend-item.updated { transform:scale(1.02); box-shadow:0 2px 8px rgba(0,0,0,0.08); }

        .ctx-menu { background:#FDFAF5; border:1.5px solid #D6CFBF; border-radius:8px; box-shadow:0 4px 16px rgba(0,0,0,0.1); overflow:hidden; width:148px; }
        .ctx-btn { display:flex; align-items:center; gap:8px; width:100%; padding:8px 12px; border:none; background:transparent; font-size:0.8rem; color:#4A4540; cursor:pointer; font-family:'DM Sans',sans-serif; transition:background .12s; text-align:left; }
        .ctx-btn:hover { background:#EDE7DA; }
        .ctx-btn.danger { color:#B94040; }
        .ctx-btn.danger:hover { background:#FCEAEA; }

        .rename-input { background:#FDFAF5; border:1.5px solid #D6CFBF; border-radius:7px; font-size:0.8rem; font-family:'DM Sans',sans-serif; color:#1C1F1A; padding:5px 10px; width:73%; }
        .rename-input:focus { outline:none; border-color:#5C6B5C; box-shadow:0 0 0 2px rgba(92,107,92,0.12); }

        .bubble-me     { background:#3A4A3A; color:#FDFAF5; border-radius:14px 14px 4px 14px; }
        .bubble-friend { background:#FDFAF5; color:#1C1F1A; border-radius:14px 14px 14px 4px; border:1px solid #E8E2D6; }

        .code-block { background:#2A2F28; color:#D4EDAC; border-radius:8px; padding:16px; overflow-x:auto; font-size:0.82rem; position:relative; margin-bottom:1rem; }
        .inline-code { background:#EDE7DA; color:#3A4A3A; padding:2px 6px; border-radius:4px; font-size:0.9em; }
        .md-table { border-collapse:collapse; min-width:500px; font-size:0.85rem; width:100%; }
        .md-table th { background:#EDE7DA; color:#1C1F1A; border:1px solid #D6CFBF; padding:8px 12px; text-align:left; font-weight:500; }
        .md-table td { border:1px solid #E8E2D6; padding:8px 12px; text-align:left; }
        .md-table tr:nth-child(even) td { background:#F7F2E8; }

        .chat-input { background:#FDFAF5; border:1.5px solid #D6CFBF; border-radius:10px; font-size:0.875rem; font-family:'DM Sans',sans-serif; color:#1C1F1A; resize:vertical; transition:border-color .15s; }
        .chat-input::placeholder { color:#C4BDB0; }
        .chat-input:focus { outline:none; border-color:#5C6B5C; box-shadow:0 0 0 3px rgba(92,107,92,0.1); }

        .mic-btn { padding:9px; border-radius:8px; border:1.5px solid #D6CFBF; background:#FDFAF5; cursor:pointer; transition:background .15s; color:#7A7568; }
        .mic-btn:hover { background:#EDE7DA; }
        .mic-btn.listening { background:#B94040; border-color:#B94040; color:#FDFAF5; }

        .send-btn { padding:9px 14px; border-radius:8px; background:#3A4A3A; color:#FDFAF5; border:none; cursor:pointer; transition:background .15s; display:flex; align-items:center; }
        .send-btn:hover { background:#1C1F1A; }
        .send-btn:disabled { opacity:.4; cursor:not-allowed; }

        .msg-action { display:inline-flex; align-items:center; gap:4px; font-size:0.7rem; color:#A09B92; background:none; border:none; cursor:pointer; padding:2px 5px; border-radius:4px; transition:color .12s,background .12s; font-family:'DM Sans',sans-serif; }
        .msg-action:hover { color:#1C1F1A; background:#EDE7DA; }
        .msg-action.danger:hover { color:#B94040; background:#FCEAEA; }

        .modal-input { width:100%; border:1.5px solid #D6CFBF; border-radius:8px; padding:8px 12px; font-size:0.875rem; font-family:'DM Sans',sans-serif; color:#1C1F1A; background:#FDFAF5; }
        .modal-input:focus { outline:none; border-color:#5C6B5C; box-shadow:0 0 0 2px rgba(92,107,92,0.1); }
        .modal-input::placeholder { color:#C4BDB0; }

        .logout-btn { display:flex; align-items:center; gap:10px; width:100%; padding:9px 12px; border-radius:8px; border:none; background:transparent; cursor:pointer; font-size:0.875rem; color:#A09B92; transition:background .15s,color .15s; font-family:'DM Sans',sans-serif; }
        .logout-btn:hover { background:#FCEAEA; color:#B94040; }

        .new-friend-btn { display:flex; align-items:center; gap:10px; width:100%; padding:9px 12px; border-radius:8px; border:1.5px solid #D6CFBF; background:#FDFAF5; cursor:pointer; font-size:0.82rem; color:#4A4540; transition:background .15s,border-color .15s; font-family:'DM Sans',sans-serif; }
        .new-friend-btn:hover { background:#EDE7DA; border-color:#7A8F6F; }

        .sidebar-overlay { position:fixed; inset:0; background:rgba(28,31,26,0.3); z-index:40; display:none; }
        .sidebar-overlay.show { display:block; }

        .thin-scroll::-webkit-scrollbar { width:4px; }
        .thin-scroll::-webkit-scrollbar-track { background:transparent; }
        .thin-scroll::-webkit-scrollbar-thumb { background:#C8C0B0; border-radius:4px; }
      `}</style>

      {/* Overlay */}
      <div className={`sidebar-overlay ${isSidebarOpen ? "show" : ""}`} onClick={() => setIsSidebarOpen(false)} />

      {/* ─── SIDEBAR ─── */}
      <div
        ref={sidebarRef}
        style={
          isSidebarDesktop
            ? {
                width: `${sidebarWidth}px`,
                transition: isResizingSidebar
                  ? "none"
                  : "width 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 300ms ease",
              }
            : undefined
        }
        className={`fixed left-0 top-0 h-full w-60 bg-[#FDFAF5] border-r border-[#D6CFBF] z-50 flex flex-col transition-transform duration-300 ${
          isSidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        {/* Logo */}
        <div className={`py-4 border-b border-[#D6CFBF] flex items-center flex-shrink-0 ${sidebarCollapsed ? "px-2 justify-center" : "px-4 justify-between"}`}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-md overflow-hidden border border-[#D6CFBF] flex-shrink-0">
              <img src="/chatterly_logo.png" alt="logo" className="w-full h-full object-cover" />
            </div>
            {!sidebarCollapsed && (
              <span className="serif text-[1.05rem] text-[#1C1F1A] truncate">ChatterlyAI</span>
            )}
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar to icon rail"}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar to icon rail"}
              className="hidden lg:flex w-7 h-7 items-center justify-center rounded-md hover:bg-[#EDE7DA] transition-colors bg-transparent border-none cursor-pointer text-[#7A7568]"
            >
              {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] transition-colors bg-transparent border-none cursor-pointer text-[#7A7568]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Nav */}
        <nav className={`py-3 space-y-0.5 flex-shrink-0 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
          {!sidebarCollapsed && (
            <p className="text-[0.62rem] font-medium tracking-[0.1em] uppercase text-[#C4BDB0] px-3 mb-2">Menu</p>
          )}
          <Link href="/dashboard" title="Dashboard" className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <LayoutDashboard size={15} /> {!sidebarCollapsed && "Dashboard"}
          </Link>
          <Link href="/ask-doubt" title="AI Chatbot" className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <Lightbulb size={15} /> {!sidebarCollapsed && "AI Chatbot"}
          </Link>
          <Link href="/chat" title="Chat with Friends" className={`nav-item active ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <MessageCircleMore size={15} /> {!sidebarCollapsed && "Chat with Friends"}
          </Link>
        </nav>

        {/* New friend */}
        <div className={`py-2 flex-shrink-0 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
          <div className="h-px bg-[#D6CFBF] mb-2" />
          <button
            onClick={openAddFriendModal}
            title="New Friend Chat"
            className={`new-friend-btn ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
          >
            <UserPlus size={14} /> {!sidebarCollapsed && "New Friend Chat"}
          </button>
          <div className="h-px bg-[#D6CFBF] mt-2" />
        </div>

        {/* Friends list */}
        {sidebarCollapsed ? (
          <div className="flex-1 flex flex-col items-center py-2 gap-1.5 overflow-y-auto thin-scroll">
            {friends
              .filter((f) => !f.archived)
              .slice(0, 8)
              .map((frnd) => (
                <button
                  key={frnd.chatbox_id}
                  type="button"
                  onClick={() => handleFriendSelect(frnd)}
                  title={frnd.name || frnd.email}
                  className={`relative w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium border cursor-pointer transition-colors ${
                    selectedFriend?.chatbox_id === frnd.chatbox_id
                      ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                      : "bg-[#F3EDE1] text-[#3A4A3A] border-[#D6CFBF] hover:bg-[#EDE7DA]"
                  }`}
                >
                  {(frnd.name || frnd.email || "?").charAt(0).toUpperCase()}
                  {frnd.unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#B94040] border border-[#FDFAF5]" />
                  )}
                </button>
              ))}
          </div>
        ) : (
        <div className="thin-scroll flex-1 overflow-y-auto px-3 py-1">
          {friendRequests.length > 0 && (
            <div className="mb-3 p-2 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF] space-y-2">
              <p className="text-[0.62rem] font-semibold tracking-[0.1em] uppercase text-[#5C6B5C]">
                Incoming Requests ({friendRequests.length})
              </p>
              {friendRequests.map((reqItem) => (
                <div key={reqItem._id} className="bg-[#FDFAF5] border border-[#E8E2D6] rounded-md p-2 space-y-1.5">
                  <p className="text-xs font-medium text-[#1C1F1A] truncate">{reqItem.fromName}</p>
                  <p className="text-[10px] text-[#7A7568] truncate">{reqItem.fromEmail}</p>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRespondFriendRequest(reqItem._id, "accept")}
                      className="flex-1 text-[11px] py-1 rounded bg-[#3A4A3A] text-[#FDFAF5] border-none cursor-pointer"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRespondFriendRequest(reqItem._id, "decline")}
                      className="flex-1 text-[11px] py-1 rounded bg-[#EDE7DA] text-[#B94040] border border-[#D6CFBF] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {outgoingRequests.length > 0 && (
            <div className="mb-3 p-2 rounded-lg bg-[#FDFAF5] border border-[#E8E2D6] space-y-1.5">
              <p className="text-[0.62rem] font-semibold tracking-[0.1em] uppercase text-[#A09B92]">
                Sent Pending ({outgoingRequests.length})
              </p>
              {outgoingRequests.map((reqItem) => (
                <div key={reqItem._id} className="flex items-center justify-between gap-1.5 text-[11px] text-[#7A7568]">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1C1F1A] truncate">{reqItem.toName || reqItem.toEmail}</p>
                    <p className="text-[10px] text-[#A09B92] truncate">{reqItem.toEmail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRespondFriendRequest(reqItem._id, "cancel")}
                    className="text-[10px] px-2 py-0.5 rounded bg-[#EDE7DA] text-[#B94040] border border-[#D6CFBF] cursor-pointer flex-shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Quick Sidebar Filter & Smart Chips */}
          <div className="mb-2.5 space-y-1.5">
            <div className="relative">
              <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A09B92] pointer-events-none" />
              <input
                type="text"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="Filter friends or groups..."
                className="w-full pl-7 pr-6 py-1.5 text-[11px] rounded-lg border border-[#D6CFBF] bg-[#F3EDE1]/65 text-[#1C1F1A] placeholder:text-[#A09B92] focus:outline-none focus:border-[#5C6B5C]"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#A09B92] hover:text-[#1C1F1A] bg-transparent border-none cursor-pointer p-0"
                >
                  <X size={11} />
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { id: "all", label: "All" },
                { id: "unread", label: "Unread" },
                { id: "groups", label: "Groups" },
                { id: "pinned", label: "Pinned" },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setSidebarFilter(chip.id)}
                  className={`text-[10px] px-2 py-0.5 rounded-full border cursor-pointer transition ${
                    sidebarFilter === chip.id
                      ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                      : "bg-transparent text-[#7A7568] border-[#D6CFBF] hover:bg-[#EDE7DA]"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between px-2 mb-2">
            <p className="text-[0.62rem] font-medium tracking-[0.1em] uppercase text-[#C4BDB0]">
              {showArchived ? "Archived" : "Chats"}
            </p>
            {friends.some((f) => f.archived) && (
              <button
                type="button"
                onClick={() => setShowArchived((s) => !s)}
                className="text-[10px] text-[#5C6B5C] hover:underline bg-transparent border-none cursor-pointer"
              >
                {showArchived
                  ? "Active"
                  : `Archived (${friends.filter((f) => f.archived).length})`}
              </button>
            )}
          </div>

          <AnimatePresence>
            {(() => {
              const q = sidebarSearch.trim().toLowerCase();
              const filteredFriends = friends.filter((f) => {
                if (Boolean(f.archived) !== showArchived) return false;
                if (sidebarFilter === "unread" && !(f.unreadCount > 0)) return false;
                if (sidebarFilter === "groups" && !f.isGroup) return false;
                if (sidebarFilter === "pinned" && !f.pinned) return false;
                if (q) {
                  const hay = `${f.name || ""} ${f.email || ""}`.toLowerCase();
                  if (!hay.includes(q)) return false;
                }
                return true;
              });

              if (filteredFriends.length === 0) {
                return (
                  <p className="text-xs text-[#C4BDB0] px-2 py-1">
                    {q || sidebarFilter !== "all"
                      ? "No matching chats"
                      : showArchived
                      ? "No archived chats"
                      : "No previous chats"}
                  </p>
                );
              }

              return filteredFriends.map((frnd) => (
              <div key={frnd.chatbox_id} className="relative group mb-0.5">

                {editingFriendId === frnd.chatbox_id ? (
                  <div className="px-2 py-1">
                    <input
                      type="text"
                      value={editedFriendName}
                      onChange={(e) => setEditedFriendName(e.target.value)}
                      onBlur={() => {
                        if (editedFriendName.trim() && editedFriendName !== frnd.name) handleEditChatName(frnd.chatbox_id);
                        setEditingFriendId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (editedFriendName.trim() && editedFriendName !== frnd.name) handleEditChatName(frnd.chatbox_id);
                          setEditingFriendId(null);
                        } else if (e.key === "Escape") { setEditingFriendId(null); }
                      }}
                      className="rename-input"
                      autoFocus
                    />
                  </div>
                ) : (
                  <button
                    onClick={() => handleFriendSelect(frnd)}
                    onDoubleClick={() => { setEditingFriendId(frnd.chatbox_id); setEditedFriendName(frnd.name || ""); }}
                    className={`friend-item ${selectedFriend?.chatbox_id === frnd.chatbox_id ? "selected" : ""} ${updatedChatboxId === frnd.chatbox_id ? "updated" : ""}`}
                    style={{ paddingRight: "48px" }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {frnd.isGroup && (
                        <Users size={11} className="text-[#5C6B5C] flex-shrink-0" title="Group chat" />
                      )}
                      <span className="truncate text-[0.8rem]">
                        {frnd.name
                          ? frnd.name.length > 14 ? frnd.name.slice(0, 14) + "…" : frnd.name
                          : frnd.email}
                      </span>
                      {frnd.isBlocked ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#FCEAEA] text-[#B94040] text-[9px] font-medium flex-shrink-0">
                          Blocked
                        </span>
                      ) : (
                        !frnd.isGroup && onlineMap[frnd.email] && (
                          <span className="w-1.5 h-1.5 bg-[#4CAF6A] rounded-full flex-shrink-0" />
                        )
                      )}
                      {frnd.unreadCount > 0 && (
                        <span className="ml-auto px-1.5 py-0.5 rounded-full bg-[#3A4A3A] text-[#FDFAF5] text-[10px] font-semibold leading-none">
                          {frnd.unreadCount}
                        </span>
                      )}
                    </span>
                  </button>
                )}

                {/* Pin + 3-dot */}
                <div className="absolute top-[22%] right-1 flex items-center gap-0.5">
                  {frnd.pinned && (
                    <span className="text-[#A09B92]" title="Pinned">
                      <TiPinOutline size={12} />
                    </span>
                  )}
                  <button
                    ref={(el) => (menuRefs.current[frnd.chatbox_id] = el)}
                    onClick={(e) => { e.preventDefault(); setMenuOpenId((prev) => prev === frnd.chatbox_id ? null : frnd.chatbox_id); }}
                    className={`p-1 rounded bg-transparent border-none cursor-pointer text-[#A09B92] transition-opacity ${menuOpenId === frnd.chatbox_id ? "opacity-100 bg-[#E8E2D6]" : "opacity-0 group-hover:opacity-100"}`}
                  >
                    <EllipsisVertical size={14} />
                  </button>
                </div>

                {/* Dropdown */}
                <AnimatePresence>
                  {menuOpenId === frnd.chatbox_id && (
                    <motion.div
                      ref={menuRef}
                      key={frnd.chatbox_id}
                      initial={{ opacity: 0, y: -4, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.97 }}
                      transition={{ duration: 0.15, ease: "easeOut" }}
                      className="ctx-menu absolute right-1 top-8 z-20"
                    >
                      <button onClick={() => { setEditingFriendId(frnd.chatbox_id); setEditedFriendName(frnd.name || ""); setMenuOpenId(null); }} className="ctx-btn">
                        <Edit size={13} /> Edit name
                      </button>
                      <button onClick={() => { setChatToDelete(frnd); setShowDeleteConfirm(true); setMenuOpenId(null); }} className="ctx-btn danger">
                        <Trash2 size={13} /> Delete
                      </button>
                      <button onClick={() => handlePinChatName(frnd)} className="ctx-btn">
                        <Pin size={13} /> {frnd.pinned ? "Unpin" : "Pin chat"}
                      </button>
                      <button onClick={() => handleToggleMute(frnd)} className="ctx-btn">
                        {frnd.muted ? <BellRing size={13} /> : <BellOff size={13} />}
                        {frnd.muted ? "Unmute alerts" : "Mute alerts"}
                      </button>
                      <button onClick={() => handleToggleArchiveChat(frnd)} className="ctx-btn">
                        {frnd.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                        {frnd.archived ? "Unarchive" : "Archive"}
                      </button>
                      {!frnd.isGroup && (
                        <>
                          <button onClick={() => handleUnfriendOrBlock(frnd, "unfriend")} className="ctx-btn">
                            <UserMinus size={13} /> Unfriend
                          </button>
                          {frnd.blockedByMe ? (
                            <button onClick={() => handleUnfriendOrBlock(frnd, "unblock")} className="ctx-btn">
                              <Ban size={13} /> Unblock user
                            </button>
                          ) : (
                            <button onClick={() => handleUnfriendOrBlock(frnd, "block")} className="ctx-btn danger">
                              <Ban size={13} /> Block user
                            </button>
                          )}
                        </>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ));
            })()}
          </AnimatePresence>
        </div>
        )}

        {/* Focus Timer + Study Deck + Status & Logout Footer */}
        <SidebarProductivityFooter
          user={{}}
          userEmail={userEmail}
          collapsed={sidebarCollapsed}
          onLogout={handleLogout}
        />
        {isSidebarDesktop && !sidebarCollapsed && (
          <ResizeHandle
            side="right"
            active={isResizingSidebar}
            onMouseDown={handleSidebarResizeStart}
            onTouchStart={handleSidebarResizeStart}
            onDoubleClick={handleResetSidebarWidth}
          />
        )}
      </div>

      {/* ─── MAIN ─── */}
      <div
        style={
          isSidebarDesktop
            ? {
                marginLeft: `${sidebarWidth}px`,
                transition: isResizingSidebar
                  ? "none"
                  : "margin-left 240ms cubic-bezier(0.22, 1, 0.36, 1)",
              }
            : undefined
        }
        className="flex flex-col flex-1 min-h-0 overflow-hidden lg:ml-60"
      >

        {/* Header */}
        <header className="bg-[#F3EDE1]/90 backdrop-blur-md border-b border-[#D6CFBF] px-5 py-3.5 sticky top-0 z-20 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="lg:hidden w-8 h-8 flex items-center justify-center rounded-md border border-[#D6CFBF] bg-transparent cursor-pointer text-[#7A7568] hover:bg-[#EDE7DA] transition-colors"
            >
              {isSidebarOpen ? <X size={15} /> : <Menu size={15} />}
            </button>
            <MessageCircleMore size={15} className="text-[#5C6B5C] flex-shrink-0" />
            <div className="min-w-0">
              <button
                type="button"
                disabled={!chatboxId || !selectedFriend}
                onClick={() => chatboxId && setShowGroupDrawer(true)}
                className="text-left bg-transparent border-none p-0 cursor-pointer disabled:cursor-default"
              >
                <h1 className="serif text-[1.15rem] text-[#1C1F1A] tracking-tight truncate flex items-center gap-1.5">
                  {selectedFriend
                    ? selectedFriend.name || selectedFriend.email
                    : "Chat with Friends"}
                </h1>
                {selectedFriend?.isGroup && (
                  <p className="text-[11px] text-[#7A7568] truncate">
                    Group · {selectedFriend.participants?.length || 3} members · Manage
                  </p>
                )}
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {chatboxId && selectedFriend && (
              <>
                {selectedFriend.isGroup && (
                  <button
                    type="button"
                    onClick={() => setShowGroupDrawer(true)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#4A4540] hover:bg-[#EDE7DA] transition cursor-pointer"
                    title="View members & group controls"
                  >
                    <Users size={13} className="text-[#5C6B5C]" />
                    <span className="hidden md:inline">Members</span>
                  </button>
                )}
                {!selectedFriend.isBlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowStudyRoom((s) => {
                        const next = !s;
                        if (next) setActivePreview(null);
                        return next;
                      });
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition cursor-pointer ${
                      showStudyRoom
                        ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                        : "bg-[#FDFAF5] border-[#D6CFBF] text-[#4A4540] hover:bg-[#EDE7DA]"
                    }`}
                    title="Open Collaborative Whiteboard, Code Pad & Tasks"
                  >
                    <LayoutPanelLeft size={13} />
                    <span className="hidden md:inline">Study Room</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fetchChatCatchup(chatboxId, 20)}
                  disabled={loadingCatchup}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EDF2EC] border border-[#B8C7B4] text-xs text-[#3A4A3A] hover:bg-[#DCE7DA] transition cursor-pointer disabled:opacity-50"
                  title="AI Catch-Up summary of recent messages"
                >
                  <Sparkles size={12} />
                  <span className="hidden sm:inline">{loadingCatchup ? "Summarizing…" : "Catch Up"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInChatSearch((prev) => !prev);
                    setActiveMatchPos(0);
                    setTimeout(() => inChatSearchInputRef.current?.focus(), 60);
                  }}
                  className={`flex items-center gap-1 px-2 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                    showInChatSearch
                      ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                      : "bg-[#FDFAF5] border-[#D6CFBF] text-[#7A7568] hover:text-[#1C1F1A]"
                  }`}
                  title="Find in this chat"
                >
                  <Search size={13} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={toggleAlerts}
              title={alertsEnabled ? "Chat alerts on" : "Enable chat sound & desktop alerts"}
              className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] text-[#4A4540] hover:bg-[#EDE7DA] transition cursor-pointer"
            >
              {alertsEnabled ? <BellRing size={14} className="text-[#3A4A3A]" /> : <BellOff size={14} />}
            </button>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("open-global-search"))}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#7A7568] hover:text-[#1C1F1A] hover:border-[#7A8F6F] transition cursor-pointer"
              title="Search messages (Ctrl+K)"
            >
              <Search size={13} />
              <kbd className="text-[10px] px-1 rounded bg-[#F3EDE1] border border-[#E8E2D6]">Ctrl+K</kbd>
            </button>
            <NotificationBell
              onFriendAccepted={(newFriend) => {
                if (!newFriend) return;
                setFriendRequests((prev) =>
                  prev.filter((r) => r.fromEmail !== newFriend.email)
                );
                setFriends((prev) => {
                  const exists = prev.some((f) => f.chatbox_id === newFriend.chatbox_id);
                  return exists ? prev : [newFriend, ...prev];
                });
                handleFriendSelect(newFriend);
              }}
            />
            <Link href="/profile">
              <div className="w-8 h-8 rounded-full overflow-hidden border border-[#D6CFBF] cursor-pointer">
                {user?.image ? (
                  <img src={user.image} alt="User" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[#3A4A3A] flex items-center justify-center">
                    <User size={14} className="text-[#F3EDE1]" />
                  </div>
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* ─── CHAT BODY ─── */}
        <main className="flex-1 relative overflow-hidden flex min-h-0">
          <div className="h-full flex-1 flex flex-col min-w-0 min-h-0">
            <InChatSearchBar
              open={showInChatSearch}
              query={inChatQuery}
              onQueryChange={(val) => {
                setInChatQuery(val);
                setActiveMatchPos(0);
              }}
              matchCount={inChatMatches.length}
              activeMatchIdx={
                inChatMatches.length > 0
                  ? Math.min(activeMatchPos, inChatMatches.length - 1)
                  : 0
              }
              onPrev={() =>
                setActiveMatchPos((p) =>
                  inChatMatches.length
                    ? (p - 1 + inChatMatches.length) % inChatMatches.length
                    : 0
                )
              }
              onNext={() =>
                setActiveMatchPos((p) =>
                  inChatMatches.length ? (p + 1) % inChatMatches.length : 0
                )
              }
              onClose={() => {
                setShowInChatSearch(false);
                setInChatQuery("");
              }}
              inputRef={inChatSearchInputRef}
            />
            {loadingCatchup && (
              <div className="mx-4 mt-2 px-3 py-2 rounded-xl bg-[#EDF2EC] border border-[#B8C7B4] text-xs text-[#3A4A3A] flex-shrink-0">
                Summarizing recent messages…
              </div>
            )}
            {catchupSummary && (
              <div className="mx-4 mt-2 p-3 rounded-xl bg-[#EDF2EC] border border-[#B8C7B4] text-xs space-y-1.5 flex-shrink-0 shadow-sm z-10 max-h-44 overflow-y-auto">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#3A4A3A] flex items-center gap-1.5">
                    <Sparkles size={12} /> Catch-Up Summary
                  </span>
                  <button
                    type="button"
                    onClick={() => setCatchupSummary(null)}
                    className="p-0.5 bg-transparent border-none text-[#7A7568] hover:text-[#1C1F1A] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
                {Array.isArray(catchupSummary.bullets) && catchupSummary.bullets.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[#1C1F1A]">
                    {catchupSummary.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
                {Array.isArray(catchupSummary.decisions) && catchupSummary.decisions.length > 0 && (
                  <p className="text-[11px] text-[#3A4A3A]">
                    <strong>Decisions:</strong> {catchupSummary.decisions.join(" · ")}
                  </p>
                )}
                {Array.isArray(catchupSummary.openQuestions) && catchupSummary.openQuestions.length > 0 && (
                  <p className="text-[11px] text-[#5C6B5C]">
                    <strong>Open Questions:</strong> {catchupSummary.openQuestions.join(" · ")}
                  </p>
                )}
              </div>
            )}
            {friendRequests.length > 0 && messages.length > 0 && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-[#FDFAF5] border border-[#D6CFBF] flex flex-wrap items-center justify-between gap-2 shadow-sm">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#1C1F1A]">
                    Friend request from {friendRequests[0].fromName} ({friendRequests[0].fromEmail})
                    {friendRequests.length > 1 ? ` (+${friendRequests.length - 1} more)` : ""}
                  </p>
                </div>
                <div className="flex gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => handleRespondFriendRequest(friendRequests[0]._id, "accept")}
                    className="px-3 py-1 rounded-md bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRespondFriendRequest(friendRequests[0]._id, "decline")}
                    className="px-3 py-1 rounded-md bg-[#EDE7DA] text-[#B94040] text-xs border border-[#D6CFBF] cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            )}

            {pinnedMessage && (
              <div className="mx-4 mt-2 px-3.5 py-2 rounded-xl bg-[#EDF2EC] border border-[#B8C7B4] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin size={12} className="text-[#3A4A3A] flex-shrink-0" />
                  <span className="font-medium text-[#3A4A3A] flex-shrink-0">Pinned:</span>
                  <span className="text-[#1C1F1A] truncate">{pinnedMessage.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handlePinMessage(null)}
                  className="text-[11px] text-[#7A7568] hover:text-[#B94040] bg-transparent border-none cursor-pointer flex-shrink-0"
                >
                  Unpin
                </button>
              </div>
            )}

            {/* Messages */}
            <div className="relative flex-1 min-h-0 flex flex-col">
              <div
                ref={messagesContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setShowJumpToBottom(distFromBottom > 220);
                  promptStepper.handleContainerScroll();
                }}
                className="thin-scroll flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-4"
              >
              {earlierMessageIds.length > 0 && (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleLoadOlderMessages}
                    disabled={loadingOlderMessages}
                    className="px-3 py-1 rounded-full bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#5C6B5C] hover:bg-[#EDE7DA] transition cursor-pointer disabled:opacity-50"
                  >
                    {loadingOlderMessages
                      ? "Loading earlier messages..."
                      : `Load earlier messages (${earlierMessageIds.length} older)`}
                  </button>
                </div>
              )}
              {messages.length === 0 && !loading && (
                <div className="flex flex-col items-center justify-center h-full pt-16 gap-4">
                  <div className="w-12 h-12 rounded-full bg-[#EDE7DA] flex items-center justify-center">
                    <MessageCircleMore size={20} className="text-[#7A7568]" />
                  </div>
                  <p className="text-sm text-[#A09B92]">Select a friend to start chatting</p>
                  {friendRequests.length > 0 && (
                    <div className="w-full max-w-sm bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-4 space-y-2.5">
                      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5C6B5C]">
                        Pending Friend Requests ({friendRequests.length})
                      </p>
                      {friendRequests.map((reqItem) => (
                        <div key={reqItem._id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F3EDE1] border border-[#D6CFBF]">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#1C1F1A] truncate">{reqItem.fromName}</p>
                            <p className="text-[11px] text-[#7A7568] truncate">{reqItem.fromEmail}</p>
                          </div>
                          <div className="flex gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRespondFriendRequest(reqItem._id, "accept")}
                              className="px-2.5 py-1 rounded-md bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRespondFriendRequest(reqItem._id, "decline")}
                              className="px-2.5 py-1 rounded-md bg-[#EDE7DA] text-[#B94040] text-xs border border-[#D6CFBF] cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {messages.map((msg, idx) => {
                const isMe = msg.senderEmail === userEmail;
                const isAi = msg.senderEmail === "AI" || msg.isAI;
                const isSeen =
                  isMe &&
                  Array.isArray(msg.readBy) &&
                  msg.readBy.some((e) => e?.toLowerCase() !== userEmail?.toLowerCase());
                return (
                <React.Fragment key={msg._id || idx}>
                  {firstUnreadIdx === idx && (
                    <div className="flex items-center gap-3 my-2">
                      <div className="flex-1 h-px bg-[#5C6B5C]/40" />
                      <span className="text-[11px] font-medium text-[#3A4A3A] bg-[#EDF2EC] px-2.5 py-0.5 rounded-full border border-[#B8C7B4]">
                        New messages
                      </span>
                      <div className="flex-1 h-px bg-[#5C6B5C]/40" />
                    </div>
                  )}
                <div
                  data-chat-msg-idx={idx}
                  className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                >
                  <div className={`px-4 py-3 break-words max-w-[80vw] md:max-w-md ${
                    isMe
                      ? "bubble-me"
                      : isAi
                        ? "bg-[#EDF2EC] text-[#1C1F1A] rounded-[14px_14px_14px_4px] border border-[#B8C7B4]"
                        : "bubble-friend"
                  } ${
                    inChatMatches[activeMatchPos] === idx ||
                    promptStepper.highlightedIdx === idx
                      ? "ring-2 ring-[#5C6B5C] ring-offset-2"
                      : ""
                  }`}>

                    {msg.forwarded && (
                      <div className="text-[10px] italic opacity-75 mb-1 flex items-center gap-1">
                        <Forward size={10} /> Forwarded{msg.forwardedFrom ? ` · ${msg.forwardedFrom}` : ""}
                      </div>
                    )}

                    {/* Sender label */}
                    <div className={`text-[0.68rem] font-medium mb-1.5 tracking-wide flex items-center gap-1 ${
                      isMe ? "justify-end text-[#FDFAF5]/60" : isAi ? "text-[#3A4A3A]" : "text-left text-[#A09B92]"
                    }`}>
                      {isAi && <Sparkles size={11} />}
                      {isMe
                        ? "You"
                        : isAi
                          ? "ChatterlyAI"
                          : selectedFriend?.isGroup
                            ? msg.senderEmail
                            : selectedFriend?.name || selectedFriend?.email || "Friend"}
                    </div>

                    {msg.replyTo?.text && (
                      <div className={`mb-2 px-2.5 py-1.5 rounded-lg border-l-2 text-xs overflow-hidden max-w-full ${
                        isMe
                          ? "bg-[#FDFAF5]/10 border-[#FDFAF5]/40 text-[#FDFAF5]/85"
                          : "bg-[#F3EDE1] border-[#5C6B5C] text-[#4A4540]"
                      }`}>
                        <p className="font-medium text-[10px] opacity-75 truncate">{msg.replyTo.senderName}</p>
                        <p className="truncate">{msg.replyTo.text}</p>
                      </div>
                    )}

                    <div className="markdown-content text-sm overflow-x-auto whitespace-pre-wrap break-words">
                      {editingIndex === idx ? (
                        <div className="space-y-2">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="w-full p-2 border border-[#D6CFBF] rounded-lg bg-[#FDFAF5] text-[#1C1F1A] text-sm focus:outline-none focus:ring-2 focus:ring-[#5C6B5C]/30"
                            rows={2}
                          />
                          <div className="flex justify-end gap-3 text-xs">
                            <button onClick={confirmEditMessage} className="text-[#5C6B5C] hover:text-[#3A4A3A] font-medium bg-transparent border-none cursor-pointer">Save</button>
                            <button onClick={() => { setEditingIndex(null); setEditingText(""); }} className="text-[#A09B92] hover:text-[#1C1F1A] font-medium bg-transparent border-none cursor-pointer">Cancel</button>
                          </div>
                        </div>
                      ) : (
                        <MarkdownRenderer
                          content={msg.text}
                          isMe={isMe}
                          onOpenPreview={(payload) => {
                            setShowStudyRoom(false);
                            setActivePreview(payload);
                          }}
                          streaming={Boolean(streamingAiMsgId && String(msg._id) === streamingAiMsgId)}
                        />
                      )}
                      {msg.poll && Array.isArray(msg.poll.options) && (
                        <div className="mt-2.5 p-2.5 rounded-xl bg-[#F3EDE1]/85 border border-[#D6CFBF] text-[#1C1F1A] space-y-1.5 min-w-[210px]">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold flex items-center gap-1.5">
                              <BarChart2 size={12} className="text-[#3A4A3A]" /> {msg.poll.question}
                            </p>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EDE7DA] text-[#5C6B5C] flex-shrink-0">
                              {msg.poll.allowMultiple ? "Multi" : "Single"}
                            </span>
                          </div>
                          {(() => {
                            const totalVotes = msg.poll.options.reduce(
                              (sum, o) => sum + (o.votes?.length || 0),
                              0
                            );
                            return msg.poll.options.map((opt) => {
                              const count = opt.votes?.length || 0;
                              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                              const voted = Array.isArray(opt.votes) && opt.votes.includes(userEmail);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleVotePoll(msg, opt.id)}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs relative overflow-hidden cursor-pointer transition ${
                                    voted
                                      ? "border-[#3A4A3A] bg-[#EDF2EC] font-medium"
                                      : "border-[#D6CFBF] bg-[#FDFAF5] hover:bg-[#EDE7DA]"
                                  }`}
                                >
                                  <span className="relative z-10 flex items-center justify-between gap-2">
                                    <span>{opt.text}</span>
                                    <span className="text-[10px] text-[#5C6B5C]">
                                      {count} ({pct}%)
                                    </span>
                                  </span>
                                </button>
                              );
                            });
                          })()}
                        </div>
                      )}
                    </div>

                    {/* Actions & Reactions */}
                    <div className={`flex gap-2 items-center mt-2 flex-wrap ${isMe ? "justify-end" : "justify-start"}`}>
                      <button
                        onClick={() =>
                          setReplyingTo({
                            messageId: msg._id,
                            senderName: isMe ? "You" : isAi ? "ChatterlyAI" : selectedFriend?.name || msg.senderEmail,
                            text: msg.text,
                          })
                        }
                        className="msg-action"
                      >
                        <Reply size={11} /> Reply
                      </button>
                      <button onClick={() => handleCopy(msg.text)} className="msg-action"><FaCopy size={11} /> Copy</button>
                      <button
                        type="button"
                        onClick={() =>
                          setForwardTarget({
                            text: msg.text,
                            senderLabel: isMe ? user?.name || userEmail : isAi ? "ChatterlyAI" : msg.senderEmail,
                          })
                        }
                        className="msg-action"
                      >
                        <Forward size={11} /> Forward
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSpeak(msg)}
                        className="msg-action"
                      >
                        {speakingMsgId === String(msg._id || msg.text) ? <VolumeX size={11} /> : <Volume2 size={11} />}
                        {speakingMsgId === String(msg._id || msg.text) ? "Stop" : "Listen"}
                      </button>
                      {!isAi && !selectedFriend?.isBlocked && msg.text && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const snippet = String(msg.text).trim().slice(0, 260);
                              setInput(`@ai Explain this clearly: "${snippet}"`);
                              inputRef.current?.focus();
                            }}
                            className="msg-action"
                            title="Ask @AI to explain this message"
                          >
                            <Sparkles size={11} /> Ask @AI
                          </button>
                          {String(msg.text).length > 25 && (
                            <button
                              type="button"
                              onClick={() => {
                                const raw = String(msg.text);
                                const codeMatch = raw.match(/```[\w]*\r?\n([\s\S]*?)```/);
                                const snippet = codeMatch?.[1]?.trim() || raw;
                                setStudyRoomPrefill({ text: snippet, seq: Date.now() });
                                setShowStudyRoom(true);
                              }}
                              className="msg-action"
                              title="Open snippet in collaborative Study Room Code Pad"
                            >
                              <Code2 size={11} /> Code Pad
                            </button>
                          )}
                        </>
                      )}
                      {msg._id && !String(msg._id).startsWith("temp-") && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(msg)}
                            className="msg-action"
                            title="Save note"
                          >
                            <Bookmark
                              size={11}
                              fill={bookmarkedIds.has(String(msg._id)) ? "currentColor" : "none"}
                            />
                            {bookmarkedIds.has(String(msg._id)) ? "Saved" : "Save"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handlePinMessage(
                                pinnedMessage?.messageId === String(msg._id)
                                  ? null
                                  : String(msg._id)
                              )
                            }
                            className="msg-action"
                            title="Pin message in chat"
                          >
                            <Pin size={11} />
                            {pinnedMessage?.messageId === String(msg._id) ? "Unpin" : "Pin"}
                          </button>
                        </>
                      )}
                      {isMe && (
                        <button onClick={() => handleEditMessage(idx)} className="msg-action"><RiEditLine size={12} /> Edit</button>
                      )}
                      {(isMe || isAi) && (
                        <button onClick={() => handleDeleteMessage(idx)} className="msg-action danger"><MdDelete size={13} /> Delete</button>
                      )}
                      {msg._id && (
                        <div className="relative inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setReactPickerId((prev) => (prev === msg._id ? null : msg._id))}
                            className="msg-action"
                          >
                            + React
                          </button>
                          {reactPickerId === msg._id && (
                            <div className="flex items-center gap-1 bg-[#FDFAF5] border border-[#D6CFBF] rounded-full px-2 py-0.5 shadow-md">
                              {REACTION_EMOJIS.map((em) => (
                                <button
                                  key={em}
                                  type="button"
                                  onClick={() => handleReactMessage(msg, em)}
                                  className="text-xs bg-transparent border-none cursor-pointer hover:scale-125 transition-transform"
                                >
                                  {em}
                                </button>
                              ))}
                            </div>
                          )}
                          {Array.isArray(msg.reactions) &&
                            msg.reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => handleReactMessage(msg, r.emoji)}
                                className={`text-[11px] px-1.5 py-0.5 rounded-full border cursor-pointer ${
                                  r.users?.includes(userEmail)
                                    ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                                    : "bg-[#F3EDE1] text-[#1C1F1A] border-[#D6CFBF]"
                                }`}
                              >
                                {r.emoji} {r.users?.length || 0}
                              </button>
                            ))}
                        </div>
                      )}
                      {isMe && msg.failed ? (
                        <button
                          type="button"
                          onClick={() => handleRetryMessage(msg)}
                          className="inline-flex items-center gap-1 text-[10px] ml-1 px-2 py-0.5 rounded bg-[#FCEAEA] text-[#B94040] border border-[#F5CACA] cursor-pointer"
                        >
                          Failed · Retry
                        </button>
                      ) : isMe ? (
                        <span
                          className={`inline-flex items-center gap-0.5 text-[10px] ml-1 ${
                            isSeen ? "text-[#D4EDAC]" : "text-[#FDFAF5]/50"
                          }`}
                          title={isSeen ? "Seen" : "Sent"}
                        >
                          {isSeen ? <CheckCheck size={12} /> : <Check size={11} />}
                          {isSeen ? "Seen" : "Sent"}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                </React.Fragment>
                );
              })}

              {(loading || isAiThinking) && (
                <div className="flex items-center justify-center gap-3">
                  <p className="text-center text-xs text-[#7A7568]">
                    {isAiThinking ? "ChatterlyAI is thinking…" : "Sending…"}
                  </p>
                  {isAiThinking && (
                    <button
                      type="button"
                      onClick={stopAiGeneration}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FCEAEA] text-[#B94040] border border-[#F5CACA] text-xs cursor-pointer"
                    >
                      <Square size={10} fill="currentColor" /> Stop generating
                    </button>
                  )}
                </div>
              )}
              {typingUsers.length > 0 && (
                <p className="text-xs text-[#5C6B5C] italic px-2">
                  {selectedFriend?.name || typingUsers[0]} is typing…
                </p>
              )}
              {error && <div className="text-sm text-[#B94040] px-2">{error}</div>}
              <div ref={messagesEndRef} />
            </div>

            {chatboxId && (showJumpToBottom || promptStepper.promptCount > 0) && (
              <div className="absolute bottom-4 right-5 z-30 flex flex-col items-end gap-2">
                {showJumpToBottom && (
                  <button
                    type="button"
                    onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#3A4A3A] text-[#FDFAF5] text-xs shadow-lg border-none cursor-pointer hover:bg-[#1C1F1A] transition"
                  >
                    <ChevronDown size={14} /> Latest
                  </button>
                )}
                <PromptStepper
                  promptCount={promptStepper.promptCount}
                  activePosition={promptStepper.activePosition}
                  atFirst={promptStepper.atFirst}
                  atLast={promptStepper.atLast}
                  loadingOlder={loadingOlderMessages}
                  onPrev={promptStepper.stepPrev}
                  onNext={promptStepper.stepNext}
                />
              </div>
            )}
          </div>

            {/* ─── INPUT BAR ─── */}
            <div className="flex-shrink-0 bg-[#F3EDE1]/95 backdrop-blur-lg border-t border-[#D6CFBF] px-4 md:px-6 py-2.5 z-20">
              <div className="max-w-4xl mx-auto">
                {selectedFriend?.isBlocked ? (
                  <div className="rounded-2xl border border-[#D6CFBF] bg-[#FDFAF5] px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2 text-[#7A7568]">
                      <Ban size={15} className="text-[#B94040] flex-shrink-0" />
                      <span>
                        {selectedFriend.blockedByMe
                          ? `You blocked ${selectedFriend.name || selectedFriend.email}. Unblock to resume sending messages.`
                          : "You cannot send messages to this conversation."}
                      </span>
                    </div>
                    {selectedFriend.blockedByMe && (
                      <button
                        type="button"
                        onClick={() => handleUnfriendOrBlock(selectedFriend, "unblock")}
                        className="px-3.5 py-1.5 rounded-lg bg-[#3A4A3A] hover:bg-[#1C1F1A] text-[#FDFAF5] text-xs font-medium border-none cursor-pointer transition-colors flex-shrink-0"
                      >
                        Unblock
                      </button>
                    )}
                  </div>
                ) : (
                <>
                {replyingTo && (
                  <div className="mb-2 px-3 py-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] flex items-center justify-between gap-2 text-xs overflow-hidden">
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <p className="font-medium text-[#3A4A3A] truncate">Replying to {replyingTo.senderName}</p>
                      <p className="text-[#7A7568] truncate">{replyingTo.text}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="flex-shrink-0 text-[#A09B92] hover:text-[#1C1F1A] bg-transparent border-none cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}
                {mentionSuggestions.length > 0 && (
                  <div className="mb-2 p-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] flex flex-wrap gap-1.5 shadow-sm">
                    {mentionSuggestions.map((item) => (
                      <button
                        key={item.insert + item.sub}
                        type="button"
                        onClick={() => {
                          setInput((prev) =>
                            prev.replace(/(?:^|\s)@([^\s]*)$/, (m) =>
                              (m.startsWith(" ") ? " " : "") + item.insert
                            )
                          );
                          inputRef.current?.focus();
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#F3EDE1] hover:bg-[#EDE7DA] border border-[#E8E2D6] text-xs text-[#1C1F1A] cursor-pointer flex items-center gap-1.5"
                      >
                        <span className="font-medium text-[#3A4A3A]">@{item.label}</span>
                        <span className="text-[10px] text-[#7A7568]">{item.sub}</span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="rounded-2xl border border-[#D6CFBF] bg-[#FDFAF5] shadow-[0_2px_14px_rgba(28,31,26,0.06)] focus-within:border-[#5C6B5C] focus-within:shadow-[0_0_0_3px_rgba(92,107,92,0.12)] transition-all">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      notifyTyping(Boolean(e.target.value.trim()));
                    }}
                    onInput={(e) => {
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                        if (inputRef.current) inputRef.current.style.height = "auto";
                      }
                    }}
                    placeholder="Type a message… or @ai to ask ChatterlyAI"
                    rows={1}
                    className="w-full resize-none bg-transparent border-0 outline-none px-4 pt-3 pb-1.5 text-[0.9rem] text-[#1C1F1A] placeholder:text-[#A09B92] min-h-[44px] max-h-[180px] leading-relaxed"
                  />

                  <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setInput((prev) => (prev.startsWith("@ai ") ? prev : `@ai ${prev}`));
                          inputRef.current?.focus();
                        }}
                        title="Ask @AI in this chat"
                        className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-[#E8E2D6] bg-[#F3EDE1]/70 hover:bg-[#EDE7DA] text-[#3A4A3A] text-[11px] font-medium cursor-pointer transition-colors"
                      >
                        <Sparkles size={12} /> @AI
                      </button>
                      {chatboxId && (
                        <button
                          type="button"
                          onClick={() => setShowPollModal(true)}
                          title="Create a poll"
                          className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl border border-[#E8E2D6] bg-[#F3EDE1]/70 hover:bg-[#EDE7DA] text-[#3A4A3A] text-[11px] font-medium cursor-pointer transition-colors"
                        >
                          <BarChart2 size={12} />
                          <span className="hidden sm:inline">Poll</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={toggleListening}
                        title={listening ? "Stop voice input" : "Voice input"}
                        className={`w-8 h-8 rounded-full flex items-center justify-center border-none cursor-pointer transition-colors ${
                          listening
                            ? "bg-[#B94040] text-[#FDFAF5]"
                            : "bg-[#F3EDE1] text-[#7A7568] hover:bg-[#EDE7DA]"
                        }`}
                      >
                        {listening ? <MicOff size={15} /> : <Mic size={15} />}
                      </button>

                      <button
                        type="button"
                        onClick={sendMessage}
                        disabled={!input.trim()}
                        title="Send message"
                        className="w-8 h-8 rounded-full bg-[#3A4A3A] hover:bg-[#1C1F1A] text-[#FDFAF5] border-none cursor-pointer flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Send size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Listening modal */}
                {listening && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] text-center">
                    <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl px-6 py-8 w-[90%] max-w-sm relative flex flex-col items-center gap-4">
                      <button onClick={toggleListening} className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer text-[#7A7568]">
                        <X size={14} />
                      </button>
                      <div className="relative mt-2">
                        <div className="absolute h-14 w-14 bg-[#5C6B5C]/30 rounded-full animate-ping" />
                        <div className="h-14 w-14 bg-[#3A4A3A] rounded-full flex items-center justify-center relative z-10">
                          <Mic size={22} className="text-[#FDFAF5]" />
                        </div>
                      </div>
                      <p className="text-sm text-[#7A7568]">Listening…</p>
                      {liveTranscript && (
                        <p className="text-sm text-[#4A4540] bg-[#F3EDE1] rounded-lg px-4 py-2 w-full text-center">{liveTranscript}</p>
                      )}
                      <button onClick={toggleListening} className="mt-2 bg-[#B94040] text-white px-5 py-2 rounded-lg text-sm hover:bg-[#9A3333] transition cursor-pointer border-none">
                        Stop &amp; continue
                      </button>
                    </div>
                  </div>
                )}
                </>
                )}
              </div>
            </div>
          </div>
          {activePreview && (
            <ProgramPreviewPanel
              preview={activePreview}
              desktopWidth={isStudyRoomDesktop ? studyRoomWidth : null}
              isResizing={isResizingStudyRoom}
              onResizeStart={handleStudyRoomResizeStart}
              onResetWidth={handleResetStudyRoomWidth}
              onClose={() => setActivePreview(null)}
            />
          )}
          {chatboxId && !activePreview && (
            <StudyRoomPanel
              open={showStudyRoom}
              chatboxId={chatboxId}
              socketRef={socket}
              desktopWidth={isStudyRoomDesktop ? studyRoomWidth : null}
              isResizing={isResizingStudyRoom}
              onResizeStart={handleStudyRoomResizeStart}
              onResetWidth={handleResetStudyRoomWidth}
              onClose={() => setShowStudyRoom(false)}
              prefillCode={studyRoomPrefill}
              onAskAiWithContext={(contextPrompt) => {
                requestAiMention({ prompt: contextPrompt });
              }}
            />
          )}
        </main>
        {!chatboxId && <MobileBottomNav active="chat" />}
      </div>

      <DeleteChatModal
        open={showDeleteConfirm}
        modalRef={deleteModalRef}
        targetName={chatToDelete?.name || chatToDelete?.email}
        onCancel={() => {
          setShowDeleteConfirm(false);
          setChatToDelete(null);
        }}
        onConfirm={async () => {
          if (chatToDelete) await handleDeleteChatName(chatToDelete);
          setShowDeleteConfirm(false);
          setChatToDelete(null);
        }}
      />

      <AddFriendModal
        open={isAddFriendModalOpen}
        newFriendName={newFriendName}
        setNewFriendName={setNewFriendName}
        newFriendInput={newFriendInput}
        setNewFriendInput={setNewFriendInput}
        onClose={() => setIsAddFriendModalOpen(false)}
        onSubmit={handleAddFriendSubmit}
      />

      <AddMemberModal
        open={isAddMemberModalOpen}
        memberEmail={newMemberEmail}
        setMemberEmail={setNewMemberEmail}
        groupName={newGroupName}
        setGroupName={setNewGroupName}
        isGroup={Boolean(selectedFriend?.isGroup)}
        busy={isAddingMember}
        onClose={() => {
          setIsAddMemberModalOpen(false);
          setNewMemberEmail("");
          setNewGroupName("");
        }}
        onSubmit={handleAddMemberSubmit}
      />

      <GroupMembersDrawer
        open={showGroupDrawer}
        chatboxId={chatboxId}
        userEmail={userEmail}
        onlineMap={onlineMap}
        onClose={() => setShowGroupDrawer(false)}
        onOpenAddMember={() => setIsAddMemberModalOpen(true)}
        onGroupUpdated={(patch) => {
          setSelectedFriend((prev) => (prev ? { ...prev, ...patch } : prev));
          refreshFriendsList(userEmail);
        }}
        onLeftChat={(leftId) => {
          setFriends((prev) => prev.filter((f) => f.chatbox_id !== leftId));
          setSelectedFriend(null);
          setChatboxId(null);
          setMessages([]);
        }}
      />

      <ForwardMessageModal
        open={Boolean(forwardTarget)}
        messageText={forwardTarget?.text || ""}
        senderLabel={forwardTarget?.senderLabel}
        onClose={() => setForwardTarget(null)}
        onForwarded={(msg) => {
          if (msg && String(msg.chatboxId) === String(chatboxId)) {
            setMessages((prev) => [...prev, msg]);
          }
          socket.current?.emit("send-message", msg);
        }}
      />

      <CreatePollModal
        open={showPollModal}
        busy={isCreatingPoll}
        onClose={() => setShowPollModal(false)}
        onSubmit={handleCreatePoll}
      />

      <GlobalSearchModal />
    </div>
  );
}
