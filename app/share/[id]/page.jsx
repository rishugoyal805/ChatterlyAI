"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Lock, ArrowLeft, Sparkles, Flag, GitBranch } from "lucide-react";
import { getSession } from "next-auth/react";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import ThemeToggle from "@/components/ThemeToggle";
import { toast } from "sonner";

export default function PublicSharedChatPage() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    getSession()
      .then((s) => {
        if (s?.user) setHasSession(true);
      })
      .catch(() => {});
  }, []);

  const handleCloneToMyChat = async () => {
    if (!id || cloning) return;
    if (!hasSession) {
      router.push(`/login?callbackUrl=${encodeURIComponent(`/share/${id}`)}`);
      return;
    }
    setCloning(true);
    try {
      const res = await fetch("/api/fork-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ convoId: String(id) }),
      });
      const json = await res.json();
      if (res.ok && json?.convoId) {
        toast.success("Cloned into your AI Chats!");
        router.push(`/ask-doubt?convoId=${json.convoId}`);
      } else {
        toast.error(json?.message || "Could not clone this conversation.");
      }
    } catch {
      toast.error("Failed to clone conversation.");
    } finally {
      setCloning(false);
    }
  };

  const handleReportAbuse = async () => {
    if (!id || reporting || reported) return;
    setReporting(true);
    try {
      const res = await fetch(`/api/public-chat/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "User flagged shared content" }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setReported(true);
        toast.success(json.message || "Report submitted.");
      } else {
        toast.error(json.error || "Could not submit report.");
      }
    } catch {
      toast.error("Failed to submit report.");
    } finally {
      setReporting(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    const load = async () => {
      try {
        const res = await fetch(`/api/public-chat/${id}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "This conversation is private or unavailable.");
        } else {
          setData(json);
        }
      } catch {
        setError("Failed to load shared conversation.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  return (
    <div className="min-h-screen bg-[#F3EDE1] text-[#1C1F1A] flex flex-col">
      <header className="sticky top-0 z-20 bg-[#F3EDE1]/90 backdrop-blur-md border-b border-[#D6CFBF] px-5 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm text-[#5C6B5C] hover:text-[#1C1F1A] no-underline"
          >
            <img
              src="/chatterly_logo.png"
              alt="ChatterlyAI"
              className="w-7 h-7 rounded-md border border-[#D6CFBF] object-cover"
            />
            <span className="font-semibold text-[#1C1F1A]">ChatterlyAI</span>
          </Link>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#EDE7DA] border border-[#D6CFBF] text-[#7A7568] flex items-center gap-1">
            <Lock size={11} /> Read-only
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          {!error && !loading && (
            <>
              <button
                type="button"
                onClick={handleCloneToMyChat}
                disabled={cloning}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#1C1F1A] border-none cursor-pointer transition-colors disabled:opacity-60"
                title="Clone this conversation into your own AI Chats to continue asking follow-up doubts"
              >
                <GitBranch size={12} />
                {cloning ? "Cloning…" : hasSession ? "Continue in My Chat" : "Clone & Continue"}
              </button>
              <button
                type="button"
                onClick={handleReportAbuse}
                disabled={reporting || reported}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-[#D6CFBF] bg-[#FDFAF5] text-[#7A7568] hover:text-[#B94040] hover:border-[#F5CACA] cursor-pointer disabled:opacity-60 transition-colors"
                title="Report inappropriate shared content"
              >
                <Flag size={12} />
                {reported ? "Reported" : reporting ? "Reporting…" : "Report"}
              </button>
            </>
          )}
          <ThemeToggle />
          <Link
            href={hasSession ? "/dashboard" : `/login?callbackUrl=${encodeURIComponent(`/share/${id || ""}`)}`}
            className="hidden sm:inline-flex text-xs font-medium px-3 py-1.5 rounded-lg border border-[#D6CFBF] bg-[#FDFAF5] text-[#1C1F1A] hover:bg-[#EDE7DA] transition-colors no-underline"
          >
            {hasSession ? "Dashboard" : "Login"}
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-8">
        {loading ? (
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-8 text-center text-sm text-[#7A7568]">
            Loading shared conversation…
          </div>
        ) : error ? (
          <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-8 text-center space-y-4">
            <p className="text-base font-medium text-[#B94040]">{error}</p>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-[#5C6B5C] hover:text-[#1C1F1A] no-underline"
            >
              <ArrowLeft size={14} /> Back to Home
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <h1 className="text-xl font-semibold text-[#1C1F1A]">
                  {data.title}
                </h1>
                {data.updatedAt && (
                  <p className="text-xs text-[#A09B92] mt-0.5">
                    Last updated {new Date(data.updatedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
              <Sparkles size={18} className="text-[#5C6B5C] flex-shrink-0" />
            </div>

            <div className="space-y-4">
              {data.messages?.length === 0 ? (
                <p className="text-sm text-[#A09B92] text-center py-8">
                  No messages in this conversation yet.
                </p>
              ) : (
                data.messages.map((msg, idx) => (
                  <div
                    key={msg.id || idx}
                    className={`flex ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`px-4 py-3 rounded-2xl text-sm break-words ${
                        msg.role === "user"
                          ? "bg-[#3A4A3A] text-[#FDFAF5] max-w-[80%]"
                          : "bg-[#FDFAF5] border border-[#D6CFBF] text-[#1C1F1A] max-w-[90%]"
                      }`}
                    >
                      <div
                        className={`text-[11px] mb-1 ${
                          msg.role === "user"
                            ? "text-right text-[#FDFAF5]/65"
                            : "text-[#A09B92]"
                        }`}
                      >
                        {msg.role === "user" ? "Prompt" : "ChatterlyAI"}
                      </div>
                      {msg.isImg && msg.imageUrl ? (
                        <img
                          src={msg.imageUrl}
                          alt="Generated"
                          className="max-w-xs rounded-lg"
                        />
                      ) : (
                        <div className="prose prose-sm max-w-none">
                          <MarkdownRenderer
                            content={msg.text}
                            isMe={msg.role === "user"}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
