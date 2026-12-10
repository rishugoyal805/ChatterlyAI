/**
 * Client-side utilities for building isolated sandboxed previews of AI-generated
 * websites (HTML/CSS/JS bundles), React/JSX components, SVGs, standalone CSS,
 * and structured CSV data — with zero server/free-tier overhead.
 */

const FENCE_RE = /```([a-zA-Z0-9_-]*)[ \t]*\r?\n([\s\S]*?)```/g;

export function detectPreviewKind(lang = "", codeText = "") {
  const normalized = String(lang || "").trim().toLowerCase();
  const body = String(codeText || "").trim();

  if (normalized === "html" || normalized === "htm") return "html";
  if (normalized === "svg" || (normalized === "xml" && /<svg[\s>]/i.test(body))) {
    return "svg";
  }
  if (normalized === "css") return "css";
  if (normalized === "jsx" || normalized === "tsx" || normalized === "react") {
    return "react";
  }
  if (normalized === "mermaid") return "mermaid";
  if (normalized === "js" || normalized === "javascript") return "js";
  if (normalized === "python" || normalized === "py") return "python";
  if (normalized === "csv") return "csv";
  if (normalized === "json") return "json";
  return "";
}

export function extractWebBundleFromMarkdown(markdown = "") {
  const htmlBlocks = [];
  const cssBlocks = [];
  const jsBlocks = [];
  const reactBlocks = [];
  const svgBlocks = [];

  const text = String(markdown || "");
  FENCE_RE.lastIndex = 0;
  let match;
  while ((match = FENCE_RE.exec(text)) !== null) {
    const lang = match[1] || "";
    const code = (match[2] || "").trim();
    if (!code) continue;
    const kind = detectPreviewKind(lang, code);
    if (kind === "html") htmlBlocks.push(code);
    else if (kind === "css") cssBlocks.push(code);
    else if (kind === "js") jsBlocks.push(code);
    else if (kind === "react") reactBlocks.push(code);
    else if (kind === "svg") svgBlocks.push(code);
  }

  return {
    htmlBlocks,
    cssBlocks,
    jsBlocks,
    reactBlocks,
    svgBlocks,
    combinedHtml: htmlBlocks.join("\n"),
    combinedCss: cssBlocks.join("\n\n"),
    combinedJs: jsBlocks.join("\n\n"),
    hasMultiFileWeb:
      htmlBlocks.length > 0 && (cssBlocks.length > 0 || jsBlocks.length > 0),
  };
}

function escapeInlineScriptContent(js = "") {
  return String(js).replace(/<\/script/gi, "<\\/script");
}

function escapeInlineStyleContent(css = "") {
  return String(css).replace(/<\/style/gi, "<\\/style");
}

export function buildPreviewBridgeScript(previewId = "") {
  if (!previewId) return "";
  const safeId = JSON.stringify(String(previewId));
  return `(function(){
    var PID = ${safeId};
    function fmt(v){
      try {
        if (v instanceof Error) return v.stack || v.message || String(v);
        return typeof v === "object" && v !== null ? JSON.stringify(v, null, 2) : String(v);
      } catch(e) { return String(v); }
    }
    function emit(level, args){
      try {
        var msg = Array.prototype.slice.call(args).map(fmt).join(" ");
        parent.postMessage({ source: "chatterly-preview", previewId: PID, level: level, text: msg }, "*");
      } catch(e) {}
    }
    var origLog = console.log, origWarn = console.warn, origErr = console.error;
    console.log = function(){ emit("log", arguments); if (origLog) origLog.apply(console, arguments); };
    console.warn = function(){ emit("warn", arguments); if (origWarn) origWarn.apply(console, arguments); };
    console.error = function(){ emit("error", arguments); if (origErr) origErr.apply(console, arguments); };
    window.addEventListener("error", function(ev){
      emit("error", [ev && (ev.message || (ev.error && ev.error.message)) || "Runtime error"]);
    });
    window.addEventListener("unhandledrejection", function(ev){
      emit("error", ["Unhandled promise rejection:", ev && ev.reason]);
    });
  })();`;
}

