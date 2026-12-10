"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  Eye,
  Code2,
  Monitor,
  Tablet,
  Smartphone,
  Maximize2,
  Minimize2,
  Download,
  RotateCcw,
  Terminal,
  Globe,
  Check,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import ResizeHandle from "@/components/ResizeHandle";
import { copyToClipboard } from "@/lib/clipboard";
import {
  buildCombinedHtmlDocument,
  buildCssPreviewDocument,
  buildReactPreviewDocument,
  buildSvgPreviewDocument,
  parseCsvPreview,
} from "@/lib/program-preview";

function downloadPreviewFile(content, filename = "chatterly-preview.html") {
  try {
    const blob = new Blob([content], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast.error("Could not download preview file.");
  }
}

/**
 * Right-side live program & website preview panel (docked split-pane on desktop
 * or slide-over sheet on mobile). Renders 100% client-side inside an isolated
 * null-origin sandbox so host routes/cookies/storage can never be accessed.
 */
export default function ProgramPreviewPanel({
  preview,
  desktopWidth = null,
  isResizing = false,
  onResizeStart = null,
  onResetWidth = null,
  floating = false,
  onClose,
}) {
  const panelUid = useId().replace(/:/g, "_");
  const [viewTab, setViewTab] = useState("preview"); // "preview" | "source"
  const [viewport, setViewport] = useState("desktop");
  const [combineBundle, setCombineBundle] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [consoleLogs, setConsoleLogs] = useState([]);
  const [showConsole, setShowConsole] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);

  const previewKey = `${preview?.kind || ""}:${preview?.title || ""}:${(preview?.code || "").length}`;

  useEffect(() => {
    setConsoleLogs([]);
    setViewTab("preview");
    setReloadNonce((n) => n + 1);
  }, [previewKey, preview?.code]);

  useEffect(() => {
    if (!preview) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (fullscreen) setFullscreen(false);
        else onClose?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [preview, fullscreen, onClose]);

  const kind = preview?.kind || "";
  const isHtml = kind === "html";
  const isReact = kind === "react";
  const isCss = kind === "css";
  const isSvg = kind === "svg";
  const isCsv = kind === "csv";
  const isJson = kind === "json";
  const isIframeKind = isHtml || isReact || isCss || isSvg;

  const hasSiblingAssets = Boolean(
    preview?.bundle &&
      (preview.bundle.combinedCss || preview.bundle.combinedJs)
  );
  const cssHasSiblingHtml = Boolean(isCss && preview?.bundle?.combinedHtml);

  const srcDoc = useMemo(() => {
    if (!preview) return "";
    if (isHtml) {
      return buildCombinedHtmlDocument({
        html: preview.code || preview.bundle?.combinedHtml || "",
        css: combineBundle ? preview.bundle?.combinedCss || "" : "",
        js: combineBundle ? preview.bundle?.combinedJs || "" : "",
        previewId: panelUid,
      });
    }
    if (isReact) {
      return buildReactPreviewDocument({
        jsx: preview.code || "",
        css: combineBundle ? preview.bundle?.combinedCss || "" : "",
        previewId: panelUid,
      });
    }
    if (isCss) {
      if (cssHasSiblingHtml && combineBundle) {
        return buildCombinedHtmlDocument({
          html: preview.bundle.combinedHtml,
          css: preview.code || "",
          js: preview.bundle.combinedJs || "",
          previewId: panelUid,
        });
      }
      return buildCssPreviewDocument({
        css: preview.code || "",
        previewId: panelUid,
      });
    }
    if (isSvg) {
      return buildSvgPreviewDocument(preview.code || "");
    }
    return "";
  }, [
    preview,
    isHtml,
    isReact,
    isCss,
    isSvg,
    combineBundle,
    cssHasSiblingHtml,
    panelUid,
  ]);

  const parsedCsv = useMemo(() => {
    if (!isCsv || !preview?.code) return null;
    return parseCsvPreview(preview.code, 100);
  }, [isCsv, preview?.code]);

  const parsedJson = useMemo(() => {
    if (!isJson || !preview?.code) return null;
    try {
      const parsed = JSON.parse(preview.code);
      const summary = Array.isArray(parsed)
        ? `${parsed.length} items`
        : parsed && typeof parsed === "object"
        ? `${Object.keys(parsed).length} keys`
        : typeof parsed;
      return { ok: true, formatted: JSON.stringify(parsed, null, 2), summary };
    } catch (err) {
      return { ok: false, error: err?.message || "Invalid JSON" };
    }
  }, [isJson, preview?.code]);

  useEffect(() => {
    if (!preview || !isIframeKind || isSvg) return undefined;
    const onMessage = (event) => {
      const data = event?.data;
      if (data?.source !== "chatterly-preview" || data?.previewId !== panelUid) {
        return;
      }
      setConsoleLogs((prev) => {
        const next = [
          ...prev,
          { level: data.level || "log", text: String(data.text || "") },
        ];
        return next.length > 60 ? next.slice(-60) : next;
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [preview, isIframeKind, isSvg, panelUid]);

  if (!preview) return null;

  const hasConsoleError = consoleLogs.some((c) => c.level === "error");
  const iframeWidthClass =
    viewport === "mobile"
      ? "w-[375px] max-w-full"
      : viewport === "tablet"
      ? "w-[768px] max-w-full"
      : "w-full";

  const handleCopySource = async () => {
    const contentToCopy = isIframeKind ? srcDoc : preview.code || "";
    const ok = await copyToClipboard(contentToCopy);
    if (ok) {
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 1600);
    }
  };

  const panelBody = (
    <div className="h-full w-full flex flex-col bg-[#FDFAF5] dark:bg-[#1B211A] min-h-0">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[#E8E2D6] dark:border-[#343D32] bg-[#F3EDE1] dark:bg-[#222920] flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-md bg-[#3A4A3A] text-[#FDFAF5] flex items-center justify-center flex-shrink-0">
            <Globe size={13} />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#1C1F1A] dark:text-[#EFECE4] truncate">
              {preview.title || "Live Preview"}
            </p>
            <p className="text-[10px] text-[#5C6B5C] dark:text-[#9EC894] truncate">
              Sandboxed · Client-Only
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-[#EDE7DA] dark:bg-[#141913] p-0.5 border border-[#D6CFBF] dark:border-[#343D32]">
            <button
              type="button"
              onClick={() => setViewTab("preview")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border-none cursor-pointer transition-colors ${
                viewTab === "preview"
                  ? "bg-[#3A4A3A] text-[#FDFAF5]"
                  : "bg-transparent text-[#4A4540] dark:text-[#CFC9BC]"
              }`}
            >
              <Eye size={11} /> Preview
            </button>
            <button
              type="button"
              onClick={() => setViewTab("source")}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] border-none cursor-pointer transition-colors ${
                viewTab === "source"
                  ? "bg-[#3A4A3A] text-[#FDFAF5]"
                  : "bg-transparent text-[#4A4540] dark:text-[#CFC9BC]"
              }`}
            >
              <Code2 size={11} /> Source
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFullscreen((f) => !f)}
            title={fullscreen ? "Exit fullscreen" : "Expand fullscreen"}
            className="p-1.5 rounded-lg bg-transparent hover:bg-[#EDE7DA] dark:hover:bg-[#2B3329] text-[#4A4540] dark:text-[#CFC9BC] border border-transparent cursor-pointer"
          >
            {fullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>

          <button
            type="button"
            onClick={() => {
              setFullscreen(false);
              onClose?.();
            }}
            aria-label="Close preview panel"
            className="p-1.5 rounded-lg bg-transparent hover:bg-[#FCEAEA] dark:hover:bg-[#351C1C] text-[#7A7568] hover:text-[#B94040] border-none cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Sub-toolbar for Viewport / Bundle / Console / Download */}
      {viewTab === "preview" && isIframeKind && (
        <div className="px-3.5 py-1.5 border-b border-[#E8E2D6] dark:border-[#343D32] bg-[#FAF7F0] dark:bg-[#171C16] flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {!isSvg && (
              <div className="inline-flex items-center rounded-md bg-[#EDE7DA] dark:bg-[#141913] p-0.5 border border-[#D6CFBF] dark:border-[#343D32]">
                <button
                  type="button"
                  onClick={() => setViewport("desktop")}
                  title="Desktop width"
                  className={`p-1 rounded border-none cursor-pointer ${
                    viewport === "desktop"
                      ? "bg-[#3A4A3A] text-[#FDFAF5]"
                      : "bg-transparent text-[#7A7568] dark:text-[#9C9689]"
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
                      : "bg-transparent text-[#7A7568] dark:text-[#9C9689]"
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
                      : "bg-transparent text-[#7A7568] dark:text-[#9C9689]"
                  }`}
                >
                  <Smartphone size={12} />
                </button>
              </div>
            )}

            {((isHtml && hasSiblingAssets) || cssHasSiblingHtml || (isReact && preview?.bundle?.combinedCss)) && (
              <button
                type="button"
                onClick={() => {
                  setConsoleLogs([]);
                  setCombineBundle((v) => !v);
                }}
                className={`px-2 py-0.5 rounded-md border text-[11px] cursor-pointer transition-colors ${
                  combineBundle
                    ? "bg-[#EDF2EC] dark:bg-[#273826] border-[#5C6B5C] text-[#3A4A3A] dark:text-[#D4EDAC] font-medium"
                    : "bg-transparent border-[#D6CFBF] dark:border-[#343D32] text-[#7A7568] dark:text-[#9C9689]"
                }`}
              >
                {combineBundle
                  ? isCss
                    ? "With Page HTML"
                    : isReact
                    ? "+ Sibling CSS"
                    : "Combined (HTML+CSS+JS)"
                  : "Block Only"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {!isSvg && (
              <button
                type="button"
                onClick={() => setShowConsole((c) => !c)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                  showConsole
                    ? "bg-[#1C1F1A] border-[#343B31] text-[#D4EDAC]"
                    : "bg-[#FDFAF5] dark:bg-[#21281F] border-[#D6CFBF] dark:border-[#343D32] text-[#4A4540] dark:text-[#CFC9BC]"
                }`}
              >
                <Terminal size={11} />
                Console
                {consoleLogs.length > 0 && (
                  <span
                    className={`px-1 rounded-full text-[10px] ${
                      hasConsoleError
                        ? "bg-[#B94040] text-white"
                        : "bg-[#3A4A3A] text-[#FDFAF5]"
                    }`}
                  >
                    {consoleLogs.length}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setConsoleLogs([]);
                setReloadNonce((n) => n + 1);
              }}
              title="Reload preview"
              className="p-1.5 rounded-md bg-[#FDFAF5] dark:bg-[#21281F] border border-[#D6CFBF] dark:border-[#343D32] text-[#4A4540] dark:text-[#CFC9BC] hover:bg-[#EDE7DA] dark:hover:bg-[#2B3329] cursor-pointer"
            >
              <RotateCcw size={12} />
            </button>

            <button
              type="button"
              onClick={() =>
                downloadPreviewFile(srcDoc, preview.downloadName || `chatterly-${kind}.html`)
              }
              title="Download standalone HTML file"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#3A4A3A] hover:bg-[#1C1F1A] text-[#FDFAF5] border-none cursor-pointer text-[11px]"
            >
              <Download size={11} /> .html
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#ECE7DC] dark:bg-[#121611]">
        {viewTab === "source" ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#1C1F1A] text-[#E6ECE2]">
            <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#343B31] text-[11px] text-[#C4BDB0]">
              <span>{isIframeKind ? "Compiled Sandbox Document" : `${kind.toUpperCase()} Source`}</span>
              <button
                type="button"
                onClick={handleCopySource}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[#F3EDE1] border-none cursor-pointer text-[11px]"
              >
                {copiedSource ? <Check size={11} /> : <Copy size={11} />}
                {copiedSource ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-4 m-0 text-xs font-mono leading-relaxed whitespace-pre text-left">
              <code>{isIframeKind ? srcDoc : preview.code}</code>
            </pre>
          </div>
        ) : isIframeKind ? (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 p-2 sm:p-3 flex justify-center overflow-auto">
              <iframe
                key={`${previewKey}_${reloadNonce}_${combineBundle ? "1" : "0"}`}
                title={preview.title || "Live Program Preview"}
                srcDoc={srcDoc}
                sandbox={isSvg ? "" : "allow-scripts"}
                className={`${iframeWidthClass} h-full min-h-[320px] bg-white rounded-lg border border-[#D6CFBF] dark:border-[#343D32] shadow-sm transition-all`}
              />
            </div>

            {showConsole && !isSvg && (
              <div className="border-t border-[#343B31] bg-[#141713] px-3.5 py-2 font-mono text-[11px] max-h-40 overflow-y-auto space-y-1 flex-shrink-0">
                <div className="flex items-center justify-between text-[10px] text-[#9C9689] mb-1">
                  <span>Sandbox Console</span>
                  {consoleLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setConsoleLogs([])}
                      className="bg-transparent border-none text-[#9C9689] hover:text-[#F3EDE1] cursor-pointer text-[10px]"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {consoleLogs.length === 0 ? (
                  <div className="text-[#6F756C]">No console output or events yet.</div>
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
        ) : isCsv && parsedCsv ? (
          <div className="flex-1 overflow-auto p-4 bg-[#FDFAF5] dark:bg-[#1B211A] text-[#1C1F1A] dark:text-[#EFECE4]">
            <div className="text-xs text-[#5C6B5C] dark:text-[#9EC894] mb-3 font-medium">
              CSV Dataset · {parsedCsv.totalRows} row{parsedCsv.totalRows === 1 ? "" : "s"}
              {parsedCsv.truncated ? " (showing first 100)" : ""}
            </div>
            {parsedCsv.headers.length === 0 ? (
              <p className="text-xs text-[#7A7568]">Empty CSV dataset.</p>
            ) : (
              <div className="overflow-x-auto">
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
              </div>
            )}
          </div>
        ) : isJson && parsedJson ? (
          <div className="flex-1 overflow-auto p-4 bg-[#151A14] text-[#E6ECE2]">
            <div className="mb-2.5 flex items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                  parsedJson.ok
                    ? "bg-[#273826] text-[#D4EDAC]"
                    : "bg-[#382121] text-[#F5CACA]"
                }`}
              >
                {parsedJson.ok ? `Valid JSON · ${parsedJson.summary}` : "Invalid JSON"}
              </span>
            </div>
            <pre className="m-0 overflow-x-auto text-xs font-mono leading-relaxed whitespace-pre text-left">
              {parsedJson.ok ? parsedJson.formatted : parsedJson.error}
            </pre>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (fullscreen && typeof document !== "undefined") {
    return createPortal(
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-3 sm:p-5 flex"
        onClick={() => setFullscreen(false)}
      >
        <div
          className="w-full max-w-6xl mx-auto flex-1 rounded-xl overflow-hidden border border-[#343B31] shadow-2xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </div>
      </div>,
      document.body
    );
  }

  if (floating) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/35 backdrop-blur-[1px] flex justify-end"
        onClick={() => onClose?.()}
      >
        <aside
          className="w-full md:w-[540px] lg:w-[620px] max-w-full h-full shadow-2xl border-l border-[#D6CFBF] dark:border-[#343D32] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {panelBody}
        </aside>
      </div>
    );
  }

  return (
    <aside
      style={desktopWidth ? { width: desktopWidth } : undefined}
      className={`fixed inset-0 z-50 md:static md:inset-auto md:z-auto w-full flex-shrink-0 md:h-full border-l border-[#D6CFBF] dark:border-[#343D32] flex flex-col relative ${
        desktopWidth ? "" : "md:w-[460px] lg:w-[540px]"
      } ${isResizing ? "transition-none" : "transition-[width] duration-150 ease-out"}`}
    >
      {desktopWidth && onResizeStart && (
        <ResizeHandle
          side="left"
          active={isResizing}
          onMouseDown={onResizeStart}
          onDoubleClick={onResetWidth}
        />
      )}
      {panelBody}
    </aside>
  );
}
