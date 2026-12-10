"use client";

import React, { useContext, useEffect, useId, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Check, Copy, Eye, Code2, Play, Square, GitGraph, Globe, Download } from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";
import ProgramPreviewPanel from "@/components/ProgramPreviewPanel";
import {
  detectPreviewKind,
  extractWebBundleFromMarkdown,
  buildCombinedHtmlDocument,
} from "@/lib/program-preview";

const MarkdownMessageContext = React.createContext({
  bundle: null,
  streaming: false,
  onOpenPreview: null,
});

function downloadBundledHtml(htmlDoc, filename = "chatterly-website.html") {
  try {
    const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.error("Could not download HTML file.");
  }
}

function MermaidDiagram({ code }) {
  const uid = useId().replace(/:/g, "_");
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let active = true;
    const renderDiagram = async () => {
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default || mermaidMod;
        const isDark =
          typeof document !== "undefined" &&
          document.documentElement.classList.contains("dark");
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "neutral",
        });
        const result = await mermaid.render(`mmd_${uid}_${Date.now()}`, code);
        if (active) {
          setSvg(result?.svg || "");
          setErr("");
        }
      } catch (e) {
        if (active) {
          setErr(e?.message || "Invalid Mermaid syntax");
          setSvg("");
        }
      }
    };
    renderDiagram();
    return () => {
      active = false;
    };
  }, [code, uid]);

  if (err) {
    return (
      <div className="p-3 text-xs text-[#F5CACA] bg-[#2F2121] font-mono">
        Mermaid preview error: {err}
      </div>
    );
  }
  if (!svg) {
    return <div className="p-4 text-xs text-[#C4BDB0]">Rendering diagram…</div>;
  }

  return (
    <div
      className="p-4 bg-[#FDFAF5] overflow-x-auto flex justify-center"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function runSandboxedJs(code) {
  return new Promise((resolve) => {
    const runId = `js_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.display = "none";

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      iframe.remove();
    };

    const onMessage = (event) => {
      if (event?.data?.runId !== runId) return;
      cleanup();
      resolve(event.data);
    };

    const timer = setTimeout(() => {
      cleanup();
      resolve({ ok: false, output: "Execution timed out (3s limit)." });
    }, 3000);

    window.addEventListener("message", onMessage);

    const wrappedHtml = `<!doctype html><html><body><script>
      (function(){
        var logs = [];
        var fmt = function(a){ try { return typeof a === "object" ? JSON.stringify(a, null, 2) : String(a); } catch(e){ return String(a); } };
        console.log = function(){ logs.push(Array.prototype.slice.call(arguments).map(fmt).join(" ")); };
        console.warn = function(){ logs.push("WARN: " + Array.prototype.slice.call(arguments).map(fmt).join(" ")); };
        console.error = function(){ logs.push("ERR: " + Array.prototype.slice.call(arguments).map(fmt).join(" ")); };
        try {
          var res = (function(){ "use strict"; ${code.replace(/<\/script>/gi, "<\\/script>")} })();
          if (res !== undefined) logs.push("→ " + fmt(res));
          parent.postMessage({ runId: ${JSON.stringify(runId)}, ok: true, output: logs.join("\\n") || "(No console output)" }, "*");
        } catch (err) {
          parent.postMessage({ runId: ${JSON.stringify(runId)}, ok: false, output: (logs.length ? logs.join("\\n") + "\\n" : "") + String(err) }, "*");
        }
      })();
    </script></body></html>`;

    iframe.srcdoc = wrappedHtml;
    document.body.appendChild(iframe);
  });
}

async function runBrowserPython(code) {
  if (typeof window === "undefined") {
    return { ok: false, output: "Browser runtime required." };
  }
  if (!window.__chatterlyPyodidePromise) {
    window.__chatterlyPyodidePromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-pyodide="1"]');
      if (existing && window.loadPyodide) {
        window.loadPyodide().then(resolve).catch(reject);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js";
      script.async = true;
      script.dataset.pyodide = "1";
      script.onload = async () => {
        try {
          const pyodide = await window.loadPyodide();
          resolve(pyodide);
        } catch (e) {
          reject(e);
        }
      };
      script.onerror = () =>
        reject(new Error("Could not load free Python runtime (Pyodide CDN)."));
      document.head.appendChild(script);
    });
  }

  try {
    const pyodide = await window.__chatterlyPyodidePromise;
    let stdout = "";
    let stderr = "";
    pyodide.setStdout({ batched: (s) => { stdout += s + "\n"; } });
    pyodide.setStderr({ batched: (s) => { stderr += s + "\n"; } });
    const result = await pyodide.runPythonAsync(code);
    const combined = [stdout.trim(), stderr.trim(), result !== undefined ? `→ ${String(result)}` : ""]
      .filter(Boolean)
      .join("\n");
    return { ok: !stderr, output: combined || "(No output)" };
  } catch (err) {
    return { ok: false, output: String(err?.message || err) };
  }
}

function getPreviewTitle(kind, hasSiblingWebAssets) {
  if (kind === "html") {
    return hasSiblingWebAssets ? "Website Preview (HTML + CSS + JS)" : "HTML Website Preview";
  }
  if (kind === "react") return "React Component Preview";
  if (kind === "css") return "CSS Stylesheet Preview";
  if (kind === "svg") return "SVG Vector Preview";
  if (kind === "csv") return "CSV Table Preview";
  if (kind === "json") return "JSON Data Preview";
  return "Live Program Preview";
}

function CodeBlock({ className, children, inline, isMe }) {
  const { bundle, streaming, onOpenPreview } = useContext(MarkdownMessageContext);
  const [copied, setCopied] = useState(false);
  const [showDiagram, setShowDiagram] = useState(true);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);

  const match = /language-([\w-]+)/.exec(className || "");
  const lang = match?.[1]?.toLowerCase() || "";
  const codeText = String(children).replace(/\n$/, "");

  const isMultiline = !inline && (match || codeText.includes("\n"));

  if (!isMultiline) {
    return (
      <code
        className={`font-mono text-[0.82em] px-1.5 py-0.5 rounded ${
          isMe
            ? "bg-[#FDFAF5]/15 text-[#F3EDE1]"
            : "chatterly-inline-code bg-[#EDE7DA] text-[#1C1F1A]"
        }`}
      >
        {children}
      </code>
    );
  }

  const kind = detectPreviewKind(lang, codeText);
  const isJs = kind === "js";
  const isPython = kind === "python";
  const isMermaid = kind === "mermaid";
  const isHtml = kind === "html";
  const supportsSidePreview =
    kind === "html" ||
    kind === "react" ||
    kind === "css" ||
    kind === "svg" ||
    kind === "csv" ||
    kind === "json";

  const hasSiblingWebAssets = Boolean(
    bundle && (bundle.combinedCss || bundle.combinedJs)
  );

  const handleCopy = async () => {
    const ok = await copyToClipboard(codeText);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } else {
      toast.error("Could not copy code.");
    }
  };

  const handleRun = async () => {
    if (running || streaming) return;
    setRunning(true);
    setRunResult(null);
    const res = isJs
      ? await runSandboxedJs(codeText)
      : await runBrowserPython(codeText);
    setRunResult(res);
    setRunning(false);
  };

  const handleOpenSidePreview = () => {
    if (streaming || !onOpenPreview) return;
    onOpenPreview({
      kind,
      title: getPreviewTitle(kind, isHtml && hasSiblingWebAssets),
      code: codeText,
      bundle,
      downloadName: `chatterly-${kind}-preview.html`,
    });
  };

  return (
    <div className="my-2.5 rounded-lg overflow-hidden border border-[#2F352E] bg-[#1C1F1A] text-[#F3EDE1]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#262B24] border-b border-[#343B31] text-[11px] text-[#C4BDB0]">
        <span className="uppercase tracking-wider font-mono">
          {lang || "code"}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          {isMermaid && (
            <button
              type="button"
              onClick={() => setShowDiagram((p) => !p)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#4A5D4A] border-none cursor-pointer text-[11px]"
            >
              {showDiagram ? <Code2 size={11} /> : <GitGraph size={11} />}
              {showDiagram ? "Code" : "Diagram"}
            </button>
          )}
          {supportsSidePreview && (
            <button
              type="button"
              disabled={streaming}
              title={
                streaming
                  ? "Preview available once response finishes"
                  : "Open live preview on the right side"
              }
              onClick={handleOpenSidePreview}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#4A5D4A] border-none cursor-pointer text-[11px] disabled:opacity-50"
            >
              <Eye size={11} />
              {isHtml && hasSiblingWebAssets ? "Preview Site →" : "Preview →"}
            </button>
          )}
          {(isJs || isPython) && (
            <button
              type="button"
              onClick={handleRun}
              disabled={running || streaming}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#4A5D4A] border-none cursor-pointer text-[11px] disabled:opacity-60"
            >
              {running ? <Square size={10} /> : <Play size={10} />}
              {running ? (isPython ? "Loading/Running…" : "Running…") : "Run"}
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

      {isMermaid && showDiagram ? (
        <MermaidDiagram code={codeText} />
      ) : (
        <pre className="p-3.5 overflow-x-auto text-[0.82rem] leading-relaxed m-0">
          <code className={className}>{codeText}</code>
        </pre>
      )}

      {runResult && (
        <div
          className={`px-3.5 py-2.5 border-t border-[#343B31] font-mono text-xs whitespace-pre-wrap ${
            runResult.ok ? "bg-[#151A14] text-[#D4EDAC]" : "bg-[#241616] text-[#F5CACA]"
          }`}
        >
          {runResult.output}
        </div>
      )}
    </div>
  );
}

/**
 * Links bracketed PDF page citations `[Doc.pdf · p.4]` to an interactive handler
 * outside fenced code blocks.
 */
function preprocessCitations(text, enableCitations) {
  if (!enableCitations || !text) return text || "";
  const parts = String(text).split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(
        /\[([^\]\n]{1,100}?)\s*[·•,]\s*p\.?\s*(\d+)\]/gi,
        (_m, fileName, page) => {
          const cleanName = fileName.trim();
          return `[📄 ${cleanName} · p.${page}](#cite:${encodeURIComponent(cleanName)}:${page})`;
        }
      );
    })
    .join("");
}

