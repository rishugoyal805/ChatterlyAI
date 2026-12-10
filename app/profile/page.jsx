"use client";

import { useState, useEffect } from "react";
import {
  Bell,
  User,
  Save,
  ArrowLeft,
  Menu,
  X,
  LogOut,
  Mail,
  School,
  BookMarked,
  MessageCircleMore,
  Lightbulb,
  LayoutDashboard,
  Ban,
  Download,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  LogOut as SignOutIcon,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { getSession } from "next-auth/react";
import GlobalSearchModal from "@/components/GlobalSearchModal";
import ThemeToggle from "@/components/ThemeToggle";
import ResizeHandle from "@/components/ResizeHandle";
import SidebarProductivityFooter from "@/components/SidebarProductivityFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useSidebarLayout } from "@/hooks/useSidebarLayout";
import { performLogout } from "@/lib/client-logout";
import {
  cachedFetchJson,
  getCachedUserIdentity,
  invalidateClientCache,
  setCachedUserIdentity,
  setUiHintCookie,
} from "@/lib/client-cache";

// Reusable password rule component
const PasswordCheck = ({ label, valid }) => (
  <div className="flex items-center gap-2 text-sm">
    {valid ? (
      <span className="text-green-600 font-bold">✔</span>
    ) : (
      <span className="text-red-500 font-bold">✘</span>
    )}
    <span className={valid ? "text-green-600" : "text-red-500"}>{label}</span>
  </div>
);

export default function ProfilePage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    oldPass: "",
    newPass: "",
    confirmPass: "",
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const router = useRouter();
  const [user, setUser] = useState({ name: "", image: "" });
  const [hasPassword, setHasPassword] = useState(true);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [deleteEmailConfirm, setDeleteEmailConfirm] = useState("");
  const [deletePwdConfirm, setDeletePwdConfirm] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [securityInfo, setSecurityInfo] = useState({
    emailVerified: false,
    lastLoginAt: null,
  });
  const [sendingVerify, setSendingVerify] = useState(false);
  const [devVerifyLink, setDevVerifyLink] = useState("");
  const [revokingSessions, setRevokingSessions] = useState(false);
  const {
    sidebarWidth,
    collapsed: sidebarCollapsed,
    isDesktop: isSidebarDesktop,
    isDragging: isResizingSidebar,
    toggleCollapsed: toggleSidebarCollapsed,
    handleResizeStart: handleSidebarResizeStart,
    handleResetWidth: handleResetSidebarWidth,
  } = useSidebarLayout();

  const fetchSecurityInfo = async (force = false) => {
    try {
      const { data } = await cachedFetchJson("sessions", "/api/account/sessions", {
        force,
        fetchOptions: { cache: "no-store" },
        onRevalidated: (d) => {
          if (d?.security) setSecurityInfo(d.security);
        },
      });
      if (data?.security) setSecurityInfo(data.security);
    } catch {
      // ignore
    }
  };

  const handleSendVerification = async () => {
    setError("");
    setSuccess("");
    setDevVerifyLink("");
    setSendingVerify(true);
    try {
      const res = await fetch("/api/auth/verify-email", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccess(data.message || "Verification email processed.");
        if (data.devVerifyUrl) setDevVerifyLink(data.devVerifyUrl);
        if (data.alreadyVerified) {
          setSecurityInfo((prev) => ({ ...prev, emailVerified: true }));
        }
      } else {
        setError(data.message || "Could not send verification email.");
      }
    } catch {
      setError("Network error while sending verification link.");
    } finally {
      setSendingVerify(false);
    }
  };

  const handleRevokeSessions = async () => {
    setError("");
    setSuccess("");
    setRevokingSessions(true);
    try {
      const res = await fetch("/api/account/sessions", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccess(data.message || "All other sessions signed out.");
        invalidateClientCache("sessions");
      } else {
        setError(data.message || "Could not revoke sessions.");
      }
    } catch {
      setError("Failed to revoke sessions.");
    } finally {
      setRevokingSessions(false);
    }
  };

  const handleExportAccountData = () => {
    window.location.href = "/api/account/export";
  };

  const handleDeleteAccount = async () => {
    setError("");
    setIsDeletingAccount(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmEmail: deleteEmailConfirm,
          password: deletePwdConfirm,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Could not delete account.");
        return;
      }
      await performLogout({ redirectTo: "/" });
    } catch {
      setError("Failed to delete account.");
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const fetchBlockedUsers = async (force = false) => {
    try {
      const { data } = await cachedFetchJson("blocked_users", "/api/friends/block", {
        force,
        onRevalidated: (d) =>
          setBlockedUsers(Array.isArray(d?.blockedUsers) ? d.blockedUsers : []),
      });
      setBlockedUsers(Array.isArray(data?.blockedUsers) ? data.blockedUsers : []);
    } catch {
      // ignore
    }
  };

  const handleUnblock = async (targetEmail) => {
    try {
      const res = await fetch("/api/friends/block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail, action: "unblock" }),
      });
      if (res.ok) {
        setBlockedUsers((prev) => prev.filter((e) => e !== targetEmail));
        invalidateClientCache(["blocked_users", "friends"]);
        setSuccess(`Unblocked ${targetEmail}. Their chat is restored in Chat with Friends.`);
        try {
          sessionStorage.setItem("chatterly_friends_dirty", "1");
        } catch {
          // ignore storage errors
        }
      }
    } catch {
      setError("Failed to unblock user.");
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchSecurityInfo();
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("verified");
      if (q === "1") setSuccess("Email verified successfully!");
      else if (q === "expired") setError("Verification link expired. Request a new one below.");
      else if (q === "invalid") setError("Invalid email verification link.");
    }
  }, []);
  useEffect(() => {
    setUiHintCookie({ lastRoute: "/profile" });
    const cachedUser = getCachedUserIdentity();
    if (cachedUser?.email) {
      setUser({
        name: cachedUser.name || "",
        image: cachedUser.image || "",
      });
    }
    const checkAuth = async () => {
      const session = await getSession();
      if (!session || !session.user) {
        router.push("/login");
        return;
      } else {
        const nextUser = {
          name: session.user.name || "",
          image: session.user.image || "",
        };
        setUser(nextUser);
        if (session.user.email) {
          setCachedUserIdentity({ email: session.user.email, ...nextUser });
        }
      }
    };
    checkAuth();
  }, []);

  const applyProfilePayload = (data) => {
    if (!data?.user) return;
    setFormData((prev) => ({
      ...prev,
      ...data.user,
      oldPass: "",
      newPass: "",
      confirmPass: "",
    }));
    if (typeof data.hasPassword === "boolean") {
      setHasPassword(data.hasPassword);
    }
  };

  const fetchProfile = async (force = false) => {
    try {
      const { data } = await cachedFetchJson("profile", "/api/profile", {
        force,
        onRevalidated: applyProfilePayload,
      });
      applyProfilePayload(data);
      await fetchBlockedUsers(force);
    } catch (error) {
      console.error("Error fetching profile:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // --- PASSWORD VALIDATION ---
  const { newPass: password = "", confirmPass = "" , oldPass = ""} = formData;

  const passwordChecks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
    match: password && password === confirmPass,
  };

  const allGood =
    passwordChecks.length &&
    passwordChecks.upper &&
    passwordChecks.number &&
    passwordChecks.special &&
    passwordChecks.match;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setError("");
    setSuccess("");

    const wantsPasswordChange = Boolean(
      formData.newPass || formData.confirmPass || formData.oldPass
    );

    if (wantsPasswordChange) {
      if (hasPassword && !formData.oldPass) {
        setError("Old Password is required.");
        setIsSaving(false);
        return;
      }
      if (!formData.newPass) {
        setError("New Password is required.");
        setIsSaving(false);
        return;
      }
      if (!allGood) {
        setError("New password does not meet all requirements.");
        setIsSaving(false);
        return;
      }
    }

    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name: formData.name,
          oldPass: formData.oldPass || "",
          newPass: formData.newPass || "",
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccess("Profile updated successfully!");
        if (typeof data.hasPassword === "boolean") {
          setHasPassword(data.hasPassword);
        }
        setUser((prev) => ({ ...prev, name: formData.name }));
        if (formData.email) {
          setCachedUserIdentity({ email: formData.email, name: formData.name });
        }
        invalidateClientCache("profile");
        setFormData((prev) => ({
          ...prev,
          oldPass: "",
          newPass: "",
          confirmPass: "",
        }));
      } else {
        setError(data.message || "Failed to update profile");
      }
    } catch (error) {
      setError("Network error. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleLogout = async () => {
    await performLogout();
  };

return (
    <div className="min-h-screen bg-[#F3EDE1] flex flex-col">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;1,9..144,300&family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500&display=swap');
        * { box-sizing: border-box; }
        body { font-family: 'DM Sans', sans-serif; background: #F3EDE1; margin: 0; }
        .serif { font-family: 'Fraunces', serif; }

        .nav-item { display:flex; align-items:center; gap:10px; padding:9px 12px; border-radius:8px; font-size:0.875rem; color:#7A7568; text-decoration:none; transition:background .15s,color .15s; }
        .nav-item:hover { background:#EDE7DA; color:#1C1F1A; }

        .sidebar-overlay { position:fixed; inset:0; background:rgba(28,31,26,0.3); z-index:40; display:none; }
        .sidebar-overlay.show { display:block; }

        .logout-btn { display:flex; align-items:center; gap:10px; width:100%; padding:9px 12px; border-radius:8px; border:none; background:transparent; cursor:pointer; font-size:0.875rem; color:#A09B92; transition:background .15s,color .15s; font-family:'DM Sans',sans-serif; }
        .logout-btn:hover { background:#FCEAEA; color:#B94040; }

        .form-input { width:100%; padding:10px 14px; background:#FDFAF5; border:1.5px solid #D6CFBF; border-radius:9px; font-size:0.875rem; font-family:'DM Sans',sans-serif; color:#1C1F1A; transition:border-color .15s; }
        .form-input::placeholder { color:#C4BDB0; }
        .form-input:focus { outline:none; border-color:#5C6B5C; box-shadow:0 0 0 3px rgba(92,107,92,0.1); }
        .form-input:disabled { opacity:.5; cursor:not-allowed; background:#F3EDE1; }

        .save-btn { width:100%; background:#3A4A3A; color:#FDFAF5; padding:11px; border-radius:9px; font-size:0.875rem; font-weight:500; border:none; cursor:pointer; transition:background .15s; display:flex; align-items:center; justify-content:center; gap:8px; font-family:'DM Sans',sans-serif; }
        .save-btn:hover { background:#1C1F1A; }
        .save-btn:disabled { opacity:.45; cursor:not-allowed; }

        .skeleton { background:#E8E2D6; border-radius:8px; animation:pulse 1.5s ease-in-out infinite; }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }
      `}</style>

      {/* Overlay */}
      {isSidebarOpen && (
        <div className="sidebar-overlay show" onClick={() => setIsSidebarOpen(false)} />
      )}

      {/* ─── SIDEBAR ─── */}
      <div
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
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar to icon rail"}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar to icon rail"}
            className="hidden lg:flex w-7 h-7 items-center justify-center rounded-md hover:bg-[#EDE7DA] transition-colors bg-transparent border-none cursor-pointer text-[#7A7568]"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        {/* Nav */}
        <nav className={`py-4 space-y-0.5 flex-1 ${sidebarCollapsed ? "px-2" : "px-3"}`}>
          {!sidebarCollapsed && (
            <p className="text-[0.62rem] font-medium tracking-[0.1em] uppercase text-[#C4BDB0] px-3 mb-2">Menu</p>
          )}
          <Link href="/dashboard" title="Dashboard" className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <LayoutDashboard size={15} /> {!sidebarCollapsed && "Dashboard"}
          </Link>
          <Link href="/ask-doubt" title="AI Chatbot" className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <Lightbulb size={15} /> {!sidebarCollapsed && "AI Chatbot"}
          </Link>
          <Link href="/chat" title="Chat with Friends" className={`nav-item ${sidebarCollapsed ? "justify-center !px-0" : ""}`}>
            <MessageCircleMore size={15} /> {!sidebarCollapsed && "Chat with Friends"}
          </Link>
        </nav>

        {/* Focus Timer + Study Deck + Status & Logout Footer */}
        <SidebarProductivityFooter
          user={user}
          userEmail={formData.email}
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
        className="lg:ml-60 flex flex-col flex-1"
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
            <h1 className="serif text-[1.2rem] text-[#1C1F1A] tracking-tight">Profile</h1>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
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
        <main className="flex-1 px-5 py-8 max-w-xl w-full mx-auto">

          {/* Profile hero strip */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl px-6 py-5 flex items-center gap-4 mb-8">
            <div className="w-14 h-14 rounded-full overflow-hidden border border-[#D6CFBF] flex-shrink-0 bg-[#3A4A3A] flex items-center justify-center">
              {user?.image ? (
                <img src={user.image} alt="User" className="w-full h-full object-cover" />
              ) : (
                <User size={22} className="text-[#F3EDE1]" />
              )}
            </div>
            <div>
              <p className="serif text-[1.25rem] text-[#1C1F1A] leading-tight tracking-tight">
                {user?.name || "Your Profile"}
              </p>
              <p className="text-xs text-[#A09B92] mt-0.5">Manage your account information</p>
            </div>
          </div>

          {/* Form card */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-6 md:p-8">

            {/* Success */}
            {success && (
              <div className="bg-[#EAF4EE] border border-[#A8D5B5] text-[#2A6B3A] text-sm px-4 py-3 rounded-lg mb-6">
                {success}
              </div>
            )}
            {/* Error */}
            {error && (
              <div className="bg-[#FCEAEA] border border-[#F5B8B8] text-[#B94040] text-sm px-4 py-3 rounded-lg mb-6">
                {error}
              </div>
            )}

            {isLoading ? (
              <div className="space-y-5">
                {[...Array(4)].map((_, i) => (
                  <div key={i}>
                    <div className="skeleton h-3 w-24 mb-2" />
                    <div className="skeleton h-11 w-full" />
                  </div>
                ))}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">

                {/* Full name */}
                <div>
                  <label htmlFor="name" className="flex items-center gap-1.5 text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
                    <User size={12} /> Full name
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    required
                    placeholder="Enter your full name"
                    className="form-input"
                  />
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="email" className="flex items-center gap-1.5 text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
                    <Mail size={12} /> Email address
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    placeholder="Enter your email"
                    className="form-input"
                    disabled
                  />
                </div>

                {/* Divider */}
                <div className="h-px bg-[#D6CFBF] my-1" />
                <p className="text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em]">
                  {hasPassword ? "Change password (optional)" : "Set a password (optional)"}
                </p>

                {/* Old password */}
                {hasPassword && (
                  <div>
                    <label htmlFor="oldPass" className="flex items-center gap-1.5 text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
                      <Lock size={12} /> Current password
                    </label>
                    <input
                      type="password"
                      id="oldPass"
                      name="oldPass"
                      value={formData.oldPass || ""}
                      onChange={handleChange}
                      placeholder="Enter current password"
                      className="form-input"
                    />
                  </div>
                )}

                {/* New password */}
                <div>
                  <label htmlFor="newPass" className="flex items-center gap-1.5 text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
                    <Lock size={12} /> New password
                  </label>
                  <input
                    type="password"
                    id="newPass"
                    name="newPass"
                    value={formData.newPass || ""}
                    onChange={handleChange}
                    placeholder="Enter new password"
                    className="form-input"
                  />
                </div>

                {/* Confirm password */}
                <div>
                  <label htmlFor="confirmPass" className="flex items-center gap-1.5 text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5">
                    <Lock size={12} /> Confirm new password
                  </label>
                  <input
                    type="password"
                    id="confirmPass"
                    name="confirmPass"
                    value={formData.confirmPass || ""}
                    onChange={handleChange}
                    placeholder="Confirm new password"
                    className="form-input"
                  />
                </div>

                {/* Password checks */}
                {password.length > 0 && (
                  <div className="bg-[#F3EDE1] border border-[#D6CFBF] rounded-lg px-4 py-3 space-y-1.5">
                    {[
                      { label: "At least 8 characters",  valid: passwordChecks.length  },
                      { label: "One uppercase letter",    valid: passwordChecks.upper   },
                      { label: "One number",              valid: passwordChecks.number  },
                      { label: "One special character",   valid: passwordChecks.special },
                      { label: "Passwords match",         valid: passwordChecks.match   },
                    ].map(({ label, valid }) => (
                      <div key={label} className="flex items-center gap-2">
                        <span className={`w-3.5 h-3.5 rounded-full flex items-center justify-center flex-shrink-0 text-[9px] font-bold ${valid ? "bg-[#5C6B5C] text-white" : "bg-[#D6CFBF] text-[#A09B92]"}`}>
                          {valid ? "✓" : "·"}
                        </span>
                        <span className={`text-xs transition-colors ${valid ? "text-[#3A4A3A]" : "text-[#A09B92]"}`}>{label}</span>
                      </div>
                    ))}
                  </div>
                )}

                <button type="submit" disabled={isSaving} className="save-btn">
                  {isSaving ? (
                    <>
                      <span className="w-4 h-4 border-2 border-[#FDFAF5]/40 border-t-[#FDFAF5] rounded-full animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save size={15} /> Save changes
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Security & Email Verification */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-6 md:p-8 mt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="serif text-[1.1rem] text-[#1C1F1A] flex items-center gap-2 mb-0.5">
                  {securityInfo.emailVerified ? (
                    <ShieldCheck size={16} className="text-[#4CAF6A]" />
                  ) : (
                    <ShieldAlert size={16} className="text-[#B8860B]" />
                  )}
                  Security & Verification
                </h2>
                <p className="text-xs text-[#7A7568]">
                  {securityInfo.lastLoginAt
                    ? `Last login: ${new Date(securityInfo.lastLoginAt).toLocaleString()}`
                    : "Manage email verification and active login sessions."}
                </p>
              </div>
              <span
                className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                  securityInfo.emailVerified
                    ? "bg-[#EDF2EC] text-[#3A4A3A] border-[#B8C7B4]"
                    : "bg-[#FFF8E7] text-[#8A6500] border-[#E8D599]"
                }`}
              >
                {securityInfo.emailVerified ? "Email Verified" : "Unverified Email"}
              </span>
            </div>

            {!securityInfo.emailVerified && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleSendVerification}
                  disabled={sendingVerify}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs font-medium border-none cursor-pointer hover:bg-[#1C1F1A] disabled:opacity-50"
                >
                  {sendingVerify ? "Sending Link…" : "Verify Email Address"}
                </button>
                {devVerifyLink && (
                  <p className="text-xs text-[#5C6B5C] break-all">
                    Dev verification link:{" "}
                    <a href={devVerifyLink} className="underline text-[#3A4A3A]">
                      {devVerifyLink}
                    </a>
                  </p>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-[#E8E2D6] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#7A7568]">
                Lost a device or shared a browser? Invalidate all active tokens elsewhere.
              </p>
              <button
                type="button"
                onClick={handleRevokeSessions}
                disabled={revokingSessions}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EDE7DA] text-[#1C1F1A] border border-[#D6CFBF] text-xs font-medium cursor-pointer hover:bg-[#E2DBCC] disabled:opacity-50"
              >
                <SignOutIcon size={12} />
                {revokingSessions ? "Signing out…" : "Sign out all other devices"}
              </button>
            </div>
          </div>

          {/* Blocked users management */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-6 md:p-8 mt-6">
            <h2 className="serif text-[1.1rem] text-[#1C1F1A] flex items-center gap-2 mb-1">
              <Ban size={15} className="text-[#B94040]" /> Blocked Users ({blockedUsers.length})
            </h2>
            <p className="text-xs text-[#7A7568] mb-4">
              Blocked users cannot message you, send friend requests, or add you to groups. Unblocking restores their chat in Chat with Friends.
            </p>
            {blockedUsers.length === 0 ? (
              <p className="text-xs text-[#A09B92]">No blocked users.</p>
            ) : (
              <div className="space-y-2">
                {blockedUsers.map((email) => (
                  <div
                    key={email}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F3EDE1] border border-[#E8E2D6]"
                  >
                    <span className="text-xs text-[#1C1F1A] truncate">{email}</span>
                    <button
                      type="button"
                      onClick={() => handleUnblock(email)}
                      className="px-2.5 py-1 rounded-md bg-[#3A4A3A] hover:bg-[#1C1F1A] text-[#FDFAF5] text-xs border-none cursor-pointer transition-colors"
                    >
                      Unblock
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Data Export & Account Deletion */}
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-6 md:p-8 mt-6 space-y-5">
            <div>
              <h2 className="serif text-[1.1rem] text-[#1C1F1A] flex items-center gap-2 mb-1">
                <Download size={15} className="text-[#5C6B5C]" /> Export Your Data
              </h2>
              <p className="text-xs text-[#7A7568] mb-3">
                Download a JSON archive of your profile, AI doubt chats, friend chats, and saved notes.
              </p>
              <button
                type="button"
                onClick={handleExportAccountData}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] text-xs font-medium border-none cursor-pointer hover:bg-[#1C1F1A]"
              >
                <Download size={13} /> Download JSON Export
              </button>
            </div>

            <div className="pt-4 border-t border-[#E8E2D6]">
              <h3 className="serif text-[1.05rem] text-[#B94040] flex items-center gap-2 mb-1">
                <Trash2 size={14} /> Delete Account
              </h3>
              <p className="text-xs text-[#7A7568] mb-3">
                Permanently remove your profile, private AI chats, and bookmarks. Type your email to confirm.
              </p>
              <div className="space-y-2.5">
                <input
                  type="email"
                  value={deleteEmailConfirm}
                  onChange={(e) => setDeleteEmailConfirm(e.target.value)}
                  placeholder={`Confirm email (${formData.email || "you@example.com"})`}
                  className="form-input text-xs py-2"
                />
                {hasPassword && (
                  <input
                    type="password"
                    value={deletePwdConfirm}
                    onChange={(e) => setDeletePwdConfirm(e.target.value)}
                    placeholder="Enter your password"
                    className="form-input text-xs py-2"
                  />
                )}
                <button
                  type="button"
                  disabled={isDeletingAccount || !deleteEmailConfirm.trim()}
                  onClick={handleDeleteAccount}
                  className="px-4 py-2 rounded-lg bg-[#B94040] text-white text-xs font-medium border-none cursor-pointer hover:bg-[#9A3333] disabled:opacity-50"
                >
                  {isDeletingAccount ? "Deleting Account…" : "Permanently Delete Account"}
                </button>
              </div>
            </div>
          </div>
        </main>
        <MobileBottomNav active="profile" />
      </div>
      <GlobalSearchModal />
    </div>
  );
}