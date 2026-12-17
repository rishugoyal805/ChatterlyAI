"use client";
import FallbackLayout from "./FallbackLayout";

import { useState, useEffect, useRef, useCallback } from "react";

import {
  Lightbulb,
  Menu,
  X,
  User,
  LogOut,
  Send,
  LayoutDashboard,
  MessageCircleMore,
  MessageSquareDiff,
  Share,
  Lock,
  EllipsisVertical,
  Edit,
  Trash2,
  Pin,
  Mail,
  Download,
  Globe,
  Reply,
  Sparkles,
  Search,
  Bookmark,
  Forward,
  GraduationCap,
  ChevronDown,
  Square,
  GitBranch,
  RefreshCw,
  Archive,
  ArchiveRestore,
  Plus,
  Paperclip,
  FileText,
  Swords,
  Award,
  PanelLeftClose,
  PanelLeftOpen,
  FolderOpen,
  SlidersHorizontal,
  Bot,
  Check,
  Brain,
  Share2,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import InChatSearchBar from "@/components/InChatSearchBar";
import ShareChatModal from "@/components/ask-doubt/ShareChatModal";
import StudyToolsModal from "@/components/ask-doubt/StudyToolsModal";
import ForwardMessageModal from "@/components/ForwardMessageModal";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import ProgramPreviewPanel from "@/components/ProgramPreviewPanel";
import PromptStepper from "@/components/PromptStepper";
import ThemeToggle from "@/components/ThemeToggle";
import { extractStudyFilePages } from "@/lib/pdf-client";
import { RiUnpinLine } from "react-icons/ri";
import { TiPinOutline } from "react-icons/ti";
import { Mic, MicOff } from "lucide-react";
import { MdDelete } from "react-icons/md";
import { RiEditLine } from "react-icons/ri";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, Suspense } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaCopy,
  FaWhatsapp,
  FaEnvelope,
  FaVolumeUp,
  FaPause,
  FaPlay,
  FaStop,
} from "react-icons/fa";
import { getSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import React from "react";
import { createAuthenticatedSocket } from "@/lib/socket-client";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { useSidebarLayout } from "@/hooks/useSidebarLayout";
import { useResizablePane } from "@/hooks/useResizablePane";
import { usePromptStepper } from "@/hooks/usePromptStepper";
import {
  STUDY_ROOM_DEFAULT_WIDTH,
  getStudyRoomWidthBounds,
} from "@/lib/pane-limits";
import ResizeHandle from "@/components/ResizeHandle";
import SidebarProductivityFooter from "@/components/SidebarProductivityFooter";
import { performLogout } from "@/lib/client-logout";
import {
  cachedFetchJson,
  getCachedUserIdentity,
  invalidateClientCache,
  setCachedUserIdentity,
  setUiHintCookie,
} from "@/lib/client-cache";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";
import {
  buildConversationHistory,
  buildUserContextPayload,
} from "@/lib/ai-context";
import { createSmoothTextRevealer } from "@/lib/smooth-stream";

export default function AskDoubtClient() {
  const searchParams = useSearchParams();
  const convoId = searchParams.get("convoId") || "Temporary Chat";
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const sidebarRef = useRef(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [user_ai_chats, setUser_ai_chats] = useState([]);
  const [chatToDelete, setChatToDelete] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState({ show: false, id: null });
  const [user, setUser] = useState({ name: "", image: "" });
  const [editingChatId, setEditingChatId] = useState(null);
  const [newChatName, setNewChatName] = useState("");

  const [fullscreenImage, setFullscreenImage] = useState(null);

  const [showShare, setShowShare] = useState(false);
  const [shared, setShared] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingText, setEditingText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const socket = useRef(null);
  const [selectedConvoId, setSelectedConvoId] = useState(null);
  const [aiMode, setAiMode] = useState("general");
  const [replyingTo, setReplyingTo] = useState(null);
  const [reactPickerId, setReactPickerId] = useState(null);
  const [isTogglingPublic, setIsTogglingPublic] = useState(false);
  const [showStudyTools, setShowStudyTools] = useState(false);
  const [forwardTarget, setForwardTarget] = useState(null);
  const [bookmarkedIds, setBookmarkedIds] = useState(new Set());
  const [recentNotes, setRecentNotes] = useState([]);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const [customModes, setCustomModes] = useState([]);
  const [showNewModeModal, setShowNewModeModal] = useState(false);
  const [newModeLabel, setNewModeLabel] = useState("");
  const [newModePrefix, setNewModePrefix] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [crewMode, setCrewMode] = useState("normal"); // "normal" | "debate" | "interview"
  const [scoringInterview, setScoringInterview] = useState(false);
  const [studyDocs, setStudyDocs] = useState([]);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [citationPreview, setCitationPreview] = useState(null);
  const [showInChatSearch, setShowInChatSearch] = useState(false);
  const [inChatQuery, setInChatQuery] = useState("");
  const [activeMatchPos, setActiveMatchPos] = useState(0);
  const inChatSearchInputRef = useRef(null);
  const studyDocInputRef = useRef(null);
  const aiAbortRef = useRef(null);
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [sidebarFilter, setSidebarFilter] = useState("all"); // "all" | "pinned" | "tagged"
  const [showVault, setShowVault] = useState(false);
  const [vaultDocs, setVaultDocs] = useState([]);
  const [loadingVault, setLoadingVault] = useState(false);
  const [reusingDocId, setReusingDocId] = useState(null);
  const [openComposerMenu, setOpenComposerMenu] = useState(null); // null | "mode" | "coach"
  const composerMenuRef = useRef(null);
  const [showHeaderExportMenu, setShowHeaderExportMenu] = useState(false);
  const headerExportMenuRef = useRef(null);
  const [savedFlashcardIds, setSavedFlashcardIds] = useState(new Set());
  const [streamingMsgId, setStreamingMsgId] = useState(null);
  const [activePreview, setActivePreview] = useState(null);
  const skipNextConvoFetchRef = useRef(null);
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
    width: previewPaneWidth,
    isDesktop: isPreviewDesktop,
    isDragging: isResizingPreview,
    handleResizeStart: handlePreviewResizeStart,
    handleResetWidth: handleResetPreviewWidth,
  } = useResizablePane({
    storageKey: "chatterly_preview_pane_width",
    defaultWidth: Math.max(STUDY_ROOM_DEFAULT_WIDTH, 480),
    minBreakpoint: 768,
    direction: "right",
    getBounds: (vw) => getStudyRoomWidthBounds(vw, sidebarWidth),
    deps: [sidebarWidth],
  });

  useEffect(() => {
    if (!openComposerMenu && !showHeaderExportMenu) return;
    const onOutside = (e) => {
      if (composerMenuRef.current && !composerMenuRef.current.contains(e.target)) {
        setOpenComposerMenu(null);
      }
      if (headerExportMenuRef.current && !headerExportMenuRef.current.contains(e.target)) {
        setShowHeaderExportMenu(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [openComposerMenu, showHeaderExportMenu]);

  const AI_MODES = [
    { id: "general", label: "General", prefix: "" },
    { id: "code", label: "Code Expert", prefix: "[Act as a senior software engineer. Provide clean, well-structured code and concise technical reasoning.]\n" },
    { id: "tutor", label: "Study Tutor", prefix: "[Act as a patient tutor. Explain step-by-step with clear examples.]\n" },
    { id: "summary", label: "Summarizer", prefix: "[Respond with a concise bullet-point summary highlighting key takeaways.]\n" },
  ];

  const STARTER_PROMPTS = [
    { title: "Explain step-by-step", mode: "tutor", text: "Explain how WebSockets work step by step with a simple analogy." },
    { title: "DSA dry run", mode: "code", text: "Walk through Kadane's algorithm with a dry run on [-2, 1, -3, 4, -1, 2, 1, -5, 4]." },
    { title: "Exam revision sheet", mode: "summary", text: "Create a crisp exam cheat-sheet comparing SQL vs MongoDB with pros, cons, and use cases." },
    { title: "Generate diagram / visual", mode: "general", text: "/img A calm sunlit botanical studio desk with a notebook and coffee" },
  ];

  const REACTION_EMOJIS = ["👍", "❤️", "😂", "🔥", "🎉"];

  const allAiModes = [...AI_MODES, ...customModes];

  const formatPromptWithMode = (rawText) => {
    const mode = allAiModes.find((m) => m.id === aiMode);
    return mode?.prefix ? `${mode.prefix}${rawText}` : rawText;
  };
  //text message by speaking user
  const { listening, liveTranscript, toggleListening } = useVoiceInput(
    (finalText) => setInput((prev) => prev + " " + finalText)
  );
  const [hasOlderMessages, setHasOlderMessages] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [isWakingServer, setIsWakingServer] = useState(false);
  const [failedSendInfo, setFailedSendInfo] = useState(null);
  const messagesContainerRef = useRef(null);
  const suppressAutoScrollRef = useRef(false);
  const messagesEndRef = useRef(null);
  const prevScrollMetaRef = useRef({ convoId: null, count: 0 });
  const inputRef = useRef(null);
  const reNameRef = useRef(null);
  const router = useRouter();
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
  const sendToGmail = (text, recipientEmail) => {
    const subject = encodeURIComponent("ChatterlyAI");
    const body = encodeURIComponent(text);
    const to = encodeURIComponent(recipientEmail || "");
    const gmailUrl = `https://mail.google.com/mail/u/0/?fs=1&to=${to}&su=${subject}&body=${body}&tf=cm`;
    window.open(gmailUrl, "_blank");
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (reNameRef.current && !reNameRef.current.contains(event.target)) {
        setEditingChatId(null); // cancel editing
        setNewChatName(""); // optional: reset input value
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [reNameRef]);
  //listening ai message
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const utteranceRef = useRef(null);

  const menuRef = useRef(null);

  useEffect(() => {
    if (!userEmail) return;
    socket.current = createAuthenticatedSocket("ai");

    const handleConnect = () => {
      socket.current?.emit("join-user", userEmail);
      if (convoId && convoId !== "Temporary Chat") {
        socket.current?.emit("join-chat", convoId);
      }
    };

    socket.current.on("connect", handleConnect);
    if (socket.current.connected) {
      handleConnect();
    }

    // When a chat is shared with you
    socket.current.on("chat-shared-update", ({ chatbox }) => {
      setUser_ai_chats((prev) => {
        const exists = prev.some((chat) => chat._id === chatbox._id);
        if (exists) return prev;
        return [...prev, chatbox];
      });
    });

    socket.current.on("chat-renamed", ({ chatId, convoId: renamedConvoId, newName: updatedName }) => {
      if (!updatedName) return;
      setUser_ai_chats((prev) =>
        prev.map((c) =>
          (chatId && String(c._id) === String(chatId)) ||
          (renamedConvoId && c.convoId === renamedConvoId)
            ? { ...c, name: updatedName }
            : c
        )
      );
    });

    socket.current.on("message-edited", ({ messageId, newText }) => {
      if (!messageId) return;
      setMessages((prev) => {
        const idx = prev.findIndex((m) => String(m.id) === String(messageId));
        if (idx === -1) return prev;
        return [
          ...prev.slice(0, idx),
          { ...prev[idx], text: newText },
        ];
      });
    });

    socket.current.on("message-reacted", ({ messageId, reactions }) => {
      if (!messageId) return;
      setMessages((prev) =>
        prev.map((m) =>
          String(m.id) === String(messageId)
            ? { ...m, reactions: Array.isArray(reactions) ? reactions : m.reactions }
            : m
        )
      );
    });

    socket.current.on(
      "receive-message",
      ({ id, _id, messageId, senderEmail, text, isImg, imageUrl }) => {
        if (!text?.trim()) return;
        const resolvedId = messageId || id || _id || null;

        setMessages((prev) => {
          if (
            resolvedId &&
            prev.some((m) => m.id && String(m.id) === String(resolvedId))
          ) {
            return prev;
          }
          return [
            ...prev,
            {
              ...(resolvedId ? { id: String(resolvedId) } : {}),
              role: senderEmail === "AI" ? "bot" : "user",
              senderName: senderEmail === "AI" ? "ChatterlyAI" : senderEmail,
              text,
              isImg: !!isImg,
              imageUrl: isImg ? imageUrl : null,
            },
          ];
        });
      }
    );

    socket.current.on("message-deleted", ({ messageId }) => {
      if (!messageId) return;
      setMessages((prev) => {
        const idx = prev.findIndex((m) => String(m.id) === String(messageId));
        if (idx === -1) return prev;
        const toRemove = new Set([String(messageId)]);
        if (prev[idx]?.role === "user" && prev[idx + 1]?.id) {
          toRemove.add(String(prev[idx + 1].id));
        }
        return prev.filter((m) => !toRemove.has(String(m.id)));
      });
    });

    return () => {
      socket.current.off("connect", handleConnect);
      socket.current.off("chat-shared-update");
      socket.current.off("chat-renamed");
      socket.current.off("message-edited");
      socket.current.off("message-reacted");
      socket.current.off("receive-message");
      socket.current.off("message-deleted");
      socket.current.disconnect();
    };
  }, [userEmail, convoId]);

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key !== "Escape") return;
      setEditingIndex(null);
      setEditingText("");
      setReplyingTo(null);
      setShowShare(false);
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpenId(null);
      }
    }

    if (menuOpenId) {
      document.addEventListener("mousedown", handleClickOutside);
    } else {
      document.removeEventListener("mousedown", handleClickOutside);
    }

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpenId]);

  useEffect(() => {
    setUiHintCookie({ lastRoute: "/ask-doubt" });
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
        setCachedUserIdentity({
          email: session.user.email,
          ...nextUser,
        });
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

  const applyAiChatsPayload = (data) => {
    const chats = (data?.chats || []).map((chat) => ({
      ...chat,
      ownersCount: chat.ownersCount ?? 0,
    }));
    if (chats.length === 0) {
      handleNewChat();
      return;
    }
    setUser_ai_chats(chats);
    if ((!convoId || convoId === "Temporary Chat") && chats.length > 0) {
      router.replace(`/ask-doubt?convoId=${chats[0].convoId}`);
      return;
    }
    if (convoId) {
      setSelectedConvoId(convoId);
    }
  };

  //fetchUserChats the chats for the user (SWR cached across navigation)
  const fetchUserChats = async (force = false) => {
    try {
      const { data } = await cachedFetchJson("ai_chats", "/api/fetch-ai-chats", {
        force,
        onRevalidated: applyAiChatsPayload,
      });
      applyAiChatsPayload(data);
    } catch (err) {
      console.error("Fetch failed:", err);
    }
  };

  useEffect(() => {
    const applyBookmarks = (data) => {
      if (Array.isArray(data?.bookmarks)) {
        setBookmarkedIds(
          new Set(
            data.bookmarks
              .filter((b) => b.source === "ai")
              .map((b) => String(b.messageId))
          )
        );
        setRecentNotes(
          data.bookmarks
            .map((b) => (typeof b.text === "string" ? b.text.trim() : ""))
            .filter(Boolean)
            .slice(0, 3)
        );
      }
    };

    cachedFetchJson("bookmarks", "/api/bookmarks", { onRevalidated: applyBookmarks })
      .then(({ data }) => applyBookmarks(data))
      .catch(() => {});

    cachedFetchJson("ai_modes", "/api/ai-modes", {
      onRevalidated: (data) => {
        if (Array.isArray(data?.modes)) setCustomModes(data.modes);
      },
    })
      .then(({ data }) => {
        if (Array.isArray(data?.modes)) setCustomModes(data.modes);
      })
      .catch(() => {});
  }, []);

  const handleCreateCustomMode = async () => {
    if (!newModeLabel.trim() || !newModePrefix.trim()) {
      toast.error("Please enter both a mode name and instruction.");
      return;
    }
    try {
      const res = await fetch("/api/ai-modes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: newModeLabel.trim(),
          prefix: newModePrefix.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not create custom mode.");
        return;
      }
      setCustomModes((prev) => [...prev, data.mode]);
      invalidateClientCache("ai_modes");
      setAiMode(data.mode.id);
      setNewModeLabel("");
      setNewModePrefix("");
      setShowNewModeModal(false);
      toast.success(`Created mode "${data.mode.label}"`);
    } catch {
      toast.error("Failed to create custom mode.");
    }
  };

  const handleDeleteCustomMode = async (modeId) => {
    try {
      const res = await fetch(`/api/ai-modes?id=${encodeURIComponent(modeId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setCustomModes((prev) => prev.filter((m) => m.id !== modeId));
        invalidateClientCache("ai_modes");
        if (aiMode === modeId) setAiMode("general");
        toast.success("Custom mode deleted.");
      }
    } catch {
      toast.error("Failed to delete custom mode.");
    }
  };

  const handleForkConversation = async (messageId) => {
    if (!convoId || convoId === "Temporary Chat") return;
    try {
      const res = await fetch("/api/fork-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, upToMessageId: messageId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.message || "Could not branch conversation.");
        return;
      }
      setUser_ai_chats((prev) => [data.chat, ...prev]);
      invalidateClientCache(["ai_chats", "analytics"]);
      toast.success("Branched into a new chat!");
      router.push(`/ask-doubt?convoId=${data.convoId}`);
    } catch {
      toast.error("Failed to branch conversation.");
    }
  };

  const handleToggleArchiveChat = async (chat) => {
    const nextArchived = !chat.archived;
    try {
      const res = await fetch("/api/chats/archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "ai",
          id: String(chat._id),
          archive: nextArchived,
        }),
      });
      if (res.ok) {
        setUser_ai_chats((prev) =>
          prev.map((c) =>
            c._id === chat._id ? { ...c, archived: nextArchived } : c
          )
        );
        invalidateClientCache(["ai_chats", "analytics"]);
        setMenuOpenId(null);
        toast.success(nextArchived ? "Chat archived." : "Chat unarchived.");
      }
    } catch {
      toast.error("Could not update archive status.");
    }
  };

  const stopAiGeneration = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    setStreamingMsgId(null);
    setIsWakingServer(false);
    setLoading(false);
    toast.info("Stopped generating response.");
  };

  const fetchAiResponseWithStreaming = async (
    promptText,
    tempAiId,
    historyMessages = messages,
    targetConvoId = convoId
  ) => {
    const controller = new AbortController();
    aiAbortRef.current = controller;

    const activeChat = user_ai_chats.find((c) => c.convoId === targetConvoId);
    const activeMode = allAiModes.find((m) => m.id === aiMode);
    const history = buildConversationHistory(historyMessages, {
      currentPrompt: promptText,
    });
    const user_context = buildUserContextPayload({
      name: user?.name || userEmail,
      preferredMode: activeMode?.label || "General",
      chatTitle:
        activeChat?.name ||
        (targetConvoId === "Temporary Chat" ? "Temporary Chat" : ""),
      tags: Array.isArray(activeChat?.tags) ? activeChat.tags : [],
      recentNotes,
    });

    const wakeTimer = setTimeout(() => setIsWakingServer(true), 3000);
    let res;
    try {
      res = await fetch("/api/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          convoId: targetConvoId || "Temporary Chat",
          promptText,
          message: formatPromptWithMode(promptText),
          crewMode,
          history,
          user_context,
        }),
      });
    } finally {
      clearTimeout(wakeTimer);
      setIsWakingServer(false);
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      throw new Error(errBody?.error || `AI backend returned ${res.status}`);
    }

    setStreamingMsgId(tempAiId);
    const revealer = createSmoothTextRevealer({
      signal: controller.signal,
      onUpdate: (partialText) => {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === tempAiId);
          if (!exists) {
            return [...prev, { id: tempAiId, role: "bot", text: partialText, isImg: false }];
          }
          return prev.map((m) =>
            m.id === tempAiId ? { ...m, text: partialText } : m
          );
        });
      },
    });

    try {
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";
        let sseBuffer = "";
        setMessages((prev) => [
          ...prev,
          { id: tempAiId, role: "bot", text: "", isImg: false },
        ]);
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() ?? "";
          for (const line of lines) {
            if (line.startsWith("data:")) {
              const payload = line.slice(5).trim();
              if (payload && payload !== "[DONE]") {
                let piece = payload;
                try {
                  const parsed = JSON.parse(payload);
                  if (typeof parsed === "string") {
                    piece = parsed;
                  } else if (parsed && typeof parsed === "object") {
                    piece =
                      parsed.token ??
                      parsed.chunk ??
                      parsed.delta ??
                      parsed.text ??
                      parsed.response ??
                      "";
                  }
                } catch {
                  // Plain text SSE chunk
                }
                if (piece) {
                  accumulated += piece;
                  revealer.pushTarget(accumulated);
                }
              }
            }
          }
        }
        await revealer.finish();
        return accumulated || "Unexpected response format.";
      }

      const data = await res.json();
      const fullText = data?.response || "Unexpected response format.";
      setMessages((prev) => [
        ...prev,
        { id: tempAiId, role: "bot", text: "", isImg: false },
      ]);
      revealer.pushTarget(fullText);
      await revealer.finish();
      return fullText;
    } finally {
      revealer.cancel();
      setStreamingMsgId((prev) => (prev === tempAiId ? null : prev));
    }
  };

  const handleToggleBookmark = async (msg) => {
    if (!msg?.id || String(msg.id).startsWith("temp-") || convoId === "Temporary Chat") {
      return;
    }
    const activeChatTitle =
      user_ai_chats.find((c) => c.convoId === convoId)?.name || "AI Doubt Chat";
    const msgIdStr = String(msg.id);
    try {
      const res = await fetch("/api/bookmarks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "ai",
          messageId: msgIdStr,
          contextId: convoId,
          title: activeChatTitle,
          senderLabel: msg.role === "user" ? "You" : "ChatterlyAI",
          text: msg.text,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setBookmarkedIds((prev) => {
          const next = new Set(prev);
          if (data.bookmarked) next.add(msgIdStr);
          else next.delete(msgIdStr);
          return next;
        });
        if (msg.text) {
          const noteText = msg.text.trim();
          setRecentNotes((prev) =>
            data.bookmarked
              ? [noteText, ...prev.filter((t) => t !== noteText)].slice(0, 3)
              : prev.filter((t) => t !== noteText)
          );
        }
        invalidateClientCache("bookmarks");
        toast.success(data.bookmarked ? "Saved to Notes!" : "Removed from Saved Notes.");
      }
    } catch {
      toast.error("Failed to save note.");
    }
  };

  const handleSaveQuickFlashcard = async (msg, msgIdx) => {
    if (!msg?.text) return;
    const msgKey = String(msg.id || msgIdx);
    if (savedFlashcardIds.has(msgKey)) {
      toast.info("Already added to your Flashcards Deck.");
      return;
    }

    let questionFront = "";
    for (let i = msgIdx - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === "user" && messages[i]?.text) {
        questionFront = String(messages[i].text).trim();
        break;
      }
    }
    const activeTitle =
      user_ai_chats.find((c) => c.convoId === convoId)?.name || "Quick Study Cards";
    if (!questionFront) {
      questionFront = `Key concept from ${activeTitle}`;
    }

    try {
      const res = await fetch("/api/study-deck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deckName: activeTitle,
          convoId: convoId !== "Temporary Chat" ? convoId : null,
          cards: [
            {
              front: questionFront.slice(0, 400),
              back: String(msg.text).trim().slice(0, 800),
            },
          ],
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSavedFlashcardIds((prev) => new Set(prev).add(msgKey));
        invalidateClientCache("study_deck");
        try {
          sessionStorage.removeItem("chatterly_deck_due_cache");
          window.dispatchEvent(new CustomEvent("chatterly-deck-updated"));
        } catch {}
        toast.success(
          data.added > 0
            ? "Added to SM-2 Flashcards Deck!"
            : "This flashcard is already in your deck."
        );
      } else {
        toast.error(data.message || "Could not save flashcard.");
      }
    } catch {
      toast.error("Failed to save flashcard.");
    }
  };

  const ensureSavedConvoId = async ({ preserveMessages = true } = {}) => {
    if (convoId && convoId !== "Temporary Chat") return convoId;
    const res = await fetch("/api/create-new-chat", { method: "POST" });
    const data = await res.json();
    if (!res.ok || !data?.convoId) {
      throw new Error(data?.message || "Could not create saved chat.");
    }
    if (preserveMessages) {
      skipNextConvoFetchRef.current = data.convoId;
    }
    setUser_ai_chats((prevChats) => {
      if (prevChats.some((c) => c.convoId === data.convoId)) return prevChats;
      const pinned = prevChats.filter((chat) => chat.priority === "high");
      const normal = prevChats.filter((chat) => chat.priority !== "high");
      return [...pinned, data, ...normal];
    });
    setSelectedConvoId(data.convoId);
    socket.current?.emit("join-chat", data.convoId);
    router.replace(`/ask-doubt?convoId=${data.convoId}`);
    return data.convoId;
  };

  useEffect(() => {
    fetchUserChats();
  }, []);

  useEffect(() => {
    if (convoId) {
      setSelectedConvoId(convoId); // 🔥 highlight correct chat
    }
  }, [convoId, setSelectedConvoId]);

  const handleSubmit = async () => {
    const text = input.trim();
    if (!text) return;

    const isImgRequest = /^(\/img\b|\/image\b|img:|image:)/i.test(text);

    if (isImgRequest) {
      const cleanImgPrompt = text.replace(/^\/?(?:image|img):?/i, "").trim();
      if (!cleanImgPrompt) {
        toast.info("Enter a description after /img (e.g. /img serene mountain lake).");
        return;
      }
      await generateImage(cleanImgPrompt);
    } else {
      await sendMessage(text);
    }

    setInput("");
  };

  const requestImageDataUrl = async (imgPrompt) => {
    let serverError = "";
    let retryAfterSec = null;

    try {
      const imgRes = await fetch("/api/generate-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: imgPrompt }),
      });
      const imgData = await imgRes.json().catch(() => null);
      if (imgRes.ok && imgData?.image) {
        return imgData.image;
      }
      serverError = imgData?.error || `Server returned ${imgRes.status}`;
      if (Number.isFinite(imgData?.retryAfterSec)) {
        retryAfterSec = imgData.retryAfterSec;
      }
    } catch (err) {
      serverError = err?.message || "Server request failed";
    }

    const fetchDirectPollinations = async () => {
      const directUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        imgPrompt
      )}?width=1024&height=1024&model=zimage&nologo=true&enhance=true`;
      const res = await fetch(directUrl);
      if (res.ok) {
        const blob = await res.blob();
        if (blob && blob.type.startsWith("image/") && blob.size > 512) {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () =>
              typeof reader.result === "string"
                ? resolve(reader.result)
                : reject(new Error("Could not encode generated image"));
            reader.onerror = () => reject(new Error("Could not read generated image"));
            reader.readAsDataURL(blob);
          });
          return { ok: true, dataUrl };
        }
      } else if (res.status === 402 || res.status === 429) {
        const errPayload = await res.json().catch(() => null);
        const msg = String(errPayload?.error?.message || "");
        const match = msg.match(/retry\s+after\s+(\d+)\s*s/i);
        return {
          ok: false,
          retryAfterSec: match ? parseInt(match[1], 10) : retryAfterSec,
          message: msg,
        };
      }
      return { ok: false };
    };

    // Browser-direct free CORS fallback if serverless endpoint timed out or hit shared IP limits
    try {
      const firstDirect = await fetchDirectPollinations();
      if (firstDirect.ok) return firstDirect.dataUrl;
      if (firstDirect.message) serverError = firstDirect.message;
      const waitSec = firstDirect.retryAfterSec ?? retryAfterSec;

      if (Number.isFinite(waitSec) && waitSec > 0 && waitSec <= 18) {
        toast.info(`Free image queue cooling down (~${waitSec}s) — generating automatically…`);
        await new Promise((r) => setTimeout(r, (waitSec + 1) * 1000));
        const retried = await fetchDirectPollinations();
        if (retried.ok) return retried.dataUrl;
        if (retried.message) serverError = retried.message;
      }
    } catch {
      // fall through to throw clean message
    }

    throw new Error(serverError || "Failed to generate image");
  };

  const generateImage = async (prompt) => {
    if (!prompt.trim()) return;
    if (!userEmail) {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: "❗ Please login,", isImg: false },
      ]);
      return;
    }

    let activeConvoId = convoId;
    try {
      activeConvoId = await ensureSavedConvoId({ preserveMessages: true });
    } catch {
      // fallback cleanly if auto-save fails
    }

    // 1️⃣ Show user prompt in chat
    const tempUserId = `temp-${Date.now()}-${Math.random()}`;
    const userMessage = {
      id: tempUserId,
      role: "user",
      senderName: userEmail,
      text: prompt,
      isImg: false,
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    socket.current?.emit("send-message", {
      roomId: activeConvoId,
      senderEmail: userEmail,
      text: prompt,
      isImg: false,
      imageUrl: null,
    });

    setLoading(true);

    try {
      // 2️⃣ Save user message in DB
      const userRes = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: userEmail,
          text: prompt,
          role: "user",
          isImg: false,
        }),
      });

      const userData = await userRes.json();
      if (!userRes.ok || !userData?.insertedId) {
        throw new Error(userData?.error || "Failed to save message");
      }
      const userMessageId = userData.insertedId;
      if (userMessageId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempUserId ? { ...m, id: userMessageId } : m))
        );
      }

      // 3️⃣ Generate image via free-tier server chain with browser fallback
      const base64Image = await requestImageDataUrl(prompt);

      // 5️⃣ Save AI message (backend uploads to Cloudinary)
      const aiSave = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: "AI",
          text: prompt,
          role: "ai",
          isImg: true,
          image: base64Image,
        }),
      });

      const aiSaveData = await aiSave.json();
      if (!aiSave.ok || !aiSaveData?.insertedId) {
        throw new Error(aiSaveData?.error || "Failed to save AI image");
      }
      const { insertedId: aiResponseId, imageUrl } = aiSaveData;

      // 4️⃣ UI update using Cloudinary URL
      const aiMessage = {
        id: aiResponseId || `temp-ai-${Date.now()}`,
        role: "bot",
        text: prompt,
        imageUrl: imageUrl,
        isImg: true,
      };
      setMessages((prev) => [...prev, aiMessage]);
      socket.current?.emit("send-message", {
        roomId: activeConvoId,
        senderEmail: "AI",
        text: prompt,
        imageUrl: imageUrl,
        isImg: true,
      });

      // 6️⃣ Link user + AI message as a pair
      await fetch("/api/add-message-pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convoId: activeConvoId,
          userMessageId,
          aiResponseId,
        }),
      });

      invalidateClientCache([`conversation:${activeConvoId}`, "ai_chats", "analytics"]);
      await fetchUserChats(true);
    } catch (err) {
      const reason = err?.message || "Failed to generate image. Try again.";
      toast.error(reason);
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: `⚠️ ${reason}`,
          isImg: false,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setHasOlderMessages(false);
    setNextCursor(null);
    setFailedSendInfo(null);
    setActivePreview(null);
    if (!convoId || convoId === "Temporary Chat") return;
    if (skipNextConvoFetchRef.current === convoId) {
      skipNextConvoFetchRef.current = null;
      return;
    }

    const applyConversation = (data) => {
      setHasOlderMessages(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
      const formatted = (data?.messages || []).flatMap((pair) => [
        {
          id: pair.user?.id || null,
          text: pair.user?.text || "[Missing User Message]",
          senderName: pair.user?.senderName || "User",
          role: "user",
          isImg: pair.user?.isImg ?? false,
          imageUrl: pair.user?.imageUrl ?? null,
          replyTo: pair.user?.replyTo ?? null,
          reactions: pair.user?.reactions ?? [],
        },
        {
          id: pair.ai?.id || null,
          text: pair.ai?.text || "[Missing AI Response]",
          role: "ai",
          isImg: pair.ai?.isImg ?? false,
          imageUrl: pair.ai?.imageUrl ?? null,
          replyTo: pair.ai?.replyTo ?? null,
          reactions: pair.ai?.reactions ?? [],
        },
      ]);
      setMessages(
        formatted.length > 0
          ? formatted
          : [{ text: "Start A Conversation", role: "system", isImg: false }]
      );
    };

    const fetchConversation = async () => {
      try {
        const { data } = await cachedFetchJson(
          `conversation:${convoId}`,
          `/api/get-conversation?convoId=${encodeURIComponent(convoId)}&limit=30`,
          {
            onRevalidated: applyConversation,
          }
        );
        applyConversation(data);
      } catch (err) {
        // console.error("Failed to load conversation", err);
        setMessages([
          { text: "Start A Conversation", role: "system", isImg: false },
        ]);
      }
    };

    fetchConversation();
    if (convoId && convoId !== "Temporary Chat") {
      cachedFetchJson(
        `study_docs:${convoId}`,
        `/api/study-docs?convoId=${encodeURIComponent(convoId)}`,
        {
          onRevalidated: (d) =>
            setStudyDocs(Array.isArray(d?.docs) ? d.docs : []),
        }
      )
        .then(({ data: d }) =>
          setStudyDocs(Array.isArray(d?.docs) ? d.docs : [])
        )
        .catch(() => setStudyDocs([]));
    } else {
      setStudyDocs([]);
    }
  }, [convoId]);

  const handleAttachStudyFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingDoc(true);
    try {
      const targetConvoId = await ensureSavedConvoId({
        preserveMessages: messages.some((m) => m.role !== "system"),
      });
      const { fileName, pages } = await extractStudyFilePages(file);
      const res = await fetch("/api/study-docs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId: targetConvoId, fileName, pages }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.doc) {
        setStudyDocs((prev) => [data.doc, ...prev]);
        setVaultDocs((prev) => [data.doc, ...prev.filter((d) => d.id !== data.doc.id)]);
        invalidateClientCache(`study_docs:${targetConvoId}`);
        toast.success(`Indexed "${data.doc.fileName}" (${data.doc.pageCount} pages) free in MongoDB!`);
      } else {
        toast.error(data.message || "Could not index document.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to read study file.");
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleToggleVault = async () => {
    const next = !showVault;
    setShowVault(next);
    if (!next) return;
    setLoadingVault(true);
    try {
      const res = await fetch("/api/study-docs?scope=all");
      if (res.ok) {
        const data = await res.json();
        setVaultDocs(Array.isArray(data?.docs) ? data.docs : []);
      }
    } catch {
      // silent
    } finally {
      setLoadingVault(false);
    }
  };

  const handleReuseVaultDoc = async (doc) => {
    if (!convoId || convoId === "Temporary Chat") {
      toast.error("Open or start a saved chat first to attach a Study PDF.");
      return;
    }
    if (studyDocs.some((d) => d.fileName === doc.fileName)) {
      toast.info(`"${doc.fileName}" is already attached to this chat.`);
      return;
    }
    setReusingDocId(doc.id);
    try {
      const res = await fetch("/api/study-docs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, reuseDocId: doc.id }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.doc) {
        setStudyDocs((prev) => [data.doc, ...prev]);
        toast.success(`Attached "${data.doc.fileName}" (${data.doc.pageCount}p) from your vault!`);
      } else {
        toast.error(data.message || "Could not attach PDF from vault.");
      }
    } catch {
      toast.error("Failed to attach PDF from vault.");
    } finally {
      setReusingDocId(null);
    }
  };

  const handleRemoveStudyDoc = async (docId) => {
    try {
      const res = await fetch(`/api/study-docs?id=${encodeURIComponent(docId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setStudyDocs((prev) => prev.filter((d) => d.id !== docId));
        toast.success("Document removed.");
      }
    } catch {
      toast.error("Could not remove document.");
    }
  };

  const handleOpenCitation = useCallback(
    async ({ fileName, pageNumber }) => {
      if (!convoId || convoId === "Temporary Chat") return;
      try {
        const res = await fetch(
          `/api/study-docs?convoId=${encodeURIComponent(convoId)}&fileName=${encodeURIComponent(
            fileName
          )}&page=${pageNumber}`
        );
        const data = await res.json();
        if (res.ok && data.excerpt) {
          setCitationPreview(data.excerpt);
        } else {
          toast.info(`Referenced ${fileName} (page ${pageNumber}).`);
        }
      } catch {
        toast.error("Could not load citation excerpt.");
      }
    },
    [convoId]
  );

  const handleScoreMockInterview = async () => {
    if (messages.length === 0 || scoringInterview) return;
    setScoringInterview(true);
    try {
      const transcript = messages
        .filter((m) => m.role !== "system" && m.text)
        .slice(-10)
        .map((m) => `${m.role === "user" ? "Candidate" : "Interviewer"}: ${m.text}`)
        .join("\n\n");
      const activeChatName =
        user_ai_chats.find((c) => c.convoId === convoId)?.name || "Mock Interview";
      const res = await fetch("/api/interview-scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, topic: activeChatName, transcript }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.score) {
        toast.success(
          `Interview Scored: ${data.score.overall}/10 (Clarity ${data.score.clarity}, Depth ${data.score.technicalDepth}) — saved to Dashboard!`
        );
      } else {
        toast.error(data.message || "Could not evaluate interview.");
      }
    } catch {
      toast.error("Failed to evaluate interview.");
    } finally {
      setScoringInterview(false);
    }
  };

  const inChatMatches = inChatQuery.trim()
    ? messages.reduce((acc, m, i) => {
        if (
          m.role !== "system" &&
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
    const targetMsgIdx = inChatMatches[clampedIdx];
    const el = document.querySelector(`[data-ai-msg-idx="${targetMsgIdx}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [inChatQuery, activeMatchPos, inChatMatches.length]);

  const loadOlderMessages = async () => {
    if (!convoId || !hasOlderMessages || nextCursor === null || loadingOlder) {
      return 0;
    }
    const container = messagesContainerRef.current;
    const prevScrollHeight = container ? container.scrollHeight : 0;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/get-conversation?convoId=${convoId}&limit=30&before=${nextCursor}`
      );
      if (!res.ok) throw new Error("Failed to fetch older messages");
      const data = await res.json();
      const olderFormatted = (data?.messages || []).flatMap((pair) => [
        {
          id: pair.user?.id || null,
          text: pair.user?.text || "[Missing User Message]",
          senderName: pair.user?.senderName || "User",
          role: "user",
          isImg: pair.user?.isImg ?? false,
          imageUrl: pair.user?.imageUrl ?? null,
          replyTo: pair.user?.replyTo ?? null,
          reactions: pair.user?.reactions ?? [],
        },
        {
          id: pair.ai?.id || null,
          text: pair.ai?.text || "[Missing AI Response]",
          role: "ai",
          isImg: pair.ai?.isImg ?? false,
          imageUrl: pair.ai?.imageUrl ?? null,
          replyTo: pair.ai?.replyTo ?? null,
          reactions: pair.ai?.reactions ?? [],
        },
      ]);
      suppressAutoScrollRef.current = true;
      setMessages((prev) => [...olderFormatted, ...prev]);
      setHasOlderMessages(Boolean(data?.hasMore));
      setNextCursor(data?.nextCursor ?? null);
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
      return olderFormatted.length;
    } catch {
      toast.error("Could not load earlier messages.");
      return 0;
    } finally {
      setLoadingOlder(false);
    }
  };

  const isUserAiMsg = useCallback((m) => m?.role === "user", []);
  const promptStepper = usePromptStepper({
    messages,
    isUserMessage: isUserAiMsg,
    dataAttrName: "data-ai-msg-idx",
    containerRef: messagesContainerRef,
    canLoadOlder: hasOlderMessages,
    loadingOlder,
    onLoadOlder: loadOlderMessages,
    disabled: editingIndex !== null || showShare || showStudyTools || showNewModeModal,
    resetKey: convoId,
  });

  const sendMessage = async () => {
    if (!input.trim()) return;

    if (!userEmail) {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: "❗ Please login" },
      ]);
      return;
    }

    let activeConvoId = convoId;
    try {
      activeConvoId = await ensureSavedConvoId({ preserveMessages: true });
    } catch {
      // proceed smoothly even if offline/guest fallback
    }

    // 1️⃣ Capture pre-send history & push user message to UI
    const historySnapshot = messages;
    const currentReply = replyingTo;
    const tempUserId = `temp-${Date.now()}-${Math.random()}`;
    const userMessage = {
      id: tempUserId,
      role: "user",
      senderName: userEmail,
      text: input,
      isImg: false,
      replyTo: currentReply,
      reactions: [],
    };
    setMessages((prev) => [...prev, userMessage]);
    setReplyingTo(null);
    socket.current?.emit("send-message", {
      roomId: activeConvoId,
      senderEmail: userEmail,
      text: input,
      isImg: false,
      imageUrl: null,
    });
    setInput("");
    setLoading(true);
    setError("");
    setFailedSendInfo(null);

    let savedUserMsgId = null;
    const promptWithReply = currentReply?.text
      ? `Context (replying to): "${currentReply.text}"\n\n${input}`
      : input;
    const tempAiId = `temp-ai-${Date.now()}-${Math.random()}`;

    try {
      // 2️⃣ Save user message in DB
      const userRes = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: userEmail,
          text: input,
          role: "user",
          isImg: false,
          imageUrl: null,
          replyTo: currentReply,
        }),
      });

      const userData = await userRes.json();
      if (!userRes.ok || !userData?.insertedId) {
        throw new Error(userData?.error || "Failed to save message");
      }
      const userMessageId = userData.insertedId;
      savedUserMsgId = userMessageId;
      if (userMessageId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempUserId ? { ...m, id: userMessageId } : m))
        );
      }
      // 3️⃣ Call AI API with streaming + Abort support
      const aiText = await fetchAiResponseWithStreaming(
        promptWithReply,
        tempAiId,
        historySnapshot,
        activeConvoId
      );

      setLoading(false);
      // 5️⃣ Save AI response in DB
      const aiSave = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: "AI",
          text: aiText,
          role: "ai",
          isImg: false,
          imageUrl: null,
        }),
      });

      const aiSaveData = await aiSave.json();
      if (!aiSave.ok || !aiSaveData?.insertedId) {
        throw new Error(aiSaveData?.error || "Failed to save AI response");
      }
      const aiResponseId = aiSaveData.insertedId;
      if (aiResponseId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, id: aiResponseId } : m))
        );
      }
      socket.current?.emit("send-message", {
        roomId: activeConvoId,
        id: aiResponseId,
        messageId: aiResponseId,
        senderEmail: "AI",
        text: aiText,
        isImg: false,
        imageUrl: null,
      });

      // 6️⃣ Link both messages in conversation
      await fetch("/api/add-message-pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convoId: activeConvoId,
          userMessageId,
          aiResponseId,
        }),
      });

      // 🔥 Update lastModified timestamp
      await fetch("/api/update-last-modified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId: activeConvoId }),
      });

      invalidateClientCache([`conversation:${activeConvoId}`, "ai_chats", "analytics"]);
      if (historySnapshot.length <= 2) {
        await fetchUserChats(true); // Refresh chat list to reflect auto-generated title
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        const errorBubbleId = `err-ai-${Date.now()}`;
        setError("Something went wrong. Try again.");
        setFailedSendInfo({
          promptText: promptWithReply,
          tempAiId,
          historySnapshot,
          userMessageId: savedUserMsgId,
          errorBubbleId,
        });
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempAiId),
          {
            id: errorBubbleId,
            role: "bot",
            text: "⚠️ Server error. Please try again later.",
          },
        ]);
      }
    } finally {
      aiAbortRef.current = null;
      setIsWakingServer(false);
      setLoading(false);
    }
  };

  const handleRetryFailedAi = async () => {
    if (!failedSendInfo || !failedSendInfo.userMessageId) return;
    const { promptText, tempAiId, historySnapshot, userMessageId, errorBubbleId } =
      failedSendInfo;
    setFailedSendInfo(null);
    setError("");
    setMessages((prev) => prev.filter((m) => m.id !== errorBubbleId));
    setLoading(true);
    try {
      const aiText = await fetchAiResponseWithStreaming(
        promptText,
        tempAiId,
        historySnapshot
      );
      setLoading(false);
      const aiSave = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: "AI",
          text: aiText,
          role: "ai",
          isImg: false,
          imageUrl: null,
        }),
      });
      const aiSaveData = await aiSave.json();
      if (!aiSave.ok || !aiSaveData?.insertedId) {
        throw new Error(aiSaveData?.error || "Failed to save AI response");
      }
      const aiResponseId = aiSaveData.insertedId;
      setMessages((prev) =>
        prev.map((m) => (m.id === tempAiId ? { ...m, id: aiResponseId } : m))
      );
      socket.current?.emit("send-message", {
        roomId: convoId,
        id: aiResponseId,
        messageId: aiResponseId,
        senderEmail: "AI",
        text: aiText,
        isImg: false,
        imageUrl: null,
      });
      await fetch("/api/add-message-pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId, userMessageId, aiResponseId }),
      });
      await fetch("/api/update-last-modified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId }),
      });
      invalidateClientCache([`conversation:${convoId}`, "ai_chats", "analytics"]);
      await fetchUserChats(true);
    } catch (err) {
      if (err?.name !== "AbortError") {
        const nextErrId = `err-ai-${Date.now()}`;
        setError("Retry failed. Please try again.");
        setFailedSendInfo({
          promptText,
          tempAiId,
          historySnapshot,
          userMessageId,
          errorBubbleId: nextErrId,
        });
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempAiId),
          {
            id: nextErrId,
            role: "bot",
            text: "⚠️ Server error. Please try again later.",
          },
        ]);
      }
    } finally {
      aiAbortRef.current = null;
      setIsWakingServer(false);
      setLoading(false);
    }
  };

  const handleNewChat = async () => {
    try {
      const res = await fetch("/api/create-new-chat", { method: "POST" });
      const data = await res.json();

      if (res.ok) {
        setUser_ai_chats((prevChats) => {
          if (prevChats.some((c) => c.convoId === data.convoId)) {
            return prevChats;
          }
          const pinned = prevChats.filter((chat) => chat.priority === "high");
          const normal = prevChats.filter((chat) => chat.priority !== "high");
          return [...pinned, data, ...normal];
        });
        setSelectedConvoId(data.convoId);
        router.push(`/ask-doubt?convoId=${data.convoId}`);
      } else {
        toast.error(data.message || "Failed to create chat");
      }
    } catch (err) {
      // console.error(err);
      toast.error("Something went wrong while creating chat.");
    }
  };

  const handleSendShare = async (method) => {
    if (!selectedUser) return toast.error("Select a user to share with.");
    // if (!shareMessage.trim()) return alert("Please enter a message to share.");
    if (selectedUser.email === userEmail) {
      toast.error("You cannot share chat with yourself.");
      return;
    }

    try {
      const res = await fetch("/api/share-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: selectedUser.email,
          convoId,
          message: shareMessage,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Share failed");

      const chatUrl = `${window.location.origin}/ask-doubt?convoId=${convoId}`;
      const fullMessage = `${shareMessage.trim()}\n\nView chat: ${chatUrl}`;

      if (method === "gmail") {
        if (method === "gmail") {
          sendToGmail(fullMessage, selectedUser.email || "");
        } else if (method === "whatsapp") {
          sendToWhatsApp(fullMessage);
        }
      } else if (method === "whatsapp") {
        sendToWhatsApp(fullMessage);
      }

      // alert("Chat shared successfully!");
      setShowShare(false);
      setShared(true);
      setSearchQuery("");
      setSearchResults([]);
      setSelectedUser("");
      setShareMessage("");
    } catch (err) {
      // console.error(err);
      toast.error(err.message || "Something went wrong");
    }
  };

  //base handling of edit message
  const handleEditMessage = (id) => {
    if (!id || String(id).startsWith("temp-")) {
      toast.error("Please wait a moment for the message to finish saving.");
      return;
    }
    const msg = messages.find((m) => m.id === id);
    if (!msg) return;

    setEditingIndex(id);
    setEditingText(msg.text);
  };

  // 1. Duplicated sendMessage logic, renamed to resendEditedMessage
  const resendEditedMessage = async (text, tempUserId, historyMessages = []) => {
    if (!text.trim()) return;

    if (!userEmail) {
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: "❗ Please login to use chat." },
      ]);
      setLoading(false);
      return;
    }

    const isImgRequest = /^(\/img\b|\/image\b|img:|image:)/i.test(text);

    const cleanPrompt = isImgRequest
      ? text.replace(/^\/?(?:image|img):?/i, "").trim()
      : text.trim();

    socket.current?.emit("send-message", {
      roomId: convoId,
      senderEmail: userEmail,
      text: cleanPrompt,
      isImg: false,
      imageUrl: null,
    });

    setInput("");
    setLoading(true);
    setError("");

    try {
      const userRes = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: userEmail,
          text: cleanPrompt,
          role: "user",
          isImg: false,
          imageUrl: null,
        }),
      });

      const userData = await userRes.json();
      if (!userRes.ok || !userData?.insertedId) {
        throw new Error(userData?.error || "Failed to save message");
      }
      const userMessageId = userData.insertedId;
      if (userMessageId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempUserId ? { ...m, id: userMessageId } : m))
        );
      }

      if (isImgRequest) {
        const base64Image = await requestImageDataUrl(cleanPrompt);

        const aiSave = await fetch("/api/Save-Message", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            senderName: "AI",
            text: cleanPrompt,
            role: "ai",
            isImg: true,
            image: base64Image,
          }),
        });

        const aiSaveData = await aiSave.json();
      if (!aiSave.ok || !aiSaveData?.insertedId) {
        throw new Error(aiSaveData?.error || "Failed to save AI image");
      }
      const { insertedId: aiResponseId, imageUrl } = aiSaveData;

        const aiMessage = {
          id: aiResponseId || `temp-ai-${Date.now()}`,
          role: "bot",
          text: cleanPrompt,
          imageUrl,
          isImg: true,
        };

        setMessages((prev) => [...prev, aiMessage]);

        socket.current?.emit("send-message", {
          roomId: convoId,
          senderEmail: "AI",
          text: cleanPrompt,
          imageUrl,
          isImg: true,
        });

        await fetch("/api/add-message-pair", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            convoId,
            userMessageId,
            aiResponseId,
          }),
        });

        await fetch("/api/update-last-modified", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ convoId }),
        });

        invalidateClientCache([`conversation:${convoId}`, "ai_chats", "analytics"]);
        setLoading(false);
        return;
      }

      const tempAiId = `temp-ai-${Date.now()}-${Math.random()}`;
      const aiText = await fetchAiResponseWithStreaming(
        cleanPrompt,
        tempAiId,
        historyMessages
      );

      setLoading(false);

      const aiSave = await fetch("/api/Save-Message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName: "AI",
          text: aiText,
          role: "ai",
        }),
      });

      const aiSaveData = await aiSave.json();
      if (!aiSave.ok || !aiSaveData?.insertedId) {
        throw new Error(aiSaveData?.error || "Failed to save AI response");
      }
      const aiResponseId = aiSaveData.insertedId;
      if (aiResponseId) {
        setMessages((prev) =>
          prev.map((m) => (m.id === tempAiId ? { ...m, id: aiResponseId } : m))
        );
      }
      socket.current?.emit("send-message", {
        roomId: convoId,
        id: aiResponseId,
        messageId: aiResponseId,
        senderEmail: "AI",
        text: aiText,
      });

      await fetch("/api/add-message-pair", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          convoId,
          userMessageId,
          aiResponseId,
        }),
      });

      await fetch("/api/update-last-modified", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId }),
      });
      invalidateClientCache([`conversation:${convoId}`, "ai_chats", "analytics"]);
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError("Something went wrong. Try again.");
        setMessages((prev) => [
          ...prev,
          { role: "bot", text: "⚠️ Server error. Please try again later." },
        ]);
      }
    } finally {
      aiAbortRef.current = null;
      setLoading(false);
    }
  };

  // 2. confirmEditMessage
  const confirmEditMessage = async () => {
    const trimmedText = editingText.trim();
    const targetId = editingIndex;
    if (!trimmedText || !targetId) return;

    const index = messages.findIndex((m) => m.id === targetId);
    if (index === -1) return;

    const previousMessages = messages;
    const isImgReq = /^(\/img\b|\/image\b|img:|image:)/i.test(trimmedText);
    const displayPrompt = isImgReq
      ? trimmedText.replace(/^\/?(?:image|img):?/i, "").trim()
      : trimmedText;

    const tempUserId = `temp-${Date.now()}-${Math.random()}`;
    const updatedUserMsg = {
      id: tempUserId,
      role: "user",
      senderName: userEmail,
      text: displayPrompt,
      isImg: false,
    };

    // Immediately remove previous AI response and downstream messages while regenerating
    setMessages((prev) => [...prev.slice(0, index), updatedUserMsg]);
    setEditingIndex(null);
    setEditingText("");
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/edit-ai-message", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messageId: targetId,
          convoId,
        }),
      });

      const result = await res.json();

      if (res.ok && result.success) {
        socket.current?.emit("edit-message", {
          roomId: convoId,
          messageId: targetId,
          newText: displayPrompt,
        });
        await resendEditedMessage(
          trimmedText,
          tempUserId,
          previousMessages.slice(0, index)
        );
      } else {
        setMessages(previousMessages);
        setLoading(false);
        toast.error("Edit failed: " + (result.message || "Unknown error"));
      }
    } catch (err) {
      setMessages(previousMessages);
      setLoading(false);
      toast.error("Something went wrong.");
    }
  };

  const handleRegenerateAi = async (aiIndex) => {
    const pairedUserMsg = messages[aiIndex - 1];
    if (
      !pairedUserMsg ||
      pairedUserMsg.role !== "user" ||
      !pairedUserMsg.id ||
      String(pairedUserMsg.id).startsWith("temp-")
    ) {
      toast.error("Cannot regenerate this response right now.");
      return;
    }

    const previousMessages = messages;
    const tempUserId = `temp-${Date.now()}-${Math.random()}`;
    const clonedUser = {
      ...pairedUserMsg,
      id: tempUserId,
    };

    setMessages((prev) => [...prev.slice(0, aiIndex - 1), clonedUser]);
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/edit-ai-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: pairedUserMsg.id,
          convoId,
        }),
      });
      const result = await res.json();
      if (res.ok && result.success) {
        await resendEditedMessage(
          pairedUserMsg.text,
          tempUserId,
          previousMessages.slice(0, aiIndex - 1)
        );
      } else {
        setMessages(previousMessages);
        setLoading(false);
        toast.error(result.message || "Could not regenerate response.");
      }
    } catch {
      setMessages(previousMessages);
      setLoading(false);
      toast.error("Failed to regenerate response.");
    }
  };

  // handling the deletion of a message
  const handleDeleteMessage = async (id) => {
    if (!id || String(id).startsWith("temp-")) {
      toast.error("Please wait a moment for the message to finish saving.");
      return;
    }

    const previousMessages = messages;
    setMessages((prev) => {
      const idx = prev.findIndex((msg) => msg.id === id);
      if (idx === -1) return prev;

      const idsToRemove = [id];
      if (idx + 1 < prev.length) idsToRemove.push(prev[idx + 1].id);

      return prev.filter((msg) => !idsToRemove.includes(msg.id));
    });

    try {
      const res = await fetch("/api/delete-ai-message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: id,
          convoId,
        }),
      });
      if (!res.ok) {
        throw new Error("Delete failed");
      }
      invalidateClientCache([`conversation:${convoId}`, "ai_chats", "analytics"]);
    } catch (err) {
      setMessages(previousMessages);
      toast.error("Failed to delete message.");
    }
  };

  //Inline chat rename (no prompt, no reload)
  const handleEditAiChatName = async (chat) => {
    const trimmed = newChatName?.trim();
    if (!trimmed) {
      setEditingChatId(null);
      return;
    }

    const res = await fetch("/api/edit-ai-chat-name", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId: chat._id, newName: trimmed }),
    });

    if (!res.ok) {
      toast.error("Failed to rename chat.");
      return;
    }

    setUser_ai_chats((prev) =>
      prev.map((c) => (c._id === chat._id ? { ...c, name: trimmed } : c))
    );
    invalidateClientCache("ai_chats");
    socket.current?.emit("chat-renamed", {
      roomId: chat.convoId,
      chatId: chat._id,
      convoId: chat.convoId,
      newName: trimmed,
    });
    setEditingChatId(null);
  };
  // handling the deletion of an AI chat
  const handleDeleteAiChat = async (chat) => {
    // Optimistic UI update
    // setUser_ai_chats((prev) => prev.filter((c) => c._id !== chat._id));
    setMenuOpenId(null);
    setUser_ai_chats((prev) => {
      const index = prev.findIndex((c) => c._id === chat._id);
      const updated = prev.filter((c) => c._id !== chat._id);

      // 🔥 If user is deleting the currently open chat
      if (selectedConvoId === chat.convoId) {
        setMessages([]);

        // CASE 1: There is a next chat → go to it
        if (updated[index]) {
          setSelectedConvoId(updated[index].convoId);
          router.replace(`/ask-doubt?convoId=${updated[index].convoId}`);

          // CASE 2: No next chat, but there is a previous one
        } else if (updated[index - 1]) {
          setSelectedConvoId(updated[index - 1].convoId);
          router.replace(`/ask-doubt?convoId=${updated[index - 1].convoId}`);

          // CASE 3: No chats left → create a new one
        }
        //removed this because there were 2 calls to handleNewChat
        //  else {
        //   handleNewChat();
        // }
      }
      return updated;
    });

    try {
      const res = await fetch("/api/delete-ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: chat._id, convoId: chat.convoId }),
      });

      if (!res.ok) throw new Error("Failed to delete chat");
      invalidateClientCache([`conversation:${chat.convoId}`, "ai_chats", "analytics"]);
    } catch (err) {
      // console.error("Delete failed:", err);
      toast.error("Error deleting chat. Reverting changes.");
      setUser_ai_chats((prev) => [...prev, chat]);
    }
  };

  // handling the pinning and unpining of an AI chat
  const handleTogglePinAiChat = async (chat, pin) => {
    try {
      const res = await fetch("/api/pin-ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId: chat._id, pin }),
      });
      if (!res.ok) {
        toast.error("Failed to update pin status.");
        return;
      }
      invalidateClientCache("ai_chats");
      await fetchUserChats(true);
    } catch {
      toast.error("Failed to update pin status.");
    }
  };

  const handleReactMessage = async (msg, emoji) => {
    if (!msg?.id || String(msg.id).startsWith("temp-") || convoId === "Temporary Chat") {
      return;
    }
    setReactPickerId(null);
    try {
      const res = await fetch("/api/messages/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: "ai",
          messageId: msg.id,
          contextId: convoId,
          emoji,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id ? { ...m, reactions: data.reactions } : m
          )
        );
        socket.current?.emit("message-reacted", {
          roomId: convoId,
          messageId: msg.id,
          reactions: data.reactions,
        });
      }
    } catch {
      toast.error("Failed to update reaction.");
    }
  };

  const handleTogglePublicShare = async () => {
    if (!convoId || convoId === "Temporary Chat") return;
    setIsTogglingPublic(true);
    try {
      const res = await fetch("/api/toggle-public-share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.error(data.error || "Could not update public link.");
        return;
      }
      setUser_ai_chats((prev) =>
        prev.map((c) =>
          c.convoId === convoId ? { ...c, isPublic: data.isPublic } : c
        )
      );
      toast.success(
        data.isPublic ? "Public read-only link enabled!" : "Public link disabled."
      );
    } catch {
      toast.error("Could not update public link.");
    } finally {
      setIsTogglingPublic(false);
    }
  };

  const handleExportMarkdown = () => {
    const currentChat = user_ai_chats.find((c) => c.convoId === convoId);
    const title = currentChat?.name || "ChatterlyAI Conversation";
    const body = messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        const speaker = m.role === "user" ? m.senderName || "You" : "ChatterlyAI";
        const content = m.isImg && m.imageUrl ? `![Generated Image](${m.imageUrl})\n\nPrompt: ${m.text}` : m.text;
        return `### ${speaker}\n\n${content}`;
      })
      .join("\n\n---\n\n");

    const md = `# ${title}\n\n${body}\n`;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9-_]+/gi, "_").toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Exported conversation as Markdown!");
  };

  const handleExportPrintPdf = () => {
    const currentChat = user_ai_chats.find((c) => c.convoId === convoId);
    const title = currentChat?.name || "ChatterlyAI Conversation";
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("Please allow popups to print or save as PDF.");
      return;
    }
    const escapeHtml = (s = "") =>
      String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    const htmlRows = messages
      .filter((m) => m.role !== "system")
      .map((m) => {
        const speaker = m.role === "user" ? m.senderName || "You" : "ChatterlyAI";
        const bodyHtml = m.isImg && m.imageUrl
          ? `<img src="${escapeHtml(m.imageUrl)}" style="max-width:320px;border-radius:8px;" /><p>${escapeHtml(m.text)}</p>`
          : `<pre style="white-space:pre-wrap;font-family:inherit;margin:0;">${escapeHtml(m.text)}</pre>`;
        return `<div style="margin-bottom:16px;padding:12px;border:1px solid #d6cfbf;border-radius:8px;"><strong>${escapeHtml(speaker)}</strong><div style="margin-top:6px;">${bodyHtml}</div></div>`;
      })
      .join("");
    win.document.write(
      `<html><head><title>${escapeHtml(title)}</title></head><body style="font-family:system-ui,sans-serif;padding:24px;color:#1c1f1a;"><h1>${escapeHtml(title)}</h1>${htmlRows}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  // Voice input is managed via useVoiceInput hook

  const speakText = (text) => {
    if (!text) return;

    // --- CASE 1: Currently speaking & not paused → PAUSE ---
    if (speechSynthesis.speaking && !speechSynthesis.paused && isSpeaking) {
      speechSynthesis.pause();
      setIsPaused(true);
      return;
    }

    // --- CASE 2: Currently speaking & paused → RESUME ---
    if (speechSynthesis.paused) {
      speechSynthesis.resume();
      setIsPaused(false);
      return;
    }

    // --- CASE 3: Not speaking → start NEW utterance ---
    // (Cancel any leftover old utterances)
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";

    utterance.onstart = () => {
      setIsSpeaking(true);
      setIsPaused(false);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };

    utteranceRef.current = utterance;
    speechSynthesis.speak(utterance);
  };

  // handling the logout of a user
  const handleLogout = async () => {
    await performLogout({ socketRef: socket });
  };

  useLayoutEffect(() => {
    const prev = prevScrollMetaRef.current;
    const convoChanged = prev.convoId !== convoId;
    const newMessageAdded = messages.length > prev.count;
    prevScrollMetaRef.current = { convoId, count: messages.length };
    if (suppressAutoScrollRef.current) {
      suppressAutoScrollRef.current = false;
      return;
    }
    const container = messagesContainerRef.current;
    if (convoChanged || newMessageAdded) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    } else if (streamingMsgId && container) {
      const distFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      if (distFromBottom < 140) {
        container.scrollTop = container.scrollHeight;
      }
    }
  }, [messages, convoId, streamingMsgId]);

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
    <Suspense
      fallback={
        <FallbackLayout
          isSidebarOpen={isSidebarOpen}
          setIsSidebarOpen={setIsSidebarOpen}
        />
      }
    >
      <>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
          * { box-sizing: border-box; }
          body { font-family: 'DM Sans', sans-serif; background: #F3EDE1; margin: 0; }
          .serif { font-family: 'Fraunces', serif; }

          /* Sidebar nav */
          .nav-item {
            display: flex; align-items: center; gap: 10px;
            padding: 9px 12px; border-radius: 8px;
            font-size: 0.875rem; color: #7A7568;
            text-decoration: none; transition: background .15s, color .15s;
          }
          .nav-item:hover { background: #EDE7DA; color: #1C1F1A; }
          .nav-item.active { background: #EDE7DA; color: #1C1F1A; font-weight: 500; }

          /* Chat history items */
          .chat-hist-item {
            display: block; font-size: 0.8rem;
            padding: 7px 10px; border-radius: 7px;
            color: #7A7568; text-decoration: none;
            transition: background .15s, color .15s;
            white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            padding-right: 52px;
          }
          .chat-hist-item:hover { background: #EDE7DA; color: #1C1F1A; }
          .chat-hist-item.selected { background: #EDE7DA; color: #1C1F1A; font-weight: 500; }

          /* Sidebar overlay */
          .sidebar-overlay { position: fixed; inset: 0; background: rgba(28,31,26,0.3); z-index: 40; display: none; }
          .sidebar-overlay.show { display: block; }

          /* Chat bubbles */
          .bubble-user { background: #3A4A3A; color: #FDFAF5; border-radius: 14px 14px 4px 14px; }
          .bubble-ai   { background: #FDFAF5; color: #1C1F1A; border-radius: 14px 14px 14px 4px; border: 1px solid #E8E2D6; }

          /* Code blocks */
          .code-block { background: #2A2F28; color: #D4EDAC; border-radius: 8px; padding: 16px; overflow-x: auto; font-size: 0.82rem; position: relative; margin-bottom: 1rem; }
          .inline-code { background: #EDE7DA; color: #3A4A3A; padding: 2px 6px; border-radius: 4px; font-size: 0.9em; }

          /* Markdown tables */
          .md-table { border-collapse: collapse; min-width: 500px; font-size: 0.85rem; width: 100%; }
          .md-table th { background: #EDE7DA; color: #1C1F1A; border: 1px solid #D6CFBF; padding: 8px 12px; text-align: left; font-weight: 500; }
          .md-table td { border: 1px solid #E8E2D6; padding: 8px 12px; text-align: left; }
          .md-table tr:nth-child(even) td { background: #F7F2E8; }

          /* Input area */
          .chat-input { background: #FDFAF5; border: 1.5px solid #D6CFBF; border-radius: 10px; font-size: 0.875rem; font-family: 'DM Sans', sans-serif; color: #1C1F1A; resize: vertical; transition: border-color .15s; }
          .chat-input::placeholder { color: #C4BDB0; }
          .chat-input:focus { outline: none; border-color: #5C6B5C; box-shadow: 0 0 0 3px rgba(92,107,92,0.1); }

          /* Rename input */
          .rename-input { background: #FDFAF5; border: 1.5px solid #D6CFBF; border-radius: 7px; font-size: 0.8rem; font-family: 'DM Sans', sans-serif; color: #1C1F1A; padding: 5px 10px; max-width: 73%; }
          .rename-input:focus { outline: none; border-color: #5C6B5C; box-shadow: 0 0 0 2px rgba(92,107,92,0.12); }

          /* Dropdown */
          .ctx-menu { background: #FDFAF5; border: 1.5px solid #D6CFBF; border-radius: 8px; box-shadow: 0 4px 16px rgba(0,0,0,0.1); overflow: hidden; width: 148px; }
          .ctx-btn { display: flex; align-items: center; gap: 8px; width: 100%; padding: 8px 12px; border: none; background: transparent; font-size: 0.8rem; color: #4A4540; cursor: pointer; font-family: 'DM Sans', sans-serif; transition: background .12s; text-align: left; }
          .ctx-btn:hover { background: #EDE7DA; }
          .ctx-btn.danger { color: #B94040; }
          .ctx-btn.danger:hover { background: #FCEAEA; }

          /* Action buttons under messages */
          .msg-action { display: inline-flex; align-items: center; gap: 4px; font-size: 0.7rem; color: #A09B92; background: none; border: none; cursor: pointer; padding: 2px 4px; border-radius: 4px; transition: color .12s, background .12s; font-family: 'DM Sans', sans-serif; }
          .msg-action:hover { color: #1C1F1A; background: #EDE7DA; }
          .msg-action.danger:hover { color: #B94040; background: #FCEAEA; }

          /* Logout */
          .logout-btn { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 12px; border-radius: 8px; border: none; background: transparent; cursor: pointer; font-size: 0.875rem; color: #A09B92; transition: background .15s, color .15s; font-family: 'DM Sans', sans-serif; }
          .logout-btn:hover { background: #FCEAEA; color: #B94040; }

          /* New chat btn */
          .new-chat-btn { display: flex; align-items: center; gap: 10px; width: 100%; padding: 9px 12px; border-radius: 8px; border: 1.5px solid #D6CFBF; background: #FDFAF5; cursor: pointer; font-size: 0.82rem; color: #4A4540; transition: background .15s, border-color .15s; font-family: 'DM Sans', sans-serif; }
          .new-chat-btn:hover { background: #EDE7DA; border-color: #7A8F6F; }

          /* Mic btn */
          .mic-btn { padding: 9px; border-radius: 8px; border: 1.5px solid #D6CFBF; background: #FDFAF5; cursor: pointer; transition: background .15s; color: #7A7568; }
          .mic-btn:hover { background: #EDE7DA; }
          .mic-btn.listening { background: #B94040; border-color: #B94040; color: #FDFAF5; }

          /* Send btn */
          .send-btn { padding: 9px 14px; border-radius: 8px; background: #3A4A3A; color: #FDFAF5; border: none; cursor: pointer; transition: background .15s; display: flex; align-items: center; }
          .send-btn:hover { background: #1C1F1A; }
          .send-btn:disabled { opacity: 0.45; cursor: not-allowed; }

          /* Share modal inputs */
          .modal-input { width: 100%; border: 1.5px solid #D6CFBF; border-radius: 8px; padding: 8px 12px; font-size: 0.875rem; font-family: 'DM Sans', sans-serif; color: #1C1F1A; background: #FDFAF5; }
          .modal-input:focus { outline: none; border-color: #5C6B5C; box-shadow: 0 0 0 2px rgba(92,107,92,0.1); }
          .modal-input::placeholder { color: #C4BDB0; }

          /* Scrollbar */
          .thin-scroll::-webkit-scrollbar { width: 4px; }
          .thin-scroll::-webkit-scrollbar-track { background: transparent; }
          .thin-scroll::-webkit-scrollbar-thumb { background: #C8C0B0; border-radius: 4px; }
        `}</style>

        <div className="h-screen overflow-hidden flex flex-col bg-[#F3EDE1] relative">

          {/* Sidebar overlay */}
          <div
            className={`sidebar-overlay ${isSidebarOpen ? "show" : ""}`}
            onClick={() => setIsSidebarOpen(false)}
          />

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
            <div className={`py-[16.75px] border-b border-[#D6CFBF] flex items-center flex-shrink-0 ${sidebarCollapsed ? "px-2 justify-center" : "px-4 justify-between"}`}>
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
              <Link
                href="/dashboard"
                title="Dashboard"
                className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
              >
                <LayoutDashboard size={15} /> {!sidebarCollapsed && "Dashboard"}
              </Link>
              <Link
                href="/ask-doubt"
                title="AI Chatbot"
                className={`nav-item active ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
              >
                <Lightbulb size={15} /> {!sidebarCollapsed && "AI Chatbot"}
              </Link>
              <Link
                href="/chat"
                title="Chat with Friends"
                className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
              >
                <MessageCircleMore size={15} /> {!sidebarCollapsed && "Chat with Friends"}
              </Link>
            </nav>

            {/* Divider + New Chat */}
            <div className={`py-2 flex-shrink-0 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
              <div className="h-px bg-[#D6CFBF] mb-2" />
              <button
                onClick={handleNewChat}
                title="New Chat"
                className={`new-chat-btn ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
              >
                <MessageSquareDiff size={14} /> {!sidebarCollapsed && "New Chat"}
              </button>
              <div className="h-px bg-[#D6CFBF] mt-2" />
            </div>

            {/* Chat history & Study PDFs Vault */}
            {sidebarCollapsed ? (
              <div className="flex-1 flex flex-col items-center py-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    toggleSidebarCollapsed();
                    handleToggleVault();
                  }}
                  title="My Study PDFs Vault"
                  className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5C6B5C] hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer transition-colors"
                >
                  <FolderOpen size={15} />
                </button>
              </div>
            ) : (
            <div className="thin-scroll flex-1 overflow-y-auto px-3 py-1">
              {/* Quick Sidebar Search + Filter Chips */}
              <div className="mb-2.5 space-y-1.5">
                <div className="relative">
                  <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#A09B92] pointer-events-none" />
                  <input
                    type="text"
                    value={sidebarSearch}
                    onChange={(e) => setSidebarSearch(e.target.value)}
                    placeholder="Filter chats or #tags..."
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
                <div className="flex items-center gap-1">
                  {[
                    { id: "all", label: "All" },
                    { id: "pinned", label: "Pinned" },
                    { id: "tagged", label: "Tagged" },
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
                  {showArchived ? "Archived" : "History"}
                </p>
                {user_ai_chats.some((c) => c.archived) && (
                  <button
                    type="button"
                    onClick={() => setShowArchived((s) => !s)}
                    className="text-[10px] text-[#5C6B5C] hover:underline bg-transparent border-none cursor-pointer"
                  >
                    {showArchived
                      ? "Active"
                      : `Archived (${user_ai_chats.filter((c) => c.archived).length})`}
                  </button>
                )}
              </div>
              {(() => {
                const q = sidebarSearch.trim().toLowerCase();
                const filteredChats = user_ai_chats.filter((c) => {
                  if (Boolean(c.archived) !== showArchived) return false;
                  if (sidebarFilter === "pinned" && c.priority !== "high") return false;
                  if (sidebarFilter === "tagged" && !(Array.isArray(c.tags) && c.tags.length > 0)) return false;
                  if (q) {
                    const nameMatch = (c.name || "").toLowerCase().includes(q);
                    const tagMatch = Array.isArray(c.tags) && c.tags.some((t) => String(t).toLowerCase().includes(q.replace(/^#/, "")));
                    if (!nameMatch && !tagMatch) return false;
                  }
                  return true;
                });

                if (filteredChats.length === 0) {
                  return (
                    <p className="text-xs text-[#C4BDB0] px-2 py-1">
                      {q || sidebarFilter !== "all" ? "No matching chats" : "No previous chats"}
                    </p>
                  );
                }

                return filteredChats.map((chat, idx) => (
                  <div key={chat._id || chat.convoId || idx} className="relative group mb-0.5">
                    <AnimatePresence>
                      {editingChatId === chat._id ? (
                        <div ref={reNameRef} className="px-2 py-1">
                          <input
                            type="text"
                            value={newChatName}
                            onChange={(e) => setNewChatName(e.target.value)}
                            autoFocus
                            onKeyDown={async (e) => {
                              if (e.key === "Enter") await handleEditAiChatName(chat);
                              if (e.key === "Escape") setEditingChatId(null);
                            }}
                            className="rename-input"
                            placeholder="Enter new name..."
                          />
                        </div>
                      ) : (
                        <Link
                          href={`/ask-doubt?convoId=${chat.convoId}`}
                          onClick={() => setSelectedConvoId(chat.convoId)}
                          className={`chat-hist-item ${selectedConvoId === chat.convoId ? "selected" : ""}`}
                          title={chat.name || "New Chat"}
                        >
                          {chat.name || "New Chat"}
                        </Link>
                      )}
                    </AnimatePresence>

                    {chat.priority === "high" && (
                      <div className="absolute top-[30%] right-7 text-[#A09B92]" title="Pinned">
                        <TiPinOutline size={13} fill="currentColor" />
                      </div>
                    )}

                    {/* 3-dot menu */}
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        setMenuOpenId((prev) => prev === chat._id ? null : chat._id);
                      }}
                      className="absolute top-[20%] right-1 p-1 rounded hover:bg-[#E8E2D6] bg-transparent border-none cursor-pointer text-[#A09B92] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <EllipsisVertical size={14} />
                    </button>

                    {menuOpenId === chat._id && (
                      <div ref={menuRef} className="ctx-menu absolute right-1 top-7 z-10">
                        <button
                          onClick={() => { setEditingChatId(chat._id); setNewChatName(chat.name || ""); setMenuOpenId(null); }}
                          className="ctx-btn"
                        >
                          <Edit size={13} /> Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => setChatToDelete(chat)}
                          className="ctx-btn danger"
                        >
                          <Trash2 size={13} /> Delete
                        </button>
                        {chat.priority === "high" ? (
                          <button onClick={() => handleTogglePinAiChat(chat, false)} className="ctx-btn">
                            <RiUnpinLine size={15} /> Unpin
                          </button>
                        ) : (
                          <button onClick={() => handleTogglePinAiChat(chat, true)} className="ctx-btn">
                            <Pin size={13} /> Pin to top
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveChat(chat)}
                          className="ctx-btn"
                        >
                          {chat.archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}
                          {chat.archived ? "Unarchive" : "Archive"}
                        </button>
                      </div>
                    )}
                  </div>
                ));
              })()}

              {/* Collapsible Study PDFs Vault */}
              <div className="mt-3 pt-2 border-t border-[#E8E2D6]">
                <button
                  type="button"
                  onClick={handleToggleVault}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[11px] font-medium text-[#5C6B5C] hover:bg-[#EDE7DA] bg-transparent border-none cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <FolderOpen size={13} />
                    My Study PDFs
                  </span>
                  <ChevronDown
                    size={12}
                    className={`transition-transform ${showVault ? "rotate-180" : ""}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {showVault && (
                    <motion.div
                      key="study-pdf-vault"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="mt-1 space-y-1 px-1 pb-1 overflow-hidden"
                    >
                      {loadingVault ? (
                        <p className="text-[11px] text-[#A09B92] px-2 py-1">Loading vault…</p>
                      ) : vaultDocs.length === 0 ? (
                        <p className="text-[11px] text-[#A09B92] px-2 py-1">
                          Attach a PDF or .txt note in any chat to save it here.
                        </p>
                      ) : (
                        vaultDocs.map((doc) => {
                          const alreadyAttached = studyDocs.some((d) => d.fileName === doc.fileName);
                          return (
                            <div
                              key={doc.id}
                              className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-[#F3EDE1]/70 hover:bg-[#EDE7DA] border border-[#E8E2D6] hover:border-[#7A8F6F] text-[11px] transition-colors duration-150"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-medium text-[#1C1F1A]" title={doc.fileName}>
                                  {doc.fileName}
                                </p>
                                <p className="text-[10px] text-[#A09B92]">{doc.pageCount}p</p>
                              </div>
                              <button
                                type="button"
                                disabled={alreadyAttached || reusingDocId === doc.id}
                                onClick={() => handleReuseVaultDoc(doc)}
                                className={`text-[10px] px-2 py-0.5 rounded-md border flex-shrink-0 cursor-pointer transition-colors duration-150 ${
                                  alreadyAttached
                                    ? "bg-[#EDF2EC] text-[#5C6B5C] border-[#B8C7B4] cursor-default"
                                    : "bg-[#FDFAF5] text-[#3A4A3A] border-[#D6CFBF] hover:bg-[#EDE7DA] hover:border-[#7A8F6F]"
                                }`}
                              >
                                {reusingDocId === doc.id ? "…" : alreadyAttached ? "Added" : "Reuse"}
                              </button>
                            </div>
                          );
                        })
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            )}

            {/* Focus Timer + Study Deck + Status & Logout Footer */}
            <SidebarProductivityFooter
              user={user}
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

          {/* ─── DELETE CHAT MODAL ─── */}
          <AnimatePresence>
            {chatToDelete && (
              <motion.div
                key="deleteConfirmAi"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 bg-black/30 backdrop-blur-[2px] flex justify-center items-center z-[999]"
              >
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="bg-[#FDFAF5] rounded-xl border border-[#D6CFBF] shadow-xl w-[90%] max-w-sm p-6 text-center"
                >
                  <h2 className="serif text-[1.15rem] text-[#1C1F1A] mb-2">Delete this chat?</h2>
                  <p className="text-sm text-[#7A7568] mb-6 leading-relaxed">This will permanently delete the chat and all related data.</p>
                  <div className="flex justify-center gap-3">
                    <button
                      onClick={() => setChatToDelete(null)}
                      className="px-4 py-2 rounded-lg border border-[#D6CFBF] bg-[#F3EDE1] text-sm text-[#4A4540] hover:bg-[#EDE7DA] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => { handleDeleteAiChat(chatToDelete); setChatToDelete(null); }}
                      className="px-4 py-2 rounded-lg bg-[#B94040] text-white text-sm hover:bg-[#9A3333] transition cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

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
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="lg:hidden w-8 h-8 flex items-center justify-center rounded-md border border-[#D6CFBF] bg-transparent cursor-pointer text-[#7A7568] hover:bg-[#EDE7DA] transition-colors"
                >
                  {isSidebarOpen ? <X size={15} /> : <Menu size={15} />}
                </button>
                <Lightbulb size={15} className="text-[#5C6B5C]" />
                <h1 className="serif text-[1.2rem] text-[#1C1F1A] tracking-tight">AI Chatbot</h1>
              </div>

              <div className="flex items-center gap-2">
                {convoId != "Temporary Chat" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowStudyTools(true)}
                      title="Quiz & Flashcards"
                      className="flex items-center gap-1.5 border border-[#D6CFBF] rounded-lg px-2.5 py-1.5 text-sm text-[#3A4A3A] hover:bg-[#EDE7DA] transition-colors bg-[#FDFAF5] cursor-pointer"
                    >
                      <GraduationCap size={14} />
                      <span className="hidden md:inline text-xs font-medium">Study</span>
                    </button>

                    <div className="relative" ref={headerExportMenuRef}>
                      <button
                        type="button"
                        onClick={() => setShowHeaderExportMenu((prev) => !prev)}
                        className="flex items-center gap-1.5 border border-[#D6CFBF] rounded-lg px-2.5 py-1.5 text-sm text-[#7A7568] hover:bg-[#EDE7DA] hover:text-[#1C1F1A] transition-colors bg-[#FDFAF5] cursor-pointer"
                        title="Share or export conversation"
                      >
                        <Share2 size={14} />
                        <span className="hidden sm:inline text-xs font-medium">Share</span>
                        <ChevronDown
                          size={12}
                          className={`transition-transform ${showHeaderExportMenu ? "rotate-180" : ""}`}
                        />
                      </button>

                      <AnimatePresence>
                        {showHeaderExportMenu && (
                          <motion.div
                            key="header-export-menu"
                            initial={{ opacity: 0, y: -4, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4, scale: 0.97 }}
                            transition={{ duration: 0.15, ease: "easeOut" }}
                            className="ctx-menu absolute right-0 top-full mt-1.5 z-40 !w-44 p-1"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderExportMenu(false);
                                setShowShare(true);
                              }}
                              className="ctx-btn rounded-md"
                            >
                              <Share size={13} /> Share with friend
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderExportMenu(false);
                                handleExportMarkdown();
                              }}
                              className="ctx-btn rounded-md"
                            >
                              <Download size={13} /> Export Markdown
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowHeaderExportMenu(false);
                                handleExportPrintPdf();
                              }}
                              className="ctx-btn rounded-md"
                            >
                              <FileText size={13} /> Print / Save PDF
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </>
                )}
                <ThemeToggle />
                <button
                  type="button"
                  onClick={() => {
                    setShowInChatSearch((prev) => !prev);
                    setActiveMatchPos(0);
                    setTimeout(() => inChatSearchInputRef.current?.focus(), 60);
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${
                    showInChatSearch
                      ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                      : "bg-[#FDFAF5] border-[#D6CFBF] text-[#7A7568] hover:text-[#1C1F1A]"
                  }`}
                  title="Find in this chat"
                >
                  <Search size={13} />
                  <span className="hidden md:inline">Find</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent("open-global-search"))}
                  className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#7A7568] hover:text-[#1C1F1A] hover:border-[#7A8F6F] transition cursor-pointer"
                  title="Search messages (Ctrl+K)"
                >
                  <Search size={13} />
                  <kbd className="text-[10px] px-1 rounded bg-[#F3EDE1] border border-[#E8E2D6]">Ctrl+K</kbd>
                </button>
                <NotificationBell />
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

            <ShareChatModal
              open={showShare}
              onClose={() => setShowShare(false)}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              setSelectedUser={setSelectedUser}
              shareMessage={shareMessage}
              setShareMessage={setShareMessage}
              convoId={convoId}
              userAiChats={user_ai_chats}
              isTogglingPublic={isTogglingPublic}
              handleTogglePublicShare={handleTogglePublicShare}
              handleSendShare={handleSendShare}
            />

            {/* ─── SHARED CONFIRMATION ─── */}
            {shared && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px] p-4">
                <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl p-6 max-w-sm w-full text-center flex flex-col items-center gap-4">
                  <p className="serif text-[1.3rem] text-[#1C1F1A]">Chat shared!</p>
                  <video src="/confirmation1.mp4" autoPlay loop muted className="w-44 h-44 object-cover rounded-xl" />
                  <button
                    onClick={() => setShared(false)}
                    className="bg-[#3A4A3A] text-[#FDFAF5] px-7 py-2.5 rounded-lg text-sm hover:bg-[#1C1F1A] transition cursor-pointer border-none"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}

            {/* ─── CHAT BODY + RIGHT PREVIEW PANE ─── */}
            <main className="flex-1 relative min-h-0 overflow-hidden flex">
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

                {/* Messages */}
                <div className="relative flex-1 min-h-0 flex flex-col">
                  <div
                    ref={messagesContainerRef}
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      setShowJumpToBottom(el.scrollHeight - el.scrollTop - el.clientHeight > 220);
                      promptStepper.handleContainerScroll();
                    }}
                    className="thin-scroll flex-1 overflow-y-auto px-4 md:px-6 py-5 space-y-4"
                  >
                  {hasOlderMessages && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={loadOlderMessages}
                        disabled={loadingOlder}
                        className="px-3 py-1 rounded-full bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#5C6B5C] hover:bg-[#EDE7DA] transition cursor-pointer disabled:opacity-50"
                      >
                        {loadingOlder ? "Loading older messages..." : "Load earlier messages"}
                      </button>
                    </div>
                  )}
                  {messages.length <= 1 && messages[0]?.role === "system" && (
                    <div className="max-w-2xl mx-auto pt-4 pb-2">
                      <p className="text-xs uppercase tracking-[0.08em] text-[#A09B92] mb-3 flex items-center gap-1.5">
                        <Sparkles size={12} /> Try a starter prompt
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {STARTER_PROMPTS.map((tpl) => (
                          <button
                            key={tpl.title}
                            type="button"
                            onClick={() => {
                              if (tpl.mode) setAiMode(tpl.mode);
                              setInput(tpl.text);
                              inputRef.current?.focus();
                            }}
                            className="text-left p-3 rounded-xl bg-[#FDFAF5] border border-[#D6CFBF] hover:border-[#5C6B5C] hover:bg-[#EDE7DA]/60 transition cursor-pointer"
                          >
                            <p className="text-xs font-medium text-[#1C1F1A] mb-0.5">{tpl.title}</p>
                            <p className="text-[11px] text-[#7A7568] line-clamp-2">{tpl.text}</p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {messages.map((msg, index) => (
                    <div
                      key={msg.id || index}
                      data-ai-msg-idx={index}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div className={`px-4 py-3 break-words ${
                        msg.role === "user"
                          ? "bubble-user max-w-[70%] sm:max-w-md"
                          : "bubble-ai max-w-[90%] sm:max-w-2xl overflow-x-auto"
                      } ${
                        inChatMatches[activeMatchPos] === index ||
                        promptStepper.highlightedIdx === index
                          ? "ring-2 ring-[#5C6B5C] ring-offset-2"
                          : ""
                      }`}>

                        {/* Sender label */}
                        <div className={`text-[0.68rem] font-medium mb-1.5 tracking-wide ${
                          msg.role === "user" ? "text-right text-[#FDFAF5]/60" : "text-left text-[#A09B92]"
                        }`}>
                          {msg.role === "user" ? msg.senderName : "ChatterlyAI"}
                        </div>

                        {msg.replyTo?.text && (
                          <div className={`mb-2 px-2.5 py-1.5 rounded-lg border-l-2 text-xs overflow-hidden max-w-full ${
                            msg.role === "user"
                              ? "bg-[#FDFAF5]/10 border-[#FDFAF5]/40 text-[#FDFAF5]/85"
                              : "bg-[#F3EDE1] border-[#5C6B5C] text-[#4A4540]"
                          }`}>
                            <p className="font-medium text-[10px] opacity-75 truncate">{msg.replyTo.senderName}</p>
                            <p className="truncate">{msg.replyTo.text}</p>
                          </div>
                        )}

                        <div className="markdown-content text-sm overflow-x-hidden">
                          <div className="min-w-full">
                            {editingIndex === (msg.id ?? index) ? (
                              <div className="space-y-2">
                                <textarea
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  className="w-full p-2 border border-[#D6CFBF] rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-[#5C6B5C]/30 bg-[#FDFAF5] text-[#1C1F1A] text-sm"
                                  rows={2}
                                />
                                <div className="flex justify-end gap-3 text-xs">
                                  <button onClick={confirmEditMessage} className="text-[#5C6B5C] hover:text-[#3A4A3A] font-medium bg-transparent border-none cursor-pointer">Send</button>
                                  <button onClick={() => { setEditingIndex(null); setEditingText(""); }} className="text-[#A09B92] hover:text-[#1C1F1A] font-medium bg-transparent border-none cursor-pointer">Cancel</button>
                                </div>
                              </div>
                            ) : msg.isImg ? (
                              <div className={`max-w-xs bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-2 flex flex-col gap-2 ${msg.role === "user" ? "self-end" : "self-start"}`}>
                                <img
                                  src={msg.imageUrl}
                                  alt="Generated"
                                  className="w-full h-auto rounded-lg object-cover cursor-pointer"
                                  onClick={() => setFullscreenImage(msg.imageUrl)}
                                />
                                <div className="flex items-center justify-between px-1">
                                  <button
                                    onClick={async () => {
                                      try {
                                        const res = await fetch(msg.imageUrl);
                                        const blob = await res.blob();
                                        const url = window.URL.createObjectURL(blob);
                                        const a = document.createElement("a");
                                        a.href = url; a.download = "generated.png"; a.click();
                                        window.URL.revokeObjectURL(url);
                                      } catch (err) { console.error("Download failed", err); }
                                    }}
                                    className="msg-action text-[#5C6B5C]"
                                  >
                                    Download
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <MarkdownRenderer
                                content={msg.text}
                                isMe={msg.role === "user"}
                                onCitationClick={handleOpenCitation}
                                onOpenPreview={(payload) => setActivePreview(payload)}
                                streaming={Boolean(streamingMsgId && msg.id === streamingMsgId)}
                              />
                            )}

                            {fullscreenImage && (
                              <div
                                className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50"
                                onClick={() => setFullscreenImage(null)}
                              >
                                <img src={fullscreenImage} className="max-w-[90%] max-h-[90%] rounded-xl shadow-2xl" />
                              </div>
                            )}
                          </div>

                          {/* Message actions */}
                          {msg.text && msg.id !== streamingMsgId && (
                            <div className={`flex gap-3 items-center mt-2 flex-wrap ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                              {msg.role === "user" && (
                                <>
                                  <button onClick={() => setReplyingTo({ messageId: msg.id, senderName: msg.senderName || "You", text: msg.text })} className="msg-action"><Reply size={11} /> Reply</button>
                                  <button onClick={() => handleCopy(msg.text)} className="msg-action"><FaCopy size={11} /> Copy</button>
                                  <button onClick={() => handleEditMessage(msg.id)} className="msg-action"><RiEditLine size={12} /> Edit</button>
                                  <button onClick={() => setConfirmDelete({ show: true, id: msg.id })} className="msg-action danger"><MdDelete size={13} /> Delete</button>
                                </>
                              )}
                              {msg.role !== "user" && !msg.isImg && (
                                <>
                                  <button onClick={() => setReplyingTo({ messageId: msg.id, senderName: "ChatterlyAI", text: msg.text })} className="msg-action"><Reply size={11} /> Reply</button>
                                  <button onClick={() => handleCopy(msg.text)} className="msg-action"><FaCopy size={11} /> Copy</button>
                                  <button onClick={() => sendToWhatsApp(msg.text)} className="msg-action" style={{ color: "#2A6B3A" }}><FaWhatsapp size={12} /> WhatsApp</button>
                                  <button onClick={() => sendToGmail(msg.text)} className="msg-action">
                                    <img src="/gmail.png" alt="Gmail" style={{ width: 12, height: 12 }} /> Gmail
                                  </button>
                                  <button onClick={() => speakText(msg.text)} className="msg-action" style={{ color: "#5C6B5C" }}>
                                    {isSpeaking ? (isPaused ? <FaPlay size={11} /> : <FaPause size={11} />) : <FaVolumeUp size={11} />}
                                    {isPaused ? " Resume" : isSpeaking ? " Pause" : " Play"}
                                  </button>
                                </>
                              )}
                              {msg.id && !String(msg.id).startsWith("temp-") && msg.role !== "system" && (
                                <>
                                  {msg.role !== "user" && !msg.isImg && (
                                    <button
                                      type="button"
                                      onClick={() => handleRegenerateAi(index)}
                                      className="msg-action"
                                      title="Regenerate answer"
                                    >
                                      <RefreshCw size={11} /> Regenerate
                                    </button>
                                  )}
                                  {msg.role !== "user" && !msg.isImg && (
                                    <button
                                      type="button"
                                      onClick={() => handleSaveQuickFlashcard(msg, index)}
                                      className="msg-action"
                                      title="Save Q&A to SM-2 Flashcards Deck"
                                    >
                                      <Brain size={11} />
                                      {savedFlashcardIds.has(String(msg.id || index))
                                        ? "Card saved"
                                        : "Make card"}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleForkConversation(msg.id)}
                                    className="msg-action"
                                    title="Branch into new conversation from here"
                                  >
                                    <GitBranch size={11} /> Fork
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setForwardTarget({
                                        text: msg.text,
                                        senderLabel: msg.role === "user" ? "You" : "ChatterlyAI",
                                      })
                                    }
                                    className="msg-action"
                                  >
                                    <Forward size={11} /> Forward
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBookmark(msg)}
                                    className="msg-action"
                                  >
                                    <Bookmark
                                      size={11}
                                      fill={bookmarkedIds.has(String(msg.id)) ? "currentColor" : "none"}
                                    />
                                    {bookmarkedIds.has(String(msg.id)) ? "Saved" : "Save"}
                                  </button>
                                </>
                              )}
                              {msg.id && !String(msg.id).startsWith("temp-") && msg.role !== "system" && (
                                <div className="relative inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setReactPickerId((prev) => (prev === msg.id ? null : msg.id))}
                                    className="msg-action"
                                  >
                                    + React
                                  </button>
                                  {reactPickerId === msg.id && (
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
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}

                  {(loading || streamingMsgId) && (
                    <div className="flex flex-wrap justify-start items-center gap-3">
                      {!(streamingMsgId && messages.some((m) => m.id === streamingMsgId && m.text)) && (
                        <div className="bubble-ai px-4 py-2.5 text-sm text-[#A09B92] flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#5C6B5C] animate-bounce" style={{ animationDelay: "0ms" }} />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#5C6B5C] animate-bounce" style={{ animationDelay: "150ms" }} />
                          <span className="w-1.5 h-1.5 rounded-full bg-[#5C6B5C] animate-bounce" style={{ animationDelay: "300ms" }} />
                          {isWakingServer && (
                            <span className="text-xs text-[#7A7568] ml-1">
                              Waking AI server…
                            </span>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={stopAiGeneration}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#FCEAEA] text-[#B94040] border border-[#F5CACA] text-xs cursor-pointer"
                      >
                        <Square size={10} fill="currentColor" /> Stop generating
                      </button>
                    </div>
                  )}
                  {(error || failedSendInfo) && (
                    <div className="flex items-center gap-3 text-sm text-[#B94040] px-2">
                      <span>{error || "Message failed to send."}</span>
                      {failedSendInfo?.userMessageId && (
                        <button
                          type="button"
                          onClick={handleRetryFailedAi}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer hover:bg-[#1C1F1A] transition"
                        >
                          <RefreshCw size={11} /> Retry
                        </button>
                      )}
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {(showJumpToBottom || promptStepper.promptCount > 0) && (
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
                      loadingOlder={loadingOlder}
                      onPrev={promptStepper.stepPrev}
                      onNext={promptStepper.stepNext}
                    />
                  </div>
                )}
              </div>

                {/* ─── INPUT BAR (UNIFIED MODERN COMPOSER) ─── */}
                <div className="flex-shrink-0 bg-[#F3EDE1]/95 backdrop-blur-lg border-t border-[#D6CFBF] px-3 sm:px-5 py-3 z-20">
                  <div className="max-w-4xl mx-auto">
                    <input
                      ref={studyDocInputRef}
                      type="file"
                      accept=".pdf,.txt,.md"
                      onChange={handleAttachStudyFile}
                      className="hidden"
                    />

                    <div
                      ref={composerMenuRef}
                      className="rounded-2xl border border-[#D6CFBF] bg-[#FDFAF5] shadow-[0_2px_14px_rgba(28,31,26,0.06)] focus-within:border-[#5C6B5C] focus-within:shadow-[0_0_0_3px_rgba(92,107,92,0.12)] transition-all"
                    >
                      {/* Top Attachments & Reply Context Strip */}
                      {(studyDocs.length > 0 || replyingTo) && (
                        <div className="px-3.5 pt-2.5 pb-2 border-b border-[#E8E2D6] space-y-2">
                          {replyingTo && (
                            <div className="px-2.5 py-1.5 rounded-xl bg-[#F3EDE1] border border-[#D6CFBF] flex items-center justify-between gap-2 text-xs overflow-hidden">
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-[#3A4A3A] truncate">
                                  Replying to {replyingTo.senderName}
                                </p>
                                <p className="text-[#7A7568] truncate">{replyingTo.text}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setReplyingTo(null)}
                                className="flex-shrink-0 text-[#A09B92] hover:text-[#1C1F1A] bg-transparent border-none cursor-pointer p-0.5"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          )}

                          {studyDocs.length > 0 && (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {studyDocs.map((d) => (
                                <span
                                  key={d.id}
                                  className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-lg bg-[#EDF2EC] border border-[#B8C7B4] text-[#3A4A3A]"
                                >
                                  <FileText size={11} className="flex-shrink-0" />
                                  <span className="truncate max-w-[200px]">{d.fileName}</span>
                                  <span className="text-[10px] opacity-75">({d.pageCount}p)</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveStudyDoc(d.id)}
                                    className="bg-transparent border-none text-[#7A7568] hover:text-[#B94040] cursor-pointer p-0 leading-none"
                                    title="Remove study document"
                                  >
                                    <X size={11} />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Borderless Auto-Growing Textarea */}
                      <textarea
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onInput={(e) => {
                          e.target.style.height = "auto";
                          e.target.style.height = `${Math.min(180, e.target.scrollHeight)}px`;
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSubmit();
                            if (inputRef.current) inputRef.current.style.height = "auto";
                          }
                        }}
                        placeholder="Ask anything… type /img for images, Shift+Enter for new line"
                        rows={1}
                        className="w-full resize-none bg-transparent border-0 outline-none px-4 pt-3 pb-1.5 text-[0.9rem] text-[#1C1F1A] placeholder:text-[#A09B92] min-h-[44px] max-h-[180px] leading-relaxed"
                      />

                      {/* Unified Bottom Toolbar */}
                      <div className="px-2.5 pb-2.5 pt-1 flex items-center justify-between gap-2 relative">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Attach Study PDF/Notes */}
                          <button
                            type="button"
                            disabled={uploadingDoc}
                            onClick={() => studyDocInputRef.current?.click()}
                            title="Attach PDF or Lecture Notes (.pdf, .txt, .md) for Q&A with page citations"
                            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border border-[#E8E2D6] bg-[#F3EDE1]/70 hover:bg-[#EDE7DA] text-[#5C6B5C] text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-50"
                          >
                            <Paperclip size={13} />
                            <span className="hidden sm:inline">
                              {uploadingDoc ? "Indexing…" : "Attach"}
                            </span>
                          </button>

                          {/* Compact Mode Selector Dropdown */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenComposerMenu((prev) => (prev === "mode" ? null : "mode"))
                              }
                              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
                                aiMode !== "general"
                                  ? "bg-[#EDF2EC] border-[#B8C7B4] text-[#3A4A3A]"
                                  : "bg-[#F3EDE1]/70 border-[#E8E2D6] text-[#5C6B5C] hover:bg-[#EDE7DA]"
                              }`}
                            >
                              <SlidersHorizontal size={12} />
                              <span>{allAiModes.find((m) => m.id === aiMode)?.label || "General"}</span>
                              <ChevronDown
                                size={11}
                                className={`transition-transform ${openComposerMenu === "mode" ? "rotate-180" : ""}`}
                              />
                            </button>

                            <AnimatePresence>
                              {openComposerMenu === "mode" && (
                                <motion.div
                                  key="mode-popover"
                                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                  transition={{ duration: 0.15, ease: "easeOut" }}
                                  className="absolute left-0 bottom-full mb-2 w-56 max-w-[calc(100vw-3rem)] rounded-xl border border-[#D6CFBF] bg-[#FDFAF5] shadow-xl p-1.5 z-40"
                                >
                                  <p className="text-[10px] uppercase tracking-wider text-[#A09B92] px-2.5 py-1">
                                    Persona &amp; Mode
                                  </p>
                                  <div className="max-h-52 overflow-y-auto thin-scroll space-y-0.5">
                                    {allAiModes.map((m) => {
                                      const isCustom = String(m.id).startsWith("custom-");
                                      const isActive = aiMode === m.id;
                                      return (
                                        <div key={m.id} className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setAiMode(m.id);
                                              setOpenComposerMenu(null);
                                            }}
                                            className={`flex-1 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs border-none cursor-pointer text-left transition-colors duration-150 ${
                                              isActive
                                                ? "bg-[#3A4A3A] text-[#FDFAF5] font-medium"
                                                : "bg-transparent text-[#4A4540] hover:bg-[#EDE7DA] hover:text-[#1C1F1A]"
                                            }`}
                                          >
                                            <span className="truncate">{m.label}</span>
                                            {isActive && <Check size={12} />}
                                          </button>
                                          {isCustom && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteCustomMode(m.id)}
                                              className="p-1.5 rounded-md text-[#A09B92] hover:text-[#B94040] hover:bg-[#FCEAEA] bg-transparent border-none cursor-pointer transition-colors duration-150"
                                              title="Delete custom mode"
                                            >
                                              <Trash2 size={12} />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                  <div className="h-px bg-[#E8E2D6] my-1.5" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenComposerMenu(null);
                                      setShowNewModeModal(true);
                                    }}
                                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[#5C6B5C] hover:bg-[#EDE7DA] hover:text-[#1C1F1A] bg-transparent border-none cursor-pointer transition-colors duration-150"
                                  >
                                    <Plus size={12} /> New Custom Mode
                                  </button>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {/* Compact AI Coach / Crew Dropdown */}
                          <div className="relative">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenComposerMenu((prev) => (prev === "coach" ? null : "coach"))
                              }
                              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors ${
                                crewMode !== "normal"
                                  ? "bg-[#3A4A3A] border-[#3A4A3A] text-[#FDFAF5]"
                                  : "bg-[#F3EDE1]/70 border-[#E8E2D6] text-[#5C6B5C] hover:bg-[#EDE7DA]"
                              }`}
                            >
                              {crewMode === "debate" ? (
                                <Swords size={12} />
                              ) : crewMode === "interview" ? (
                                <Award size={12} />
                              ) : (
                                <Bot size={12} />
                              )}
                              <span>
                                {crewMode === "debate"
                                  ? "Agent Debate"
                                  : crewMode === "interview"
                                  ? "Mock Interview"
                                  : "Standard"}
                              </span>
                              <ChevronDown
                                size={11}
                                className={`transition-transform ${openComposerMenu === "coach" ? "rotate-180" : ""}`}
                              />
                            </button>

                            <AnimatePresence>
                              {openComposerMenu === "coach" && (
                                <motion.div
                                  key="coach-popover"
                                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                  animate={{ opacity: 1, y: 0, scale: 1 }}
                                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                                  transition={{ duration: 0.15, ease: "easeOut" }}
                                  className="absolute right-0 sm:left-0 sm:right-auto bottom-full mb-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#D6CFBF] bg-[#FDFAF5] shadow-xl p-1.5 z-40 space-y-0.5"
                                >
                                  <p className="text-[10px] uppercase tracking-wider text-[#A09B92] px-2.5 py-1">
                                    Reasoning Style
                                  </p>
                                  {[
                                    {
                                      id: "normal",
                                      label: "Standard AI",
                                      desc: "Fast direct answer & code help",
                                      Icon: Bot,
                                    },
                                    {
                                      id: "debate",
                                      label: "Agent Debate",
                                      desc: "Pro/con perspectives + synthesis",
                                      Icon: Swords,
                                    },
                                    {
                                      id: "interview",
                                      label: "Mock Interview",
                                      desc: "Follow-up questions + score rubric",
                                      Icon: Award,
                                    },
                                  ].map(({ id, label, desc, Icon }) => {
                                    const isActive = crewMode === id;
                                    return (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => {
                                          setCrewMode(id);
                                          setOpenComposerMenu(null);
                                        }}
                                        className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg border-none cursor-pointer text-left transition-colors duration-150 ${
                                          isActive
                                            ? "bg-[#3A4A3A] text-[#FDFAF5]"
                                            : "bg-transparent text-[#1C1F1A] hover:bg-[#EDE7DA]"
                                        }`}
                                      >
                                        <Icon size={14} className="mt-0.5 flex-shrink-0" />
                                        <div className="min-w-0 flex-1">
                                          <p className="text-xs font-medium leading-tight">{label}</p>
                                          <p className={`text-[10px] mt-0.5 ${isActive ? "text-[#D6CFBF]" : "text-[#7A7568]"}`}>
                                            {desc}
                                          </p>
                                        </div>
                                        {isActive && <Check size={12} className="mt-0.5 flex-shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>

                          {crewMode === "interview" && messages.length > 1 && (
                            <button
                              type="button"
                              onClick={handleScoreMockInterview}
                              disabled={scoringInterview}
                              className="h-8 text-[11px] px-2.5 rounded-xl bg-[#EDF2EC] text-[#3A4A3A] border border-[#B8C7B4] cursor-pointer whitespace-nowrap font-medium disabled:opacity-50"
                            >
                              {scoringInterview ? "Scoring…" : "Score Answer"}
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
                            onClick={handleSubmit}
                            disabled={loading || !input.trim()}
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
                  </div>
                  <p className="text-[0.68rem] text-[#C4BDB0] text-center mt-1.5">
                    ChatterlyAI can make mistakes. Check important info.
                  </p>
                </div>
              </div>

              {/* ─── DELETE MESSAGE MODAL ─── */}
              {confirmDelete.show && (
                <div className="fixed inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[2px] z-50">
                  <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl shadow-xl p-5 w-[90%] max-w-sm">
                    <h2 className="serif text-[1.1rem] text-[#1C1F1A] mb-2">Delete this message?</h2>
                    <p className="text-sm text-[#7A7568] mb-5 leading-relaxed">This will permanently remove the message and its AI response.</p>
                    <div className="flex justify-end gap-2 text-sm">
                      <button
                        onClick={() => setConfirmDelete({ show: false, id: null })}
                        className="px-4 py-2 rounded-lg border border-[#D6CFBF] text-[#4A4540] hover:bg-[#EDE7DA] transition cursor-pointer bg-transparent"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => { handleDeleteMessage(confirmDelete.id); setConfirmDelete({ show: false, id: null }); }}
                        className="px-4 py-2 rounded-lg bg-[#B94040] text-white hover:bg-[#9A3333] transition cursor-pointer border-none"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <ProgramPreviewPanel
                preview={activePreview}
                desktopWidth={isPreviewDesktop ? previewPaneWidth : null}
                isResizing={isResizingPreview}
                onResizeStart={handlePreviewResizeStart}
                onResetWidth={handleResetPreviewWidth}
                onClose={() => setActivePreview(null)}
              />
            </main>
          </div>
        </div>
        <StudyToolsModal
          open={showStudyTools}
          convoId={convoId}
          deckName={
            user_ai_chats.find((c) => c.convoId === convoId)?.name ||
            "AI Study Deck"
          }
          onClose={() => setShowStudyTools(false)}
        />
        {citationPreview && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
            onClick={() => setCitationPreview(null)}
          >
            <div
              className="w-full max-w-lg max-h-[75vh] flex flex-col bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 bg-[#F3EDE1] border-b border-[#E8E2D6]">
                <span className="text-xs font-semibold text-[#3A4A3A] flex items-center gap-1.5">
                  <FileText size={13} />
                  {citationPreview.fileName} · Page {citationPreview.pageNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setCitationPreview(null)}
                  className="p-1 bg-transparent border-none text-[#7A7568] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="p-4 overflow-y-auto text-xs sm:text-sm leading-relaxed text-[#1C1F1A] whitespace-pre-wrap">
                {citationPreview.text}
              </div>
            </div>
          </div>
        )}
        <ForwardMessageModal
          open={Boolean(forwardTarget)}
          messageText={forwardTarget?.text || ""}
          senderLabel={forwardTarget?.senderLabel}
          onClose={() => setForwardTarget(null)}
        />
        {showNewModeModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-[2px] p-4"
            onClick={() => setShowNewModeModal(false)}
          >
            <div
              className="w-full max-w-sm bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl shadow-xl p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="serif text-[1.1rem] text-[#1C1F1A] mb-3">
                New Custom AI Mode
              </h3>
              <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1">
                Mode Name
              </label>
              <input
                type="text"
                value={newModeLabel}
                onChange={(e) => setNewModeLabel(e.target.value)}
                placeholder="e.g. DSA Interviewer"
                className="modal-input mb-3"
              />
              <label className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1">
                System Instruction
              </label>
              <textarea
                rows={3}
                value={newModePrefix}
                onChange={(e) => setNewModePrefix(e.target.value)}
                placeholder="Ask guiding questions and give Big-O analysis…"
                className="modal-input mb-4"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModeModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-[#D6CFBF] text-xs text-[#7A7568] bg-transparent cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreateCustomMode}
                  className="px-3.5 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer"
                >
                  Save Mode
                </button>
              </div>
            </div>
          </div>
        )}
        <GlobalSearchModal />
      </>
    </Suspense>
  );
}