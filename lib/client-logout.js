"use client";

import { signOut } from "next-auth/react";
import { clearAllClientCache } from "@/lib/client-cache";

/**
 * Fully terminates both custom JWT and NextAuth sessions, disconnects active
 * sockets, clears session state while preserving theme preference, and redirects cleanly.
 */
export async function performLogout({
  socketRef = null,
  redirectTo = "/login",
} = {}) {
  try {
    socketRef?.current?.disconnect?.();
  } catch {
    // ignore socket cleanup errors
  }

  try {
    await Promise.allSettled([
      fetch("/api/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      }),
      signOut({ redirect: false }),
    ]);
  } catch {
    // proceed with client cleanup even if network failed
  }

  try {
    const savedTheme = localStorage.getItem("chatterly_theme");
    clearAllClientCache();
    localStorage.clear();
    sessionStorage.clear();
    if (savedTheme) {
      localStorage.setItem("chatterly_theme", savedTheme);
    }
  } catch {
    // ignore storage errors
  }

  if (typeof window !== "undefined") {
    window.location.replace(redirectTo);
  }
}
