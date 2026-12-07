"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Mail, CheckCircle2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [devResetUrl, setDevResetUrl] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setDevResetUrl("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Could not process request.");
        return;
      }
      setMessage(data.message);
      if (data.devResetUrl) {
        setDevResetUrl(data.devResetUrl);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3EDE1] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm text-[#7A7568] hover:text-[#1C1F1A] no-underline"
          >
            <ArrowLeft size={14} /> Back to login
          </Link>
          <ThemeToggle />
        </div>

        <div className="bg-[#FDFAF5] border border-[#D6CFBF] rounded-2xl p-8 shadow-sm">
          <div className="w-10 h-10 rounded-xl bg-[#EDE7DA] flex items-center justify-center text-[#5C6B5C] mb-4">
            <Mail size={18} />
          </div>
          <h1 className="serif text-2xl text-[#1C1F1A] mb-1">
            Forgot password?
          </h1>
          <p className="text-sm text-[#7A7568] mb-6">
            Enter your account email and we will prepare a secure password reset link.
          </p>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#FCEAEA] border border-[#F5CACA] text-xs text-[#B94040]">
              {error}
            </div>
          )}

          {message && (
            <div className="mb-4 px-3.5 py-3 rounded-lg bg-[#EDF2EC] border border-[#B8C7B4] text-xs text-[#3A4A3A] space-y-2">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 size={14} /> {message}
              </div>
              {devResetUrl && (
                <div>
                  <p className="text-[11px] text-[#5C6B5C] mb-1">
                    Local reset link:
                  </p>
                  <Link
                    href={devResetUrl}
                    className="underline break-all text-[#3A4A3A] font-medium"
                  >
                    Open password reset page
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reset-email"
                className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5"
              >
                Email address
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 bg-[#F3EDE1]/40 border border-[#D6CFBF] rounded-lg text-sm text-[#1C1F1A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#1C1F1A] text-[#F3EDE1] text-sm font-medium cursor-pointer border-none hover:bg-[#3A4A3A] transition disabled:opacity-50"
            >
              {loading ? "Preparing link…" : "Continue"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
