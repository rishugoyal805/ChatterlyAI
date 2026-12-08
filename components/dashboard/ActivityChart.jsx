"use client";

import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { Flame, Sparkles, MessageCircle, Bookmark } from "lucide-react";

export default function ActivityChart({ analytics }) {
  if (!analytics) return null;

  const { totals = {}, studyStreak = 0, dailyActivity = [] } = analytics;

  return (
    <div className="mb-8 bg-[#FDFAF5] border border-[#D6CFBF] rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="serif text-[1.1rem] text-[#1C1F1A]">
            Study Streak &amp; Weekly Activity
          </h3>
          <p className="text-xs text-[#7A7568]">
            Your AI doubts and friend chat activity over the last 7 days
          </p>
        </div>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EDF2EC] border border-[#B8C7B4] text-xs font-medium text-[#3A4A3A]">
          <Flame size={14} className="text-[#C86D3B]" />
          {studyStreak} day{studyStreak === 1 ? "" : "s"} streak
        </div>
      </div>

      {/* Stat strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-lg bg-[#F3EDE1]/70 border border-[#E8E2D6]">
          <p className="text-[11px] text-[#7A7568] flex items-center gap-1">
            <Sparkles size={11} className="text-[#5C6B5C]" /> AI Doubts
          </p>
          <p className="text-lg font-semibold text-[#1C1F1A] mt-0.5">
            {totals.aiQuestions || 0}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#F3EDE1]/70 border border-[#E8E2D6]">
          <p className="text-[11px] text-[#7A7568] flex items-center gap-1">
            <MessageCircle size={11} className="text-[#5C6B5C]" /> Friend Msgs
          </p>
          <p className="text-lg font-semibold text-[#1C1F1A] mt-0.5">
            {totals.friendMessages || 0}
          </p>
        </div>
        <div className="p-3 rounded-lg bg-[#F3EDE1]/70 border border-[#E8E2D6]">
          <p className="text-[11px] text-[#7A7568] flex items-center gap-1">
            <Bookmark size={11} className="text-[#5C6B5C]" /> Saved Notes
          </p>
          <p className="text-lg font-semibold text-[#1C1F1A] mt-0.5">
            {totals.bookmarks || 0}
          </p>
        </div>
      </div>

      {/* Bar chart */}
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dailyActivity} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
            <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#7A7568" }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#7A7568" }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--chart-tooltip-bg, #FDFAF5)",
                borderColor: "var(--chart-tooltip-border, #D6CFBF)",
                color: "var(--chart-tooltip-text, #1C1F1A)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <Bar dataKey="ai" name="AI Doubts" fill="var(--chart-bar-ai, #3A4A3A)" radius={[4, 4, 0, 0]} />
            <Bar dataKey="friend" name="Friend Msgs" fill="var(--chart-bar-friend, #8AA082)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
