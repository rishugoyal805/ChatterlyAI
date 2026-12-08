"use client";

import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Check, Copy, Eye, Code2 } from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";

function CodeBlock({ className, children, inline, isMe }) {
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const match = /language-(\w+)/.exec(className || "");
  const lang = match?.[1]?.toLowerCase() || "";
  const codeText = String(children).replace(/\n$/, "");

  const isMultiline = !inline && (match || codeText.includes("\n"));

  if (!isMultiline) {
    return (
      <code
        className={`font-mono text-[0.82em] px-1.5 py-0.5 rounded ${
          isMe
            ? "bg-[#FDFAF5]/15 text-[#F3EDE1]"
            : "bg-[#EDE7DA] text-[#1C1F1A]"
        }`}
      >
        {children}
      </code>
    );
  }

  const handleCopy = async () => {
    const ok = await copyToClipboard(codeText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("Could not copy code.");
    }
  };

  return (
    <div className="my-2.5 rounded-lg overflow-hidden border border-[#2F352E] bg-[#1C1F1A] text-[#F3EDE1]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#262B24] border-b border-[#343B31] text-[11px] text-[#C4BDB0]">
        <span className="uppercase tracking-wider font-mono">
          {lang || "code"}
        </span>
        <div className="flex items-center gap-2">
          {lang === "html" && (
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#4A5D4A] border-none cursor-pointer text-[11px]"
            >
              {showPreview ? <Code2 size={11} /> : <Eye size={11} />}
              {showPreview ? "Code" : "Preview"}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F3EDE1] border-none cursor-pointer text-[11px]"
          >
            {copied ? <Check size={11} /> : <Copy size={11} />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      {showPreview && lang === "html" ? (
        <iframe
          title="HTML Snippet Preview"
          srcDoc={codeText}
          sandbox=""
          className="w-full min-h-[160px] bg-white border-none"
        />
      ) : (
        <pre className="p-3.5 overflow-x-auto text-[0.82rem] leading-relaxed m-0">
          <code className={className}>{codeText}</code>
        </pre>
      )}
    </div>
  );
}

export default function MarkdownRenderer({ content, isMe = false }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={{
        pre: ({ children }) => <>{children}</>,
        code: ({ inline, className, children }) => (
          <CodeBlock inline={inline} className={className} isMe={isMe}>
            {children}
          </CodeBlock>
        ),
        table: ({ ...props }) => (
          <div className="overflow-x-auto my-2">
            <table className="md-table" {...props} />
          </div>
        ),
        a: ({ ...props }) => (
          <a
            {...props}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline ${isMe ? "text-[#D4EDAC]" : "text-[#3A4A3A]"}`}
          />
        ),
        ul: ({ ...props }) => <ul className="list-disc pl-5 my-1.5 space-y-1" {...props} />,
        ol: ({ ...props }) => <ol className="list-decimal pl-5 my-1.5 space-y-1" {...props} />,
        blockquote: ({ ...props }) => (
          <blockquote
            className={`border-l-2 pl-3 my-2 italic ${
              isMe
                ? "border-[#FDFAF5]/40 text-[#FDFAF5]/85"
                : "border-[#5C6B5C] text-[#4A4540]"
            }`}
            {...props}
          />
        ),
      }}
    >
      {content || ""}
    </ReactMarkdown>
  );
}
