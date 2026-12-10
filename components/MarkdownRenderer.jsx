"use client";

import React, { useContext, useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
  Check,
  Copy,
  Eye,
  Code2,
  Play,
  Square,
  GitGraph,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  X,
  Download,
  RotateCcw,
  Terminal,
  Globe,
} from "lucide-react";
import { toast } from "sonner";
import { copyToClipboard } from "@/lib/clipboard";
import {
  detectPreviewKind,
  extractWebBundleFromMarkdown,
  buildCombinedHtmlDocument,
  buildSvgPreviewDocument,
  buildCssPreviewDocument,
  buildReactPreviewDocument,
  parseCsvPreview,
} from "@/lib/program-preview";

const MarkdownMessageContext = React.createContext({
  bundle: null,
  streaming: false,
  onOpenModal: null,
});

function downloadHtmlFile(htmlDoc, filename = "chatterly-preview.html") {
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

function FullscreenPreviewModal({ modalData, onClose }) {
  const [viewport, setViewport] = useState("desktop");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!modalData) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalData, onClose]);

  if (!modalData || typeof document === "undefined") return null;

  const widthClass =
    viewport === "mobile"
      ? "w-[375px] max-w-full"
      : viewport === "tablet"
      ? "w-[768px] max-w-full"
      : "w-full";

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex flex-col p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl mx-auto flex-1 flex flex-col rounded-xl overflow-hidden border border-[#343B31] bg-[#1C1F1A] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#262B24] border-b border-[#343B31] text-xs text-[#F3EDE1]">
          <div className="flex items-center gap-2 font-medium">
            <Globe size={14} className="text-[#9EC894]" />
            <span>{modalData.title || "Live Program Preview"}</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#3A4A3A] text-[#D4EDAC]">
              Sandboxed · Client-Only
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {!modalData.disableViewport && (
              <div className="inline-flex items-center rounded bg-[#1C1F1A] p-0.5 border border-[#343B31]">
                <button
                  type="button"
                  onClick={() => setViewport("desktop")}
                  title="Desktop width"
                  className={`p-1 rounded border-none cursor-pointer ${
                    viewport === "desktop"
                      ? "bg-[#3A4A3A] text-[#FDFAF5]"
                      : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                  }`}
                >
                  <Monitor size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("tablet")}
                  title="Tablet width (768px)"
                  className={`p-1 rounded border-none cursor-pointer ${
                    viewport === "tablet"
                      ? "bg-[#3A4A3A] text-[#FDFAF5]"
                      : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                  }`}
                >
                  <Tablet size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("mobile")}
                  title="Mobile width (375px)"
                  className={`p-1 rounded border-none cursor-pointer ${
                    viewport === "mobile"
                      ? "bg-[#3A4A3A] text-[#FDFAF5]"
                      : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                  }`}
                >
                  <Smartphone size={12} />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              title="Reload preview"
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[#F3EDE1] border-none cursor-pointer text-[11px]"
            >
              <RotateCcw size={11} /> Reload
            </button>
            {modalData.allowDownload !== false && (
              <button
                type="button"
                onClick={() =>
                  downloadHtmlFile(
                    modalData.srcDoc,
                    modalData.downloadName || "chatterly-preview.html"
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#3A4A3A] hover:bg-[#4A5D4A] text-[#FDFAF5] border-none cursor-pointer text-[11px]"
              >
                <Download size={11} /> Download HTML
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close fullscreen preview"
              className="inline-flex items-center justify-center p-1 rounded bg-white/10 hover:bg-[#B94040] text-[#F3EDE1] border-none cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-[#141713] overflow-auto flex justify-center p-2 sm:p-4">
          <iframe
            key={reloadKey}
            title={modalData.title || "Fullscreen Program Preview"}
            srcDoc={modalData.srcDoc}
            sandbox={modalData.sandbox ?? "allow-scripts"}
            className={`${widthClass} h-full min-h-[380px] bg-white rounded-lg border border-[#343B31] shadow-md transition-all`}
          />
        </div>
      </div>
    </div>,
    document.body
  );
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
      script.onerror = () => reject(new Error("Could not load free Python runtime (Pyodide CDN)."));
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

function CodeBlock({ className, children, inline, isMe }) {
  const { bundle, streaming, onOpenModal } = useContext(MarkdownMessageContext);
  const previewUid = useId().replace(/:/g, "_");
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showDiagram, setShowDiagram] = useState(true);
  const [combineBundle, setCombineBundle] = useState(true);
  const [viewport, setViewport] = useState("desktop");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState([]);
  const [showConsole, setShowConsole] = useState(false);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState(null);

  const match = /language-([\w-]+)/.exec(className || "");
  const lang = match?.[1]?.toLowerCase() || "";
  const codeText = String(children).replace(/\n$/, "");

  const isMultiline = !inline && (match || codeText.includes("\n"));

  const kind = detectPreviewKind(lang, codeText);
  const isJs = kind === "js";
  const isPython = kind === "python";
  const isMermaid = kind === "mermaid";
  const isHtml = kind === "html";
  const isReact = kind === "react";
  const isCss = kind === "css";
  const isSvg = kind === "svg";
  const isCsv = kind === "csv";
  const isJson = kind === "json";
  const supportsVisualPreview = isHtml || isReact || isCss || isSvg || isCsv || isJson;

  const hasSiblingWebAssets = Boolean(
    bundle && (bundle.combinedCss || bundle.combinedJs)
  );
  const cssHasSiblingHtml = Boolean(isCss && bundle?.combinedHtml);

  const parsedJson = useMemo(() => {
    if (!isJson || !showPreview) return null;
    try {
      const value = JSON.parse(codeText);
      const count = Array.isArray(value)
        ? `${value.length} items`
        : value && typeof value === "object"
        ? `${Object.keys(value).length} keys`
        : typeof value;
      return {
        ok: true,
        formatted: JSON.stringify(value, null, 2),
        summary: count,
      };
    } catch (err) {
      return { ok: false, error: err?.message || "Invalid JSON" };
    }
  }, [isJson, showPreview, codeText]);

  const parsedCsv = useMemo(() => {
    if (!isCsv || !showPreview) return null;
    return parseCsvPreview(codeText, 50);
  }, [isCsv, showPreview, codeText]);

  const iframeDoc = useMemo(() => {
    if (!showPreview) return "";
    if (isHtml) {
      return buildCombinedHtmlDocument({
        html: codeText,
        css: combineBundle ? bundle?.combinedCss || "" : "",
        js: combineBundle ? bundle?.combinedJs || "" : "",
        previewId: previewUid,
      });
    }
    if (isReact) {
      return buildReactPreviewDocument({
        jsx: codeText,
        css: bundle?.combinedCss || "",
        previewId: previewUid,
      });
    }
    if (isCss) {
      if (cssHasSiblingHtml && combineBundle) {
        return buildCombinedHtmlDocument({
          html: bundle.combinedHtml,
          css: codeText,
          js: bundle.combinedJs || "",
          previewId: previewUid,
        });
      }
      return buildCssPreviewDocument({ css: codeText, previewId: previewUid });
    }
    if (isSvg) {
      return buildSvgPreviewDocument(codeText);
    }
    return "";
  }, [
    showPreview,
    isHtml,
    isReact,
    isCss,
    isSvg,
    codeText,
    combineBundle,
    bundle,
    cssHasSiblingHtml,
    previewUid,
  ]);

  useEffect(() => {
    if (!showPreview || (!isHtml && !isReact && !isCss)) return undefined;
    const onMessage = (event) => {
      const data = event?.data;
      if (data?.source !== "chatterly-preview" || data?.previewId !== previewUid) {
        return;
      }
      setConsoleLogs((prev) => {
        const next = [...prev, { level: data.level || "log", text: String(data.text || "") }];
        return next.length > 50 ? next.slice(-50) : next;
      });
      if (data.level === "error") {
        setShowConsole(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [showPreview, isHtml, isReact, isCss, previewUid]);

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

  const handleTogglePreview = () => {
    if (streaming) return;
    setConsoleLogs([]);
    setShowPreview((p) => !p);
  };

  const iframeWidthClass =
    viewport === "mobile"
      ? "w-[375px] max-w-full"
      : viewport === "tablet"
      ? "w-[768px] max-w-full"
      : "w-full";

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
          {supportsVisualPreview && (
            <button
              type="button"
              disabled={streaming}
              title={streaming ? "Preview available when response finishes" : "Toggle live client-side preview"}
              onClick={handleTogglePreview}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3A4A3A] text-[#FDFAF5] hover:bg-[#4A5D4A] border-none cursor-pointer text-[11px] disabled:opacity-50"
            >
              {showPreview ? <Code2 size={11} /> : <Eye size={11} />}
              {showPreview ? "Code" : isHtml && hasSiblingWebAssets ? "Preview Site" : "Preview"}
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
      ) : showPreview && (isHtml || isReact || isCss || isSvg) ? (
        <div className="bg-[#141713]">
          {(isHtml || isReact || isCss) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#1E231D] border-b border-[#343B31] text-[11px] text-[#C4BDB0]">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="inline-flex items-center rounded bg-[#141713] p-0.5 border border-[#343B31]">
                  <button
                    type="button"
                    onClick={() => setViewport("desktop")}
                    title="Desktop width"
                    className={`p-1 rounded border-none cursor-pointer ${
                      viewport === "desktop"
                        ? "bg-[#3A4A3A] text-[#FDFAF5]"
                        : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                    }`}
                  >
                    <Monitor size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport("tablet")}
                    title="Tablet width (768px)"
                    className={`p-1 rounded border-none cursor-pointer ${
                      viewport === "tablet"
                        ? "bg-[#3A4A3A] text-[#FDFAF5]"
                        : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                    }`}
                  >
                    <Tablet size={11} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewport("mobile")}
                    title="Mobile width (375px)"
                    className={`p-1 rounded border-none cursor-pointer ${
                      viewport === "mobile"
                        ? "bg-[#3A4A3A] text-[#FDFAF5]"
                        : "bg-transparent text-[#A09B92] hover:text-[#F3EDE1]"
                    }`}
                  >
                    <Smartphone size={11} />
                  </button>
                </div>
                {((isHtml && hasSiblingWebAssets) || cssHasSiblingHtml) && (
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleLogs([]);
                      setCombineBundle((v) => !v);
                    }}
                    className={`px-2 py-0.5 rounded border text-[10px] cursor-pointer ${
                      combineBundle
                        ? "bg-[#3A4A3A] border-[#5C6B5C] text-[#D4EDAC]"
                        : "bg-transparent border-[#343B31] text-[#C4BDB0]"
                    }`}
                  >
                    {combineBundle
                      ? isCss
                        ? "With Page HTML"
                        : "Combined (HTML+CSS+JS)"
                      : "Isolated Block Only"}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowConsole((c) => !c)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[#C4BDB0] border-none cursor-pointer text-[10px]"
                >
                  <Terminal size={10} />
                  Console{consoleLogs.length > 0 ? ` (${consoleLogs.length})` : ""}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConsoleLogs([]);
                    setReloadNonce((n) => n + 1);
                  }}
                  title="Reload preview"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[#C4BDB0] border-none cursor-pointer text-[10px]"
                >
                  <RotateCcw size={10} />
                </button>
                <button
                  type="button"
                  onClick={() => downloadHtmlFile(iframeDoc, `chatterly-${kind}-preview.html`)}
                  title="Download standalone HTML"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[#C4BDB0] border-none cursor-pointer text-[10px]"
                >
                  <Download size={10} />
                </button>
                {onOpenModal && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenModal({
                        title: isReact
                          ? "React Component Preview"
                          : isCss
                          ? "CSS Stylesheet Preview"
                          : "Live Website Preview",
                        srcDoc: iframeDoc,
                        sandbox: "allow-scripts",
                        downloadName: `chatterly-${kind}-preview.html`,
                      })
                    }
                    title="Expand fullscreen"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 text-[#C4BDB0] border-none cursor-pointer text-[10px]"
                  >
                    <Maximize2 size={10} />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="p-2 flex justify-center overflow-x-auto bg-[#141713]">
            <iframe
              key={`${reloadNonce}_${combineBundle ? "1" : "0"}`}
              title={`${kind.toUpperCase()} Live Preview`}
              srcDoc={iframeDoc}
              sandbox={isSvg ? "" : "allow-scripts"}
              className={`${iframeWidthClass} min-h-[240px] sm:min-h-[280px] bg-white rounded border border-[#343B31] transition-all`}
            />
          </div>

          {showConsole && (
            <div className="border-t border-[#343B31] bg-[#10130F] px-3 py-2 font-mono text-[11px] max-h-36 overflow-y-auto space-y-1">
              <div className="flex items-center justify-between text-[10px] text-[#8E968A] mb-1">
                <span>Sandbox Console</span>
                {consoleLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConsoleLogs([])}
                    className="bg-transparent border-none text-[#8E968A] hover:text-[#F3EDE1] cursor-pointer text-[10px]"
                  >
                    Clear
                  </button>
                )}
              </div>
              {consoleLogs.length === 0 ? (
                <div className="text-[#6F756C]">No console output yet.</div>
              ) : (
                consoleLogs.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`whitespace-pre-wrap break-words ${
                      entry.level === "error"
                        ? "text-[#F5CACA]"
                        : entry.level === "warn"
                        ? "text-[#F6DC9D]"
                        : "text-[#D4EDAC]"
                    }`}
                  >
                    [{entry.level}] {entry.text}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ) : showPreview && isCsv && parsedCsv ? (
        <div className="bg-[#FDFAF5] text-[#1C1F1A] p-3 overflow-x-auto">
          <div className="text-[11px] text-[#5C6B5C] mb-2 font-medium">
            CSV Preview · {parsedCsv.totalRows} row{parsedCsv.totalRows === 1 ? "" : "s"}
            {parsedCsv.truncated ? " (showing first 50)" : ""}
          </div>
          {parsedCsv.headers.length === 0 ? (
            <div className="text-xs text-[#7A7568]">Empty CSV dataset.</div>
          ) : (
            <table className="md-table">
              <thead>
                <tr>
                  {parsedCsv.headers.map((h, i) => (
                    <th key={i}>{h || `Column ${i + 1}`}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {parsedCsv.rows.map((r, rIdx) => (
                  <tr key={rIdx}>
                    {parsedCsv.headers.map((_, cIdx) => (
                      <td key={cIdx}>{r[cIdx] ?? ""}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : showPreview && isJson && parsedJson ? (
        <div className="bg-[#151A14] p-3.5 text-xs">
          <div className="mb-2 flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                parsedJson.ok
                  ? "bg-[#273826] text-[#D4EDAC]"
                  : "bg-[#382121] text-[#F5CACA]"
              }`}
            >
              {parsedJson.ok ? `Valid JSON · ${parsedJson.summary}` : "Invalid JSON"}
            </span>
          </div>
          <pre className="m-0 overflow-x-auto text-[0.8rem] leading-relaxed text-[#E6ECE2]">
            {parsedJson.ok ? parsedJson.formatted : parsedJson.error}
          </pre>
        </div>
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
  streaming = false,
}) {
  const [modalData, setModalData] = useState(null);
  const prepared = preprocessCitations(content || "", Boolean(onCitationClick));
  const webBundle = useMemo(
    () => extractWebBundleFromMarkdown(content || ""),
    [content]
  );
  const contextValue = useMemo(
    () => ({
      bundle: webBundle,
      streaming,
      onOpenModal: setModalData,
    }),
    [webBundle, streaming]
  );

  const openBundledSitePreview = () => {
    const srcDoc = buildCombinedHtmlDocument({
      html: webBundle.combinedHtml,
      css: webBundle.combinedCss,
      js: webBundle.combinedJs,
    });
    setModalData({
      title: "Live Website Preview (HTML + CSS + JS)",
      srcDoc,
      sandbox: "allow-scripts",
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
                <Eye size={12} /> Live Website Preview
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadHtmlFile(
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
      <FullscreenPreviewModal
        modalData={modalData}
        onClose={() => setModalData(null)}
      />
    </MarkdownMessageContext.Provider>
  );
});

export default MarkdownRenderer;