const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
  isMe = false,
  onCitationClick = null,
  onOpenPreview = null,
  streaming = false,
}) {
  const [fallbackPreview, setFallbackPreview] = useState(null);
  const prepared = preprocessCitations(content || "", Boolean(onCitationClick));
  const webBundle = useMemo(
    () => extractWebBundleFromMarkdown(content || ""),
    [content]
  );

  const handleOpenPreview = onOpenPreview || setFallbackPreview;

  const contextValue = useMemo(
    () => ({
      bundle: webBundle,
      streaming,
      onOpenPreview: handleOpenPreview,
    }),
    [webBundle, streaming, handleOpenPreview]
  );

  const openBundledSitePreview = () => {
    handleOpenPreview({
      kind: "html",
      title: "Live Website Preview (HTML + CSS + JS)",
      code: webBundle.combinedHtml,
      bundle: webBundle,
      downloadName: "chatterly-website.html",
    });
  };

  return (
    <MarkdownMessageContext.Provider value={contextValue}>
      <div className={isMe ? "chatterly-markdown chatterly-markdown-me" : "chatterly-markdown"}>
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
            a: ({ href, children, ...props }) => {
              if (typeof href === "string" && href.startsWith("#cite:") && onCitationClick) {
                const raw = href.slice(6);
                const sep = raw.lastIndexOf(":");
                const fileName = sep > 0 ? decodeURIComponent(raw.slice(0, sep)) : "";
                const page = sep > 0 ? parseInt(raw.slice(sep + 1), 10) : 1;
                return (
                  <button
                    type="button"
                    onClick={() => onCitationClick({ fileName, pageNumber: page })}
                    className="inline-flex items-center gap-1 mx-0.5 px-1.5 py-0.5 rounded bg-[#EDF2EC] text-[#3A4A3A] border border-[#B8C7B4] text-[11px] font-medium cursor-pointer hover:bg-[#DCE7DA] align-baseline"
                  >
                    {children}
                  </button>
                );
              }
              return (
                <a
                  {...props}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`underline ${isMe ? "text-[#D4EDAC]" : "text-[#3A4A3A]"}`}
                >
                  {children}
                </a>
              );
            },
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
          {prepared}
        </ReactMarkdown>

        {!streaming && webBundle.hasMultiFileWeb && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#D6CFBF] dark:border-[#343D32] bg-[#F3EDE1] dark:bg-[#222920] text-xs">
            <div className="flex items-center gap-2 text-[#1C1F1A] dark:text-[#EFECE4] font-medium">
              <Globe size={14} className="text-[#3A4A3A] dark:text-[#9EC894]" />
              <span>
                Website Bundle (HTML
                {webBundle.cssBlocks.length ? " + CSS" : ""}
                {webBundle.jsBlocks.length ? " + JS" : ""})
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openBundledSitePreview}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#3A4A3A] hover:bg-[#4A5D4A] text-[#FDFAF5] border-none cursor-pointer text-[11px] font-medium"
              >
                <Eye size={12} /> Open Preview →
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBundledHtml(
                    buildCombinedHtmlDocument({
                      html: webBundle.combinedHtml,
                      css: webBundle.combinedCss,
                      js: webBundle.combinedJs,
                    }),
                    "chatterly-website.html"
                  )
                }
                title="Download combined website as single HTML file"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#FDFAF5] dark:bg-[#1B211A] border border-[#D6CFBF] dark:border-[#343D32] text-[#1C1F1A] dark:text-[#EFECE4] hover:bg-[#EDE7DA] cursor-pointer text-[11px]"
              >
                <Download size={12} /> .html
              </button>
            </div>
          </div>
        )}

        {streaming && content ? (
          <span
            aria-hidden="true"
            className="inline-block w-1.5 h-3.5 mt-0.5 align-middle rounded-sm bg-[#5C6B5C] animate-pulse"
          />
        ) : null}
      </div>

      {!onOpenPreview && fallbackPreview && (
        <ProgramPreviewPanel
          floating
          preview={fallbackPreview}
          onClose={() => setFallbackPreview(null)}
        />
      )}
    </MarkdownMessageContext.Provider>
  );
});

export default MarkdownRenderer;
