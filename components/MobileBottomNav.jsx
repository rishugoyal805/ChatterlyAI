"use client";

import React from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Lightbulb,
  MessageCircleMore,
  User,
} from "lucide-react";

const TABS = [
  { id: "dashboard", label: "Home", href: "/dashboard", Icon: LayoutDashboard },
  { id: "ask-doubt", label: "Ask AI", href: "/ask-doubt", Icon: Lightbulb },
  { id: "chat", label: "Friends", href: "/chat", Icon: MessageCircleMore },
  { id: "profile", label: "Profile", href: "/profile", Icon: User },
];

/**
 * Sticky thumb-friendly navigation bar shown on mobile/tablet (< 1024px)
 * so switching core views doesn't require opening the slide-out drawer.
 */
export default function MobileBottomNav({ active = "dashboard" }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="lg:hidden sticky bottom-0 z-30 bg-[#FDFAF5] border-t border-[#D6CFBF] px-2 py-1.5 flex items-center justify-around gap-1 flex-shrink-0"
    >
      {TABS.map(({ id, label, href, Icon }) => {
        const isActive = active === id;
        return (
          <Link
            key={id}
            href={href}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-medium no-underline transition-colors duration-150 ${
              isActive
                ? "bg-[#EDF2EC] text-[#3A4A3A]"
                : "text-[#7A7568] hover:bg-[#EDE7DA] hover:text-[#1C1F1A]"
            }`}
          >
            <Icon size={16} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
