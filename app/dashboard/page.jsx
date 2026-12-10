// Dashoard Page
"use client";

import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Search,
  Bell,
  User,
  Sparkles,
  LogOut,
  Menu,
  X,
  Clock,
  TrendingUp,
  MessageCircle,
  Lightbulb,
  LayoutDashboard,
  MessageCircleMore,
  ChevronRight,
  Users,
  Bookmark,
  Trash2,
  Copy,
  Tag,
  PanelLeftClose,
  PanelLeftOpen,
  Flame,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSession } from "next-auth/react";
import { toast } from "sonner";
import NotificationBell from "@/components/NotificationBell";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import ThemeToggle from "@/components/ThemeToggle";
import ActivityChart from "@/components/dashboard/ActivityChart";
import StudyMasteryPanel from "@/components/dashboard/StudyMasteryPanel";
import ResizeHandle from "@/components/ResizeHandle";
import SidebarProductivityFooter from "@/components/SidebarProductivityFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useSidebarLayout } from "@/hooks/useSidebarLayout";
import { copyToClipboard } from "@/lib/clipboard";
import { performLogout } from "@/lib/client-logout";
import {
  cachedFetchJson,
  getCachedUserIdentity,
  invalidateClientCache,
  setCachedUserIdentity,
  setUiHintCookie,
} from "@/lib/client-cache";

