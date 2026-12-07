"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Lock, Eye, EyeOff } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

function ResetPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Could not reset password.");
        return;
      }
      setSuccess(data.message);
      setTimeout(() => router.push("/login"), 1500);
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
            <Lock size={18} />
          </div>
          <h1 className="serif text-2xl text-[#1C1F1A] mb-1">
            Reset password
          </h1>
          <p className="text-sm text-[#7A7568] mb-6">
            Choose a strong password (8+ chars, uppercase, number, special character).
          </p>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#FCEAEA] border border-[#F5CACA] text-xs text-[#B94040]">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#EDF2EC] border border-[#B8C7B4] text-xs text-[#3A4A3A]">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5"
              >
                New password
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showPwd ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-3.5 py-2.5 bg-[#F3EDE1]/40 border border-[#D6CFBF] rounded-lg text-sm text-[#1C1F1A] pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A7568] bg-transparent border-none cursor-pointer"
                >
                  {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-medium text-[#7A7568] uppercase tracking-[0.08em] mb-1.5"
              >
                Confirm password
              </label>
              <input
                id="confirm-password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3.5 py-2.5 bg-[#F3EDE1]/40 border border-[#D6CFBF] rounded-lg text-sm text-[#1C1F1A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !token}
              className="w-full py-2.5 rounded-lg bg-[#1C1F1A] text-[#F3EDE1] text-sm font-medium cursor-pointer border-none hover:bg-[#3A4A3A] transition disabled:opacity-50"
            >
              {loading ? "Updating…" : "Update password"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3EDE1]" />}>
      <ResetPasswordInner />
    </Suspense>
  );
}