export function buildCombinedHtmlDocument({
  html = "",
  css = "",
  js = "",
  previewId = "",
} = {}) {
  const rawHtml = String(html || "").trim();
  const rawCss = String(css || "").trim();
  const rawJs = String(js || "").trim();

  const bridgeTag = previewId
    ? `<script>${buildPreviewBridgeScript(previewId)}</script>`
    : "";
  const styleTag = rawCss
    ? `<style>\n${escapeInlineStyleContent(rawCss)}\n</style>`
    : "";
  const scriptTag = rawJs
    ? `<script>\n${escapeInlineScriptContent(rawJs)}\n</script>`
    : "";

  if (/<!doctype|<html[\s>]/i.test(rawHtml)) {
    let doc = rawHtml;
    const headAdditions = [bridgeTag, styleTag].filter(Boolean).join("\n");
    if (headAdditions) {
      if (/<\/head>/i.test(doc)) {
        doc = doc.replace(/<\/head>/i, `${headAdditions}\n</head>`);
      } else if (/<body[\s>]/i.test(doc)) {
        doc = doc.replace(/<body([^>]*)>/i, `<head>${headAdditions}</head><body$1>`);
      } else {
        doc = `${headAdditions}\n${doc}`;
      }
    }
    if (scriptTag) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, `${scriptTag}\n</body>`);
      } else {
        doc = `${doc}\n${scriptTag}`;
      }
    }
    return doc;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${bridgeTag}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; padding: 16px; font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #ffffff; line-height: 1.5; }
</style>
${styleTag}
</head>
<body>
${rawHtml}
${scriptTag}
</body>
</html>`;
}

export function buildSvgPreviewDocument(svgCode = "") {
  const raw = String(svgCode || "").trim();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 16px; min-height: 100%; display: flex; align-items: center; justify-content: center; background: #faf8f4; }
  svg { max-width: 100%; max-height: 360px; height: auto; }
</style>
</head>
<body>
${raw}
</body>
</html>`;
}

export function buildCssPreviewDocument({ css = "", previewId = "" } = {}) {
  const rawCss = String(css || "");
  const snippetParts = [];

  if (/\.(card|panel|box|tile)\b/i.test(rawCss)) {
    snippetParts.push(
      `<div class="card panel box tile"><h2>Preview Card</h2><p>Styled cleanly with your generated CSS.</p><button class="btn primary">Action</button></div>`
    );
  } else if (/\.(loader|spinner)\b/i.test(rawCss)) {
    snippetParts.push(`<div class="loader spinner" aria-label="Loading"></div>`);
  } else {
    snippetParts.push(
      `<div class="container wrapper">\n  <header class="navbar header">Header / Nav</header>\n  <main class="content">\n    <h1>Heading Preview</h1>\n    <p>Paragraph text rendered with your stylesheet.</p>\n    <button class="btn button">Button</button>\n    <span class="badge tag">Badge</span>\n  </main>\n</div>`
    );
  }

  return buildCombinedHtmlDocument({
    html: snippetParts.join("\n"),
    css: rawCss,
    previewId,
  });
}