export default function Dashboard() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [searchFriend, setSearchFriend] = useState("");
  const [searchChat, setSearchChat] = useState("");
  const [user, setUser] = useState({ name: "" });
  const [userEmail, setUserEmail] = useState("");
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("friends");
  const [messageQuery, setMessageQuery] = useState("");
  const [messageResults, setMessageResults] = useState({ aiResults: [], friendResults: [] });
  const [isSearchingMessages, setIsSearchingMessages] = useState(false);
  const sidebarRef = useRef(null);
  const {
    sidebarWidth,
    collapsed: sidebarCollapsed,
    isDesktop: isSidebarDesktop,
    isDragging: isResizingSidebar,
    toggleCollapsed: toggleSidebarCollapsed,
    handleResizeStart: handleSidebarResizeStart,
    handleResetWidth: handleResetSidebarWidth,
  } = useSidebarLayout();
  useEffect(() => {
    setUiHintCookie({ lastRoute: "/dashboard" });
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
      }
    };
    fetchSessionAndAuth();
  }, []);

  const [friends, setFriends] = useState([]);
  const [aiChats, setAiChats] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [selectedTag, setSelectedTag] = useState("ALL");
  const [editingTagsChatId, setEditingTagsChatId] = useState(null);
  const [tagDraft, setTagDraft] = useState("");

  const loadAllLists = async (force = false) => {
    if (!userEmail) return;

    try {
      const [fOut, cOut, bOut, aOut] = await Promise.allSettled([
        cachedFetchJson(
          "friends",
          `/api/get-friends?email=${encodeURIComponent(userEmail)}`,
          {
            owner: userEmail,
            force,
            onRevalidated: (d) => setFriends(d?.friends || []),
          }
        ),
        cachedFetchJson("ai_chats", `/api/fetch-ai-chats`, {
          owner: userEmail,
          force,
          onRevalidated: (d) => setAiChats(d?.chats || []),
        }),
        cachedFetchJson("bookmarks", `/api/bookmarks`, {
          owner: userEmail,
          force,
          onRevalidated: (d) => setBookmarks(d?.bookmarks || []),
        }),
        cachedFetchJson("analytics", `/api/analytics`, {
          owner: userEmail,
          force,
          onRevalidated: (d) => {
            if (d && !d.message) setAnalytics(d);
          },
        }),
      ]);

      if (fOut.status === "fulfilled") setFriends(fOut.value?.data?.friends || []);
      if (cOut.status === "fulfilled") setAiChats(cOut.value?.data?.chats || []);
      if (bOut.status === "fulfilled") setBookmarks(bOut.value?.data?.bookmarks || []);
      if (aOut.status === "fulfilled") {
        const aData = aOut.value?.data;
        if (aData && !aData.message) setAnalytics(aData);
      }
    } catch (err) {
      console.error("Error loading lists:", err);
    }
  };

  const handleRemoveBookmark = async (id) => {
    try {
      const res = await fetch(`/api/bookmarks?id=${id}`, { method: "DELETE" });
      if (res.ok) {
        setBookmarks((prev) => prev.filter((b) => String(b._id) !== String(id)));
        invalidateClientCache("bookmarks", { owner: userEmail });
        toast.success("Removed saved note.");
      }
    } catch {
      toast.error("Could not remove note.");
    }
  };

  useEffect(() => {
    loadAllLists();
  }, [userEmail]);

  useEffect(() => {
    const q = messageQuery.trim();
    if (q.length < 2) {
      setMessageResults({ aiResults: [], friendResults: [] });
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearchingMessages(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = await res.json();
          setMessageResults({
            aiResults: data.aiResults || [],
            friendResults: data.friendResults || [],
          });
        }
      } catch {
        // ignore search errors
      } finally {
        setIsSearchingMessages(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [messageQuery]);

  const filteredFriends = friends.filter(
    (f) =>
      !f.archived &&
      (f.name || f.email).toLowerCase().includes(searchFriend.toLowerCase())
  );

  const allAiTags = Array.from(
    new Set(aiChats.flatMap((c) => (Array.isArray(c.tags) ? c.tags : [])))
  );

  const filteredAIChats = aiChats.filter((c) => {
    if (c.archived) return false;
    const matchesQuery = (c.name || c.convoId)
      .toLowerCase()
      .includes(searchChat.toLowerCase());
    const matchesTag =
      selectedTag === "ALL" ||
      (Array.isArray(c.tags) && c.tags.includes(selectedTag));
    return matchesQuery && matchesTag;
  });

  const handleSaveTags = async (chatId) => {
    const parsed = tagDraft
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      const res = await fetch("/api/chats/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chatId, tags: parsed }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAiChats((prev) =>
          prev.map((c) => (c._id === chatId ? { ...c, tags: data.tags } : c))
        );
        invalidateClientCache("ai_chats", { owner: userEmail });
        setEditingTagsChatId(null);
        setTagDraft("");
        toast.success("Tags updated.");
      }
    } catch {
      toast.error("Failed to save tags.");
    }
  };

  // handling the logout of a user
  const handleLogout = async () => {
    await performLogout();
  };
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
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
        * { box-sizing: border-box; }
        body { font-family: 'DM Sans', sans-serif; background: #F3EDE1; margin: 0; }
        .serif { font-family: 'Fraunces', serif; }

        /* Sidebar nav links */
        .nav-item {
          display: flex; align-items: center; gap: 10px;
          padding: 9px 12px; border-radius: 8px;
          font-size: 0.875rem; color: #7A7568;
          text-decoration: none; transition: background .15s, color .15s;
        }
        .nav-item:hover { background: #EDE7DA; color: #1C1F1A; }
        .nav-item.active { background: #EDE7DA; color: #1C1F1A; font-weight: 500; }

        /* Overlay */
        .sidebar-overlay {
          position: fixed; inset: 0; background: rgba(28,31,26,0.3);
          z-index: 40; display: none;
        }
        .sidebar-overlay.show { display: block; }

        /* Quick-action cards */
        .qa-card {
          display: flex; flex-direction: column; justify-content: space-between;
          border-radius: 12px; padding: 22px; text-decoration: none;
          border: 1.5px solid; transition: transform .18s, box-shadow .18s;
          cursor: pointer; position: relative; overflow: hidden; min-height: 130px;
        }
        .qa-card:hover { transform: translateY(-2px); box-shadow: 0 8px 24px rgba(0,0,0,0.09); }

        .qa-card-friends { background: #3A4A3A; border-color: #3A4A3A; color: #FDFAF5; }
        .qa-card-ai      { background: #FDFAF5; border-color: #D6CFBF; color: #1C1F1A; }

        .qa-icon {
          width: 38px; height: 38px; border-radius: 8px;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .qa-icon-friends { background: rgba(253,250,245,0.15); color: #FDFAF5; }
        .qa-icon-ai      { background: #EDE7DA; color: #5C6B5C; }

        /* Tabs */
        .tab-bar { display: flex; gap: 2px; background: #EDE7DA; border-radius: 8px; padding: 3px; width: fit-content; }
        .tab-btn {
          display: flex; align-items: center; gap: 7px;
          padding: 7px 18px; border-radius: 6px; border: none;
          font-size: 0.82rem; font-weight: 400; cursor: pointer;
          background: transparent; color: #7A7568; transition: background .15s, color .15s;
          font-family: 'DM Sans', sans-serif;
        }
        .tab-btn.active { background: #FDFAF5; color: #1C1F1A; font-weight: 500; box-shadow: 0 1px 3px rgba(0,0,0,0.07); }

        /* Search */
        .search-wrap { position: relative; }
        .search-wrap svg { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #A09B92; pointer-events: none; }
        .search-input {
          width: 100%; padding: 9px 14px 9px 38px;
          border: 1.5px solid #D6CFBF; border-radius: 8px;
          background: #FDFAF5; font-size: 0.875rem; color: #1C1F1A;
          font-family: 'DM Sans', sans-serif; transition: border-color .15s;
        }
        .search-input::placeholder { color: #C4BDB0; }
        .search-input:focus { outline: none; border-color: #5C6B5C; box-shadow: 0 0 0 3px rgba(92,107,92,0.12); }

        /* List items */
        .list-item {
          display: flex; align-items: center; justify-content: space-between;
          padding: 12px 14px; background: #FDFAF5; border: 1.5px solid #E8E2D6;
          border-radius: 10px; cursor: pointer; transition: border-color .15s, background .15s;
        }
        .list-item:hover { border-color: #7A8F6F; background: #F7F2E8; }
        .list-item:hover .item-chevron { color: #5C6B5C; }

        .item-avatar {
          width: 40px; height: 40px; flex-shrink: 0; border-radius: 8px;
          display: flex; align-items: center; justify-content: center;
        }
        .item-avatar-friends { background: #EDE7DA; color: #5C6B5C; }
        .item-avatar-ai      { background: #3A4A3A; color: #FDFAF5; }

        .item-chevron { color: #D6CFBF; transition: color .15s; }

        .logout-btn {
          display: flex; align-items: center; gap: 10px;
          width: 100%; padding: 9px 12px; border-radius: 8px;
          border: none; background: transparent; cursor: pointer;
          font-size: 0.875rem; color: #A09B92; transition: background .15s, color .15s;
          font-family: 'DM Sans', sans-serif;
        }
        .logout-btn:hover { background: #FCEAEA; color: #B94040; }
      `}</style>

      <div className="min-h-screen bg-[#F3EDE1]">

        {/* Sidebar overlay (mobile) */}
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
          <div className={`py-4 border-b border-[#D6CFBF] flex items-center ${sidebarCollapsed ? "px-2 justify-center" : "px-4 justify-between"}`}>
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
          <nav className={`flex-1 py-4 space-y-0.5 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
            {!sidebarCollapsed && (
              <p className="text-[0.62rem] font-medium tracking-[0.1em] uppercase text-[#C4BDB0] px-3 mb-2">Menu</p>
            )}
            <Link
              href="/dashboard"
              title="Dashboard"
              className={`nav-item active ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
            >
              <LayoutDashboard size={15} />
              {!sidebarCollapsed && "Dashboard"}
            </Link>
            <Link
              href="/ask-doubt"
              title="AI Chatbot"
              className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
            >
              <Lightbulb size={15} />
              {!sidebarCollapsed && "AI Chatbot"}
            </Link>
            <Link
              href="/chat"
              title="Chat with Friends"
              className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}
            >
              <MessageCircleMore size={15} />
              {!sidebarCollapsed && "Chat with Friends"}
            </Link>
          </nav>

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
          className="lg:ml-60 flex flex-col min-h-screen"
        >

          {/* Header */}
          <header className="sticky top-0 z-30 bg-[#F3EDE1]/90 backdrop-blur-md border-b border-[#D6CFBF] px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="lg:hidden w-8 h-8 flex items-center justify-center rounded-md border border-[#D6CFBF] bg-transparent cursor-pointer text-[#7A7568] hover:bg-[#EDE7DA] transition-colors"
              >
                <Menu size={15} />
              </button>
              <h1 className="serif text-[1.25rem] text-[#1C1F1A] tracking-tight">Dashboard</h1>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-global-search"))}
                className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF] text-xs text-[#7A7568] hover:text-[#1C1F1A] hover:border-[#7A8F6F] transition cursor-pointer"
                title="Search all chats (Ctrl+K)"
              >
                <Search size={13} />
                <span>Search</span>
                <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-[#F3EDE1] border border-[#E8E2D6] text-[#7A7568]">Ctrl+K</kbd>
              </button>
              <ThemeToggle />
              <NotificationBell onFriendAccepted={() => loadAllLists()} />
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

          {/* Content */}
          <main className="flex-1 px-5 py-8 max-w-3xl w-full">

            {/* Welcome + Study Streak */}
            <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="serif text-[1.9rem] md:text-[2.3rem] leading-tight tracking-tight text-[#1C1F1A] mb-1">
                  Welcome back{user?.name?.trim() ? `, ${user.name}` : ""}.
                </h2>
                <p className="text-sm text-[#A09B92]">Pick up where you left off.</p>
              </div>
              {analytics && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EDF2EC] border border-[#B8C7B4] text-xs font-medium text-[#3A4A3A]">
                  <Flame size={13} className="text-[#D97706]" />
                  <span>
                    {analytics.studyStreak > 0
                      ? `${analytics.studyStreak}-day streak`
                      : "Start your streak today"}
                  </span>
                </div>
              )}
            </div>

            {/* Continue Where You Left Off Strip */}
            {(aiChats.some((c) => !c.archived) || friends.some((f) => !f.archived)) && (
              <div className="mb-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(() => {
                  const latestAi = aiChats.find((c) => !c.archived);
                  const latestFriend =
                    friends.find((f) => !f.archived && (f.unreadCount || 0) > 0) ||
                    friends.find((f) => !f.archived);
                  return (
                    <>
                      {latestAi && (
                        <button
                          type="button"
                          onClick={() => router.push(`/ask-doubt?convoId=${latestAi.convoId}`)}
                          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FDFAF5] border border-[#D6CFBF] hover:border-[#7A8F6F] hover:bg-[#EDE7DA]/60 text-left cursor-pointer transition-all duration-150"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-[#5C6B5C] font-semibold">
                              Resume AI Doubt
                            </p>
                            <p className="text-xs font-medium text-[#1C1F1A] truncate mt-0.5">
                              {latestAi.name || "Untitled Chat"}
                            </p>
                          </div>
                          <ChevronRight size={15} className="text-[#A09B92] flex-shrink-0" />
                        </button>
                      )}
                      {latestFriend && (
                        <button
                          type="button"
                          onClick={() => router.push(`/chat?chatboxId=${latestFriend.chatbox_id}`)}
                          className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FDFAF5] border border-[#D6CFBF] hover:border-[#7A8F6F] hover:bg-[#EDE7DA]/60 text-left cursor-pointer transition-all duration-150"
                        >
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-[#5C6B5C] font-semibold">
                              {latestFriend.unreadCount > 0
                                ? `${latestFriend.unreadCount} unread message(s)`
                                : "Recent Friend Chat"}
                            </p>
                            <p className="text-xs font-medium text-[#1C1F1A] truncate mt-0.5">
                              {latestFriend.name || latestFriend.email}
                            </p>
                          </div>
                          <ChevronRight size={15} className="text-[#A09B92] flex-shrink-0" />
                        </button>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* Quick-action cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-10">

              <Link href="/chat" className="qa-card qa-card-friends">
                <div className="flex items-start justify-between mb-8">
                  <div>
                    <p className="text-base font-medium mb-0.5">Chat with Friends</p>
                    <p className="text-[0.78rem] text-[#FDFAF5]/60">Connect &amp; collaborate</p>
                  </div>
                  <div className="qa-icon qa-icon-friends">
                    <MessageCircle size={20} />
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[0.78rem] text-[#FDFAF5]/70">
                  Start chat <ChevronRight size={14} />
                </div>
              </Link>

              <Link href="/ask-doubt" className="qa-card qa-card-ai">
                <div className="flex items-start justify-between mb-8">
                  <div>
                    <p className="text-base font-medium text-[#1C1F1A] mb-0.5">Chat with AI</p>
                    <p className="text-[0.78rem] text-[#A09B92]">Intelligent assistance</p>
                  </div>
                  <div className="qa-icon qa-icon-ai">
                    <Sparkles size={20} />
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[0.78rem] text-[#7A7568]">
                  Start chat <ChevronRight size={14} />
                </div>
              </Link>
            </div>

            <ActivityChart analytics={analytics} />

            <StudyMasteryPanel />

            {/* Tabs */}
            <div className="tab-bar mb-5 flex-wrap">
              <button
                onClick={() => setActiveTab("friends")}
                className={`tab-btn ${activeTab === "friends" ? "active" : ""}`}
              >
                <Users size={14} /> Friends
              </button>
              <button
                onClick={() => setActiveTab("ai")}
                className={`tab-btn ${activeTab === "ai" ? "active" : ""}`}
              >
                <Sparkles size={14} /> AI Chats
              </button>
              <button
                onClick={() => setActiveTab("notes")}
                className={`tab-btn ${activeTab === "notes" ? "active" : ""}`}
              >
                <Bookmark size={14} /> Saved Notes ({bookmarks.length})
              </button>
              <button
                onClick={() => setActiveTab("search")}
                className={`tab-btn ${activeTab === "search" ? "active" : ""}`}
              >
                <Search size={14} /> Search Messages
              </button>
            </div>

            {/* Tab content */}
            {activeTab === "friends" ? (
              <div className="space-y-3">
                <div className="search-wrap mb-4">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Search friends…"
                    value={searchFriend}
                    onChange={e => setSearchFriend(e.target.value)}
                    className="search-input"
                  />
                </div>

                {filteredFriends.length === 0 && (
                  <p className="text-sm text-[#C4BDB0] py-4">No friends found.</p>
                )}
                {filteredFriends.map(f => (
                  <div
                    key={f.chatbox_id}
                    onClick={() => router.push(`/chat?chatboxId=${f.chatbox_id}`)}
                    className="list-item"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="item-avatar item-avatar-friends">
                        <Users size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1F1A] truncate">{f.name || f.email}</p>
                        <p className="text-xs text-[#A09B92]">Active chat</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                      {f.unreadCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#3A4A3A] text-[#FDFAF5] text-[11px] font-medium">
                          {f.unreadCount} new
                        </span>
                      )}
                      <p className="text-xs text-[#C4BDB0]">{new Date(f.lastModified).toLocaleDateString()}</p>
                      <ChevronRight size={16} className="item-chevron" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activeTab === "ai" ? (
              <div className="space-y-3">
                <div className="search-wrap mb-3">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Search AI chats…"
                    value={searchChat}
                    onChange={e => setSearchChat(e.target.value)}
                    className="search-input"
                  />
                </div>

                {allAiTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    <button
                      type="button"
                      onClick={() => setSelectedTag("ALL")}
                      className={`text-[11px] px-2.5 py-1 rounded-full border cursor-pointer ${
                        selectedTag === "ALL"
                          ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                          : "bg-[#FDFAF5] text-[#7A7568] border-[#D6CFBF]"
                      }`}
                    >
                      All
                    </button>
                    {allAiTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(tag)}
                        className={`text-[11px] px-2.5 py-1 rounded-full border cursor-pointer ${
                          selectedTag === tag
                            ? "bg-[#3A4A3A] text-[#FDFAF5] border-[#3A4A3A]"
                            : "bg-[#FDFAF5] text-[#7A7568] border-[#D6CFBF]"
                        }`}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {filteredAIChats.length === 0 && (
                  <p className="text-sm text-[#C4BDB0] py-4">No chats found.</p>
                )}
                {filteredAIChats.map(c => (
                  <div key={c._id} className="space-y-1.5">
                    <div
                      onClick={() => router.push(`/ask-doubt?convoId=${c.convoId}`)}
                      className="list-item"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className="item-avatar item-avatar-ai">
                          <Sparkles size={18} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1C1F1A] truncate">{c.name || "Untitled Chat"}</p>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span className="text-xs text-[#A09B92]">AI Assistant</span>
                            {(c.tags || []).map((t) => (
                              <span
                                key={t}
                                className="text-[10px] px-1.5 py-0.2 rounded bg-[#EDF2EC] text-[#3A4A3A] border border-[#B8C7B4]"
                              >
                                #{t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingTagsChatId(editingTagsChatId === c._id ? null : c._id);
                            setTagDraft((c.tags || []).join(", "));
                          }}
                          title="Edit subject tags"
                          className="p-1.5 rounded-md bg-[#F3EDE1] text-[#5C6B5C] border-none cursor-pointer hover:bg-[#EDE7DA]"
                        >
                          <Tag size={12} />
                        </button>
                        <p className="text-xs text-[#C4BDB0]">{new Date(c.lastModified).toLocaleDateString()}</p>
                        <ChevronRight size={16} className="item-chevron" />
                      </div>
                    </div>
                    {editingTagsChatId === c._id && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#FDFAF5] border border-[#D6CFBF]">
                        <input
                          type="text"
                          value={tagDraft}
                          onChange={(e) => setTagDraft(e.target.value)}
                          placeholder="Tags comma-separated (e.g. React, Physics)"
                          className="flex-1 text-xs px-2.5 py-1.5 rounded border border-[#D6CFBF] bg-[#F3EDE1]/40"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveTags(c._id)}
                          className="px-3 py-1.5 rounded bg-[#3A4A3A] text-[#FDFAF5] text-xs border-none cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : activeTab === "notes" ? (
              <div className="space-y-3">
                {bookmarks.length === 0 && (
                  <p className="text-sm text-[#C4BDB0] py-4">
                    No saved notes yet. Click Save on any message in AI Chatbot or Friend Chat!
                  </p>
                )}
                {bookmarks.map((note) => (
                  <div
                    key={note._id}
                    className="p-4 rounded-xl bg-[#FDFAF5] border border-[#E8E2D6] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1C1F1A] truncate">
                          {note.title} · <span className="font-normal text-[#7A7568]">{note.senderLabel}</span>
                        </p>
                        <p className="text-[11px] text-[#A09B92]">
                          {new Date(note.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyToClipboard(note.text);
                            if (ok) toast.success("Copied note!");
                          }}
                          className="p-1.5 rounded-md bg-[#F3EDE1] text-[#4A4540] border-none cursor-pointer hover:bg-[#EDE7DA]"
                          title="Copy"
                        >
                          <Copy size={12} />
                        </button>
                        {note.contextId && (
                          <button
                            type="button"
                            onClick={() =>
                              router.push(
                                note.source === "ai"
                                  ? `/ask-doubt?convoId=${note.contextId}`
                                  : `/chat?chatboxId=${note.contextId}`
                              )
                            }
                            className="px-2.5 py-1 rounded-md bg-[#3A4A3A] text-[#FDFAF5] text-[11px] border-none cursor-pointer"
                          >
                            Open
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveBookmark(note._id)}
                          className="p-1.5 rounded-md bg-[#FCEAEA] text-[#B94040] border-none cursor-pointer"
                          title="Remove"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#4A4540] whitespace-pre-wrap line-clamp-4">
                      {note.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="search-wrap mb-4">
                  <Search size={15} />
                  <input
                    type="text"
                    placeholder="Search across all AI and friend messages…"
                    value={messageQuery}
                    onChange={(e) => setMessageQuery(e.target.value)}
                    className="search-input"
                  />
                </div>
                {isSearchingMessages && (
                  <p className="text-xs text-[#A09B92] py-2">Searching messages…</p>
                )}
                {!isSearchingMessages && messageQuery.trim().length >= 2 &&
                  messageResults.aiResults.length === 0 &&
                  messageResults.friendResults.length === 0 && (
                    <p className="text-sm text-[#C4BDB0] py-4">No matching messages found.</p>
                )}
                {messageResults.aiResults.map((item) => (
                  <div
                    key={`ai-${item.messageId}`}
                    onClick={() => router.push(`/ask-doubt?convoId=${item.convoId}`)}
                    className="list-item"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="item-avatar item-avatar-ai">
                        <Sparkles size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1F1A] truncate">{item.chatName}</p>
                        <p className="text-xs text-[#7A7568] truncate">{item.snippet}</p>
                      </div>
                    </div>
                    <ChevronRight size={16} className="item-chevron" />
                  </div>
                ))}
                {messageResults.friendResults.map((item) => (
                  <div
                    key={`fr-${item.messageId}`}
                    onClick={() => router.push(`/chat?chatboxId=${item.chatboxId}`)}
                    className="list-item"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="item-avatar item-avatar-friends">
                        <Users size={16} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C1F1A] truncate">{item.friendName}</p>
                        <p className="text-xs text-[#7A7568] truncate">{item.snippet}</p>
                      </div>
                    </div>
                    <ChevronRight size={16} className="item-chevron" />
                  </div>
                ))}
              </div>
            )}
          </main>
          <MobileBottomNav active="dashboard" />
        </div>
      </div>
      <GlobalSearchModal />
    </>
  );
}