export function prepareReactPreviewCode(rawCode = "") {
  let code = String(rawCode || "").trim();

  // Strip single-line and multiline ES module imports safely.
  code = code.replace(
    /^\s*import\s+(?:[\s\S]*?\s+from\s+)?['"][^'"]+['"]\s*;?\s*$/gm,
    ""
  );

  let exportedName = "";
  const defaultFnMatch = code.match(/export\s+default\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/);
  const defaultClassMatch = code.match(/export\s+default\s+class\s+([A-Za-z_$][\w$]*)/);
  const defaultVarMatch = code.match(/export\s+default\s+([A-Za-z_$][\w$]*)\s*;?/);

  if (defaultFnMatch) {
    exportedName = defaultFnMatch[1];
    code = code.replace(/export\s+default\s+(?:async\s+)?function\s+/, "function ");
  } else if (defaultClassMatch) {
    exportedName = defaultClassMatch[1];
    code = code.replace(/export\s+default\s+class\s+/, "class ");
  } else if (/export\s+default\s+/.test(code)) {
    if (defaultVarMatch && !/^(function|class|\(|async)/.test(defaultVarMatch[1])) {
      exportedName = defaultVarMatch[1];
      code = code.replace(/export\s+default\s+[A-Za-z_$][\w$]*\s*;?/, "");
    } else {
      code = code.replace(/export\s+default\s+/, "const __ChatterlyDefaultExport__ = ");
      exportedName = "__ChatterlyDefaultExport__";
    }
  }

  code = code.replace(/^\s*export\s+(?=(const|let|var|function|class)\b)/gm, "");

  if (!exportedName) {
    if (/\b(function|const|let|class)\s+App\b/.test(code)) {
      exportedName = "App";
    } else {
      const candidates = [...code.matchAll(/(?:function|const|class)\s+([A-Z][\w$]*)\b/g)];
      if (candidates.length > 0) {
        exportedName = candidates[candidates.length - 1][1];
      }
    }
  }

  return {
    code: code.trim(),
    componentName: exportedName || "App",
  };
}

export function buildReactPreviewDocument({
  jsx = "",
  css = "",
  previewId = "",
} = {}) {
  const { code, componentName } = prepareReactPreviewCode(jsx);
  const encodedSource = JSON.stringify(code).replace(/</g, "\\u003c");
  const safeComponent = JSON.stringify(componentName);
  const bridge = buildPreviewBridgeScript(previewId);
  const safeCss = escapeInlineStyleContent(css || "");

  const looksLikeTailwind = /className\s*=\s*["'`][^"'`]*(flex|grid|bg-|text-|p-|px-|py-|m-|rounded|shadow|border)/i.test(
    jsx
  );

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<script>${bridge}</script>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; padding: 16px; font-family: system-ui, -apple-system, sans-serif; color: #111827; background: #ffffff; }
  #__err { color: #b91c1c; background: #fef2f2; border: 1px solid #fecaca; padding: 10px 12px; border-radius: 8px; font-family: monospace; font-size: 12px; white-space: pre-wrap; }
</style>
${safeCss ? `<style>\n${safeCss}\n</style>` : ""}
${looksLikeTailwind ? '<script src="https://cdn.tailwindcss.com"></script>' : ""}
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
</head>
<body>
<div id="root"></div>
<script>
(function(){
  var rootEl = document.getElementById("root");
  function showError(msg){
    rootEl.innerHTML = '<div id="__err"></div>';
    document.getElementById("__err").textContent = String(msg);
  }
  if (!window.React || !window.ReactDOM || !window.Babel) {
    showError("Could not load browser React/Babel runtime (check network or offline blocker).");
    return;
  }
  try {
    var rawSrc = ${encodedSource};
    var prelude = "const { useState, useEffect, useRef, useMemo, useCallback, useReducer, useContext, createContext, Fragment } = React;\\n";
    var epilogue = "\\nreturn typeof " + ${safeComponent} + " !== 'undefined' ? " + ${safeComponent} + " : null;";
    var compiled = Babel.transform(prelude + rawSrc + epilogue, {
      presets: ["react", "typescript"],
      filename: "Preview.tsx"
    }).code;
    var factory = new Function("React", "ReactDOM", compiled);
    var Comp = factory(window.React, window.ReactDOM);
    if (!Comp) {
      showError("No React component export found. Wrap your JSX in a component function (e.g. function App() { ... }).");
      return;
    }
    var r = window.ReactDOM.createRoot(rootEl);
    r.render(window.React.createElement(Comp));
  } catch (err) {
    showError(err && err.message ? err.message : String(err));
  }
})();
</script>
</body>
</html>`;
}

export function parseCsvPreview(csvText = "", maxRows = 50) {
  const input = String(csvText || "").replace(/\r\n/g, "\n").trim();
  if (!input) return { headers: [], rows: [], totalRows: 0, truncated: false };

  const records = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) records.push(row);

  if (records.length === 0) {
    return { headers: [], rows: [], totalRows: 0, truncated: false };
  }

  const headers = records[0];
  const dataRows = records.slice(1);
  const truncated = dataRows.length > maxRows;

  return {
    headers,
    rows: dataRows.slice(0, maxRows),
    totalRows: dataRows.length,
    truncated,
  };
}